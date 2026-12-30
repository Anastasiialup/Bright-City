import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { resolve } from 'node:path';
import pg from 'pg';
import { config } from '../config.js';

const client = new pg.Client({ connectionString: config.migrationUrl });
await client.connect();
await migrate(drizzle(client), { migrationsFolder: resolve(import.meta.dirname, '../../drizzle') });
await client.end();
console.log('Міграції застосовано.');
