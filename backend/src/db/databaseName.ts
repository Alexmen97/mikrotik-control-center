import { Client } from 'pg';
import { databaseUrl, isLegacyCompose, managedUrl } from '../config/database';

function connection(url: string): Client {
  return new Client({
    connectionString: databaseUrl(url, process.env.DB_PASSWORD),
    connectionTimeoutMillis: 5000,
  });
}

// An inferred Compose configuration is not sufficient proof on its own.
// Check the catalog, without reading any device data, then disconnect before DDL.
async function verifyInstallation(url: string): Promise<void> {
  const probe = connection(url);
  await probe.connect();
  try {
    const result = await probe.query(`
      SELECT count(*)::int AS matches
      FROM pg_catalog.pg_attribute a
      JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
      WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
        AND NOT a.attisdropped AND (c.relname, a.attname) IN (
          ('devices', 'api_password_encrypted'), ('devices', 'site_id'),
          ('device_configs', 'config_json'), ('sites', 'is_default'),
          ('app_settings', 'value'), ('jump_hosts', 'host_key_fingerprint')
        )`);
    if (result.rows[0]?.matches !== 6) {
      throw new Error('Unrecognized application schema. Check the volume and DATABASE_URL before upgrading.');
    }
  } finally {
    await probe.end();
  }
}

export async function prepareDatabaseName(): Promise<void> {
  const legacy = isLegacyCompose(process.env);
  if (!legacy && process.env.MCC_MANAGED_DATABASE !== 'true') return;
  const url = process.env.DATABASE_URL;
  if (!legacy && url !== managedUrl) {
    throw new Error('Custom DATABASE_URL: disable MCC_MANAGED_DATABASE before starting.');
  }
  const admin = new URL(managedUrl);
  admin.pathname = '/postgres';
  const client = connection(admin.href);
  await client.connect();
  try {
    await renameManagedDatabase(client, legacy ? url : undefined);
  } finally {
    await client.end();
  }
}

async function renameManagedDatabase(client: Client, legacyUrl?: string): Promise<void> {
  // Serialize API starts. The dedicated connection releases the session lock
  // on close, including on failure. Never disconnect another database client.
  await client.query("SET lock_timeout = '10s'");
  await client.query("SELECT pg_advisory_lock(hashtext('mcc:database-name'))");
  const { rows } = await client.query<{ datname: string; owned: boolean }>(
    `SELECT datname, datdba = current_user::regrole AS owned FROM pg_database
     WHERE datname IN ('mikrotik_manager', 'mikrotik_control_center')`,
  );
  if (rows.length === 2) throw new Error('Both database names exist. Check the volumes and backups before choosing one.');
  if (!rows.length) throw new Error('No application database found. Check the PostgreSQL volume.');
  const current = rows[0].datname === 'mikrotik_control_center';
  if (!rows[0].owned && (legacyUrl || !current)) {
    throw new Error('The database has a different owner. Check the PostgreSQL volume.');
  }
  if (legacyUrl) await verifyInstallation(current ? managedUrl : legacyUrl);
  if (current) return;
  try {
    await client.query('ALTER DATABASE mikrotik_manager RENAME TO mikrotik_control_center');
  } catch (error) {
    if ((error as { code?: string }).code === '55006') {
      throw new Error('Database in use. Stop old workers and other database clients, then restart the backend.', { cause: error });
    }
    throw error;
  }
  console.log('Renamed the existing PostgreSQL database to mikrotik_control_center.');
}
