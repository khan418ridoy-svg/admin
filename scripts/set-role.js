// ব্যবহার: node scripts/set-role.js staff@example.com staff
//        node scripts/set-role.js you@example.com admin
import 'dotenv/config';
import { auth } from '../src/config/firebase.js';

const [email, role] = process.argv.slice(2);
if (!email || !['admin', 'staff'].includes(role)) {
  console.log('ব্যবহার: node scripts/set-role.js <email> <admin|staff>');
  process.exit(1);
}
const user = await auth.getUserByEmail(email);
await auth.setCustomUserClaims(user.uid, { role });
console.log(`${email} এখন ${role}। নতুন করে লগইন করলে কার্যকর হবে।`);
process.exit(0);
