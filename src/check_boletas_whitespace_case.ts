import { pool } from './db/pool';

async function main() {
  try {
    const [rows]: any = await pool.execute('SELECT id_mantenimiento, id_boleta, equipo FROM mantenimiento');
    const seen: { [key: string]: string[] } = {};
    rows.forEach((m: any) => {
      if (m.id_boleta) {
        const clean = m.id_boleta.trim().toUpperCase();
        if (!seen[clean]) {
          seen[clean] = [];
        }
        seen[clean].push(m.id_boleta);
      }
    });

    console.log("BOLETAS WITH CASING OR WHITESPACE DIFFERENCES:");
    let found = false;
    for (const clean of Object.keys(seen)) {
      const uniqueVals = Array.from(new Set(seen[clean]));
      if (uniqueVals.length > 1) {
        found = true;
        console.log(`Clean key: "${clean}" has multiple database formats: ${JSON.stringify(uniqueVals)}`);
      }
    }
    if (!found) {
      console.log("No casing or whitespace differences found in id_boleta.");
    }
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await pool.end();
  }
}

main();
