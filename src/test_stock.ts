import { pool } from './db/pool';
import { createRepuesto, getRepuestoById, deleteRepuesto } from './db/repuestosRepo';
import { saveRepuestosAndAdjustStock, removeRepuestosAndRestoreStock } from './db/mantenimientoRepuestosRepo';
import { createMantenimiento, deleteMantenimiento } from './db/mantenimientoRepo';

async function runTest() {
  console.log('--- STARTING STOCK TRANSACTION TEST ---');
  
  // 1. Create a dummy maintenance record
  const idMantenimiento = await createMantenimiento({
    fecha_entrada: '2026-07-05',
    cantidad: 1,
    equipo: 'Test Equipo',
    marca: 'Test Marca',
    nro_serie: 'SN-TEST-123',
    procedencia: 'Test Procedencia',
    entrega: 'Test Entrega',
    recibe: 'Test Recibe',
    tel_contacto: 123456789,
    correo_electronico: 'test@example.com',
    calidad: 'Buena',
    desc_inicial: 'Test Desc Inicial',
    ubicacion: 'SALA I',
    estado: 'Pendiente',
    presupuesto: '0',
    desc_final: '',
    tecnico: '',
    fecha_final: null,
    id_boleta: null
  });
  console.log(`Created test maintenance with ID: ${idMantenimiento}`);

  // 2. Create a test repuesto with stock = 10
  const idRepuesto = await createRepuesto({
    nombre: 'Repuesto Test Stock',
    descripcion: 'Para testing unitario de transacciones',
    costo: 150.5,
    stock: 10
  });
  console.log(`Created test repuesto with ID: ${idRepuesto}`);

  // Helper to get current stock
  const getStock = async () => {
    const row = await getRepuestoById(idRepuesto);
    return row ? row.stock : null;
  };

  console.log(`Initial stock: ${await getStock()} (Expected: 10)`);

  // 3. Associate 3 units of this repuesto to the maintenance
  console.log('Associating 3 units to maintenance...');
  await saveRepuestosAndAdjustStock(
    idMantenimiento,
    [{ id_repuesto: idRepuesto, cantidad: 3, costo_unitario: 150.5 }],
    'Tecnico Juan',
    451.5
  );
  
  let currentStock = await getStock();
  console.log(`Stock after association: ${currentStock} (Expected: 7)`);
  if (currentStock !== 7) throw new Error('Stock assertion failed! Expected 7.');

  // 4. Update association to 4 units (replaces the previous 3)
  console.log('Updating association to 4 units (should add 3 back, then subtract 4)...');
  await saveRepuestosAndAdjustStock(
    idMantenimiento,
    [{ id_repuesto: idRepuesto, cantidad: 4, costo_unitario: 150.5 }],
    'Tecnico Juan',
    602.0
  );

  currentStock = await getStock();
  console.log(`Stock after update: ${currentStock} (Expected: 6)`);
  if (currentStock !== 6) throw new Error('Stock assertion failed! Expected 6.');

  // 5. Remove the repuestos assignment
  console.log('Removing repuestos assignment (should restore all 4 units to stock)...');
  await removeRepuestosAndRestoreStock(idMantenimiento);

  currentStock = await getStock();
  console.log(`Stock after removal: ${currentStock} (Expected: 10)`);
  if (currentStock !== 10) throw new Error('Stock assertion failed! Expected 10.');

  // Clean up database
  console.log('Cleaning up test data...');
  await deleteRepuesto(idRepuesto);
  await deleteMantenimiento(idMantenimiento);

  console.log('--- TEST PASSED SUCCESSFULLY ---');
  pool.end();
}

runTest().catch((err) => {
  console.error('--- TEST FAILED ---', err);
  pool.end();
});
