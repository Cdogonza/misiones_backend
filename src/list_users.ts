import { pool } from './db/pool';

async function main() {
  try {
    const [rows]: any = await pool.execute('SELECT idusuario, usuario, correo, oficina, rol FROM usuarios');
    console.log(rows);
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await pool.end();
  }
}

main();
