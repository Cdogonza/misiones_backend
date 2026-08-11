import { pool } from './db/pool';

async function main() {
  try {
    const [rows] = await pool.execute('SELECT id_mantenimiento, id_boleta, equipo, ubicacion, estado FROM mantenimiento');
    console.log(JSON.stringify(rows, null, 2));
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await pool.end();
  }
}

main();
