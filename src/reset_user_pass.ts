import bcrypt from 'bcrypt';
import { pool } from './db/pool';

async function main() {
  try {
    const hash = await bcrypt.hash('password123', 10);
    await pool.execute('UPDATE usuarios SET password_hash = ? WHERE usuario = ?', [hash, 'gpaz']);
    console.log('Password reset successfully for gpaz to password123');
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await pool.end();
  }
}

main();
