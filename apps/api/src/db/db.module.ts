import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { config } from '../config.js';
import * as schema from './schema.js';

export const DB = Symbol('DB');
const POOL = Symbol('POOL');
export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export function createPool() {
  const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10, idleTimeoutMillis: 20_000 });
  // Neon присипляє неактивну базу й рве з'єднання. Без обробника це вбило б процес.
  pool.on('error', (error) => console.warn(`З'єднання з базою закрито: ${error.message}`));
  return pool;
}

@Injectable()
class PoolCloser implements OnApplicationShutdown {
  constructor(@Inject(POOL) private readonly pool: pg.Pool) {}
  onApplicationShutdown() { return this.pool.end(); }
}

@Global()
@Module({
  providers: [
    { provide: POOL, useFactory: createPool },
    { provide: DB, useFactory: (pool: pg.Pool) => drizzle(pool, { schema }), inject: [POOL] },
    PoolCloser,
  ],
  exports: [DB],
})
export class DbModule {}
