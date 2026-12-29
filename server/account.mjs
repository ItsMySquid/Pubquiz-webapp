import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { stdin, stdout } from 'node:process';
import db from './db.js';
import { hashPassword } from './auth.js';

const [command, email] = process.argv.slice(2);
try {
  if (!['maker', 'wachtwoord'].includes(command) || !email) throw new Error('Gebruik: npm run maker -- email@adres.nl of npm run wachtwoord -- email@adres.nl');
  const user = db.prepare('SELECT id FROM users WHERE email=?').get(email.trim().toLowerCase());
  if (!user) throw new Error('Account niet gevonden. Registreer eerst via de website.');
  if (command === 'maker') {
    db.prepare("UPDATE users SET role='maker' WHERE id=?").run(user.id);
    stdout.write('Makerrol toegekend.\n');
  } else {
    if (!stdin.isTTY) throw new Error('Voer deze opdracht uit in een interactieve terminal');
    const hidden = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
    const rl = createInterface({ input: stdin, output: hidden, terminal: true, historySize: 0 });
    let password, confirmation;
    try {
      stdout.write('Nieuw wachtwoord (minimaal 10 tekens, invoer verborgen): ');
      password = await rl.question('');
      stdout.write('\nHerhaal het wachtwoord: ');
      confirmation = await rl.question('');
      stdout.write('\n');
    } finally { rl.close(); }
    if (password !== confirmation) throw new Error('Wachtwoorden komen niet overeen');
    const hash = await hashPassword(password);
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hash, user.id);
      db.prepare('DELETE FROM auth_sessions WHERE user_id=?').run(user.id);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    stdout.write('Wachtwoord gewijzigd; bestaande sessies zijn uitgelogd.\n');
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { db.close(); }
