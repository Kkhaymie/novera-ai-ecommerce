import { readdirSync, readFileSync } from 'node:fs';

const directory = new URL('./migrations/', import.meta.url);
const migrations = readdirSync(directory)
  .filter(name => /^\d{12}_[a-z_]+\.sql$/.test(name))
  .sort();

if (!migrations.length) throw new Error('No Novera schema migrations were found.');

const guard = `do $guard$
begin
  if current_database() <> 'neondb' or exists (
    select 1 from pg_catalog.pg_tables where schemaname = 'public'
  ) then
    raise exception 'Production bootstrap requires the empty neondb database';
  end if;
end
$guard$;`;

const statements = migrations.map(name => {
  const migration = readFileSync(new URL(name, directory), 'utf8');
  return migration.split('\n')
    .filter(line => !line.trimStart().startsWith('--') && !/^(begin|commit);$/i.test(line.trim()))
    .join('\n');
});

// Run the generated SQL only in the verified production branch's SQL Editor.
process.stdout.write(['begin;', guard, ...statements, 'commit;', ''].join('\n'));
