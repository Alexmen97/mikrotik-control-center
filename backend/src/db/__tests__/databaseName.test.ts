import { Client } from 'pg';
import { prepareDatabaseName } from '../databaseName';
import { applicationUrl } from '../../config/database';

jest.mock('pg', () => ({
  Pool: jest.fn(() => ({ on: jest.fn() })),
  Client: jest.fn(),
}));

const original = process.env;
const current = 'mikrotik_control_center';
const legacy = 'mikrotik_manager';
const query = jest.fn();
const end = jest.fn();
const connect = jest.fn();
const rename = 'ALTER DATABASE mikrotik_manager RENAME TO mikrotik_control_center';

beforeEach(() => {
  jest.resetAllMocks();
  process.env = {
    ...original, MCC_MANAGED_DATABASE: 'true', DB_PASSWORD: 'a/b@c',
    DATABASE_URL: 'postgresql://mikrotik@postgres:5432/' + current,
  };
  (Client as unknown as jest.Mock).mockImplementation(() => ({ connect, query, end }));
});
afterEach(() => { process.env = original; });

function catalog(names: string[], owned = true) {
  query.mockResolvedValue({ rows: names.map(datname => ({ datname, owned })) });
}

function oldCompose() {
  delete process.env.MCC_MANAGED_DATABASE;
  Object.assign(process.env, {
    NODE_ENV: 'production', DATABASE_URL: 'postgresql://mikrotik@postgres:5432/' + legacy,
    REDIS_URL: 'redis://redis:6379', INFLUXDB_URL: 'http://influxdb:8086',
  });
}

test.each([
  { MCC_MANAGED_DATABASE: 'false' }, { NODE_ENV: 'development' },
  { REDIS_URL: 'redis://elsewhere:6379' }, { INFLUXDB_URL: '' }, { DB_PASSWORD: '' },
  { DATABASE_URL: 'postgresql://mikrotik@external:5432/' + legacy },
  { DATABASE_URL: 'postgresql://mikrotik@postgres:5432/' + legacy + '?sslmode=require' },
])('leaves custom or opted-out installations alone (%j)', async overrides => {
  oldCompose();
  Object.assign(process.env, overrides);
  await prepareDatabaseName();
  expect(Client).not.toHaveBeenCalled();
  expect(new URL(applicationUrl(process.env)!).pathname).toBe('/' + legacy);
});

test.each([legacy, current])('old Compose checks the installed schema on %s', async name => {
  oldCompose();
  query.mockImplementation(async (sql: string) => ({
    rows: sql.includes('pg_attribute') ? [{ matches: 6 }] : [{ datname: name, owned: true }],
  }));
  await prepareDatabaseName();
  expect(Client).toHaveBeenNthCalledWith(2, expect.objectContaining({
    connectionString: 'postgresql://mikrotik:a%2Fb%40c@postgres:5432/' + name,
  }));
  expect(end).toHaveBeenCalledTimes(2);
  if (name === legacy) {
    expect(query).toHaveBeenLastCalledWith(rename);
    expect(end.mock.invocationCallOrder[0]).toBeLessThan(query.mock.invocationCallOrder.at(-1)!);
  } else {
    expect(query).not.toHaveBeenCalledWith(rename);
  }
  for (const role of ['api', 'worker', 'all']) {
    expect(applicationUrl({ ...process.env, POLLER_ROLE: role })).toBe(
      'postgresql://mikrotik:a%2Fb%40c@postgres:5432/' + current);
  }
});

test.each([legacy, current])('old Compose refuses an unrelated schema on %s', async name => {
  oldCompose();
  catalog([name]);
  await expect(prepareDatabaseName()).rejects.toThrow('Unrecognized application schema');
  expect(query).not.toHaveBeenCalledWith(rename);
  expect(end).toHaveBeenCalledTimes(2);
});

test('a custom endpoint cannot be renamed accidentally', async () => {
  process.env.DATABASE_URL = 'postgresql://user@external/' + current;
  await expect(prepareDatabaseName()).rejects.toThrow('Custom DATABASE_URL');
  expect(Client).not.toHaveBeenCalled();
});

test('uses a maintenance connection and renames only the old database', async () => {
  catalog([legacy]);
  await prepareDatabaseName();
  expect(Client).toHaveBeenCalledWith(expect.objectContaining({
    connectionString: 'postgresql://mikrotik:a%2Fb%40c@postgres:5432/postgres',
  }));
  expect(query).toHaveBeenLastCalledWith(rename);
  expect(end).toHaveBeenCalledTimes(1);
});

test('a fresh or already upgraded database stays unchanged', async () => {
  catalog([current]);
  await prepareDatabaseName();
  expect(query).not.toHaveBeenCalledWith(rename);
  expect(end).toHaveBeenCalled();
});

test.each([
  { names: [], owned: true, reason: 'No application database' },
  { names: [current, legacy], owned: true, reason: 'Both database names' },
  { names: [legacy], owned: false, reason: 'different owner' },
])('stops safely on $reason', async ({ names, owned, reason }) => {
  catalog(names, owned);
  await expect(prepareDatabaseName()).rejects.toThrow(reason);
  expect(query).not.toHaveBeenCalledWith(rename);
  expect(end).toHaveBeenCalled();
});

test('never terminates active clients or falls back to a new database', async () => {
  query.mockImplementation(async (sql: string) => {
    if (sql === rename) throw Object.assign(new Error('busy'), { code: '55006' });
    return { rows: [{ datname: legacy, owned: true }] };
  });
  await expect(prepareDatabaseName()).rejects.toThrow('Database in use');
  expect(query).toHaveBeenLastCalledWith(rename);
  expect(end).toHaveBeenCalled();
});
