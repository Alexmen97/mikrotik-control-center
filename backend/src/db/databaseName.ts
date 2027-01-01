import { Client } from 'pg';
import { databaseUrl } from '../config/database';

// Only the bundled Compose service opts in. Older Compose files keep working
// with their original URL, and an external cluster is never a rename target.
export async function prepareDatabaseName(): Promise<void> {
  if (process.env.MCC_MANAGED_DATABASE !== 'true') return;
  const url = process.env.DATABASE_URL;
  if (url !== 'postgresql://mikrotik@postgres:5432/mikrotik_control_center') {
    throw new Error('Custom DATABASE_URL: disable MCC_MANAGED_DATABASE before starting.');
  }
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new Client({
    connectionString: databaseUrl(admin.href, process.env.DB_PASSWORD),
    connectionTimeoutMillis: 5000,
  });
  await client.connect();
  try {
    await renameManagedDatabase(client);
  } finally {
    await client.end();
  }
}

export async function renameManagedDatabase(client: Client): Promise<void> {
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
  if (rows[0].datname === 'mikrotik_control_center') return;
  if (!rows[0].owned) throw new Error('The previous database has a different owner. Refusing to rename it.');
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
