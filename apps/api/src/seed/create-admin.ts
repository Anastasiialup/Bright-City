import { drizzle } from 'drizzle-orm/node-postgres';
import { hashPassword } from '../auth/password.js';
import { createPool } from '../db/db.module.js';
import { users } from '../db/schema.js';

const [email, password] = process.argv.slice(2);
if (!email?.includes('@') || !password || password.length < 8) {
  console.error('Використання: npm run create-admin -- you@example.com "пароль від 8 символів"');
  process.exit(1);
}
const pool = createPool();
const passwordHash = await hashPassword(password);
await drizzle(pool).insert(users)
  .values({ email: email.toLowerCase(), name: 'Адміністратор', role: 'admin', passwordHash, emailVerifiedAt: new Date() })
  .onConflictDoUpdate({ target: users.email, set: { role: 'admin', passwordHash, blockedAt: null, emailVerifiedAt: new Date(), totpSecret: null, totpEnabledAt: null } });
await pool.end();
console.log(`${email} тепер адміністратор.`);
