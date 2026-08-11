import { pool } from './db/pool';

async function main() {
  try {
    const [rows]: any = await pool.execute('SELECT id_mantenimiento, id_boleta, equipo, ubicacion, estado FROM mantenimiento');
    
    const dbGroups: { [key: string]: any[] } = {};
    rows.forEach((m: any) => {
      if (m.id_boleta) {
        if (!dbGroups[m.id_boleta]) {
          dbGroups[m.id_boleta] = [];
        }
        dbGroups[m.id_boleta].push(m);
      }
    });

    console.log("BOLETAS IN DATABASE WITH > 1 EQUIPMENTS:");
    for (const key of Object.keys(dbGroups)) {
      if (dbGroups[key].length > 1) {
        console.log(`Boleta: ${key} (${dbGroups[key].length} equipments)`);
        dbGroups[key].forEach(e => {
          console.log(`  - ID: ${e.id_mantenimiento}, Equipo: ${e.equipo}, Ubicacion: ${e.ubicacion}, Estado: ${e.estado}`);
        });
      }
    }
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await pool.end();
  }
}

main();
