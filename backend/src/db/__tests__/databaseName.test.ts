import { Client } from 'pg';
import { prepareDatabaseName } from '../databaseName';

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

test('old Compose and external installations do not opt in', async () => {
  delete process.env.MCC_MANAGED_DATABASE;
  process.env.DATABASE_URL = 'postgresql://mikrotik@postgres:5432/' + legacy;
  await prepareDatabaseName();
  expect(Client).not.toHaveBeenCalled();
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
