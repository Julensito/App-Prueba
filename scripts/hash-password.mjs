// Genera un hash scrypt para ADMIN_PASSWORD_HASH sin guardar la contraseña en claro.
// Uso: npm run hash-password -- "mi contraseña larga"
import crypto from 'node:crypto';
import readline from 'node:readline';

async function ask() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((r) => rl.question('Contraseña de administrador: ', (a) => { rl.close(); r(a); }));
}
const pw = process.argv[2] ?? (await ask());
if (!pw || pw.length < 10) {
  console.error('La contraseña debe tener al menos 10 caracteres.');
  process.exit(1);
}
const salt = crypto.randomBytes(16);
const N = 16384, r = 8, p = 1;
const hash = crypto.scryptSync(pw, salt, 64, { N, r, p });
console.log(`\nADMIN_PASSWORD_HASH=scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${hash.toString('base64')}\n`);
