/**
 * Novera Neon Preview schema migration runner.
 * Explicit --apply opt-in. Never logs the connection string, password,
 * database hostname or raw PostgreSQL errors.
 *
 * Usage:
 *   node scripts/migrate-neon.mjs              # validate migration only
 *   DATABASE_URL=... node scripts/migrate-neon.mjs --apply --expected-host=HOST
 *
 * The connection URL must be supplied via an environment secret. The expected
 * host is deliberately explicit so a wrong connection cannot apply this file.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { Client } from 'pg';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sqlPath = resolve(root, 'neon/migrations/202612100001_novera_business_core.sql');
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const expectedHost = args.find(arg => arg.startsWith('--expected-host='))?.slice(16);
const expectedDb = args.find(arg => arg.startsWith('--expected-db='))?.slice(14) || 'neondb';
const sql = await readFile(sqlPath, 'utf8');
const requiredTables = [
  'business_organizations', 'business_organization_members',
  'merchant_verification_cases', 'merchant_verification_evidence',
  'supplier_catalogue_items', 'procurement_requests', 'procurement_request_items',
  'procurement_invitations', 'supplier_quotes', 'supplier_quote_items',
  'business_audit_events'
];
if (!sql.includes('begin;') || !sql.includes('commit;') ||
    sql.includes('auth.uid()') || sql.includes('auth.users') ||
    !requiredTables.every(name => sql.includes('create table if not exists public.' + name))) {
  throw new Error('Invalid or incomplete Neon migration; no database changes made.');
}
if (!apply) {
  console.log('PASS: Neon schema migration validated (dry-run, no database changes).');
  console.log('Tables planned:', requiredTables.length, '+ migration journal');
  process.exit(0);
}
if (!expectedHost || !/^[a-z0-9.-]+\.neon\.tech$/i.test(expectedHost)) {
  throw new Error('Pass the exact preview host with --expected-host=HOST.');
}
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not configured in this process.');
}
let url;
try { url = new URL(process.env.DATABASE_URL.trim()); }
catch { throw new Error('DATABASE_URL is invalid.'); }
if (!['postgresql:', 'postgres:'].includes(url.protocol) ||
    url.hostname !== expectedHost ||
    url.pathname !== '/' + expectedDb ||
    !url.hostname.includes('-pooler.') ||
    url.searchParams.get('sslmode') !== 'require') {
  throw new Error('Connection does not match the required preview host/database/SSL mode.');
}
const client = new Client({
  connectionString: process.env.DATABASE_URL.trim(),
  connectionTimeoutMillis: 10000,
  statement_timeout: 30000,
  ssl: { rejectUnauthorized: true }
});
let connected = false;
try {
  await client.connect();
  connected = true;
  const target = await client.query(
    "select current_database() as db, current_user as role, inet_server_port() as port"
  );
  if (target.rows[0].db !== expectedDb) throw new Error('Wrong database.');
  const existing = await client.query(
    "select to_regclass('public.novera_schema_migrations') is not null as exists"
  );
  if (existing.rows[0].exists) {
    const done = await client.query(
      "select exists (select 1 from public.novera_schema_migrations where version='202612100001') as done"
    );
    if (done.rows[0].done) {
      console.log('No changes: migration 202612100001 already applied.');
      process.exitCode = 0;
    } else {
      await client.query(sql);
    }
  } else {
    await client.query(sql);
  }
  const result = await client.query(
    `select cls.relname as tablename, cls.relrowsecurity as rowsecurity,
            cls.relforcerowsecurity as forcerowsecurity
       from pg_class cls
       join pg_namespace nsp on nsp.oid = cls.relnamespace
      where nsp.nspname = 'public' and cls.relkind in ('r','p')
        and cls.relname = any($1::text[]) order by cls.relname`,
    [requiredTables]
  );
  if (result.rows.length !== requiredTables.length ||
      !result.rows.every(row => row.rowsecurity && row.forcerowsecurity)) {
    throw new Error('Post-migration RLS verification failed.');
  }
  console.log('PASS: Neon Preview business schema verified; all 11 business tables FORCE RLS.');
} catch (error) {
  console.error('Migration not verified:', error instanceof Error ? error.name : 'Unknown error');
  process.exitCode = 1;
} finally {
  if (connected) await client.end().catch(() => undefined);
}
