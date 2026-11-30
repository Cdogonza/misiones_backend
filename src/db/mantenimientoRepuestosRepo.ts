import type { ResultSetHeader } from 'mysql2/promise';
import { pool } from './pool';

export type MantenimientoRepuestoRow = {
  id_mantenimiento_repuestos: number;
  id_mantenimiento: number;
  id_repuesto: number;
  cantidad: number;
  costo_unitario: number;
  moneda: string;
  nombre?: string;
  descripcion?: string;
};

export type MantenimientoRepuestoInput = {
  id_repuesto: number;
  cantidad: number;
  costo_unitario: number;
  moneda?: string;
};

export async function addRepuestosToMantenimiento(id_mantenimiento: number, items: MantenimientoRepuestoInput[]): Promise<void> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    
    const query = 'INSERT INTO mantenimiento_repuestos (id_mantenimiento, id_repuesto, cantidad, costo_unitario, moneda) VALUES (?, ?, ?, ?, ?)';
    for (const item of items) {
      const moneda = item.moneda && ['$U', 'U$S'].includes(item.moneda) ? item.moneda : '$U';
      await connection.execute(query, [id_mantenimiento, item.id_repuesto, item.cantidad, item.costo_unitario, moneda]);
    }
    
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

export async function getRepuestosByMantenimiento(id_mantenimiento: number): Promise<MantenimientoRepuestoRow[]> {
  const [rows] = await pool.execute(
    `SELECT mr.*, r.nombre, r.descripcion 
     FROM mantenimiento_repuestos mr
     JOIN repuestos r ON mr.id_repuesto = r.idrepuestos
     WHERE mr.id_mantenimiento = ?`,
    [id_mantenimiento]
  );
  return rows as MantenimientoRepuestoRow[];
}

export async function deleteRepuestosFromMantenimiento(id_mantenimiento: number): Promise<void> {
  await pool.execute(
    'DELETE FROM mantenimiento_repuestos WHERE id_mantenimiento = ?',
    [id_mantenimiento]
  );
}

export async function saveRepuestosAndAdjustStock(
  id_mantenimiento: number,
  newItems: MantenimientoRepuestoInput[],
  tecnico: string,
  total: number
): Promise<void> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Recuperar repuestos previamente guardados para este mantenimiento
    const [oldRows] = await connection.execute(
      'SELECT id_repuesto, cantidad FROM mantenimiento_repuestos WHERE id_mantenimiento = ?',
      [id_mantenimiento]
    );
    const oldItems = oldRows as { id_repuesto: number; cantidad: number }[];

    // 2. Devolver al stock (sumar) cantidades de repuestos antiguos
    for (const oldItem of oldItems) {
      await connection.execute(
        'UPDATE repuestos SET stock = stock + ? WHERE idrepuestos = ?',
        [oldItem.cantidad, oldItem.id_repuesto]
      );
    }

    // 3. Eliminar relaciones antiguas
    await connection.execute(
      'DELETE FROM mantenimiento_repuestos WHERE id_mantenimiento = ?',
      [id_mantenimiento]
    );

    // 4. Restar del stock las cantidades de nuevos repuestos y asociarlos
    for (const newItem of newItems) {
      await connection.execute(
        'UPDATE repuestos SET stock = stock - ? WHERE idrepuestos = ?',
        [newItem.cantidad, newItem.id_repuesto]
      );

      const moneda = newItem.moneda && ['$U', 'U$S'].includes(newItem.moneda) ? newItem.moneda : '$U';
      await connection.execute(
        'INSERT INTO mantenimiento_repuestos (id_mantenimiento, id_repuesto, cantidad, costo_unitario, moneda) VALUES (?, ?, ?, ?, ?)',
        [id_mantenimiento, newItem.id_repuesto, newItem.cantidad, newItem.costo_unitario, moneda]
      );
    }

    // 5. Actualizar presupuesto y tecnico en la tabla mantenimiento
    await connection.execute(
      'UPDATE mantenimiento SET tecnico = ?, presupuesto = ? WHERE id_mantenimiento = ?',
      [tecnico || '', total?.toString() || '0', id_mantenimiento]
    );

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

export async function removeRepuestosAndRestoreStock(id_mantenimiento: number): Promise<void> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Recuperar repuestos previamente guardados para este mantenimiento
    const [oldRows] = await connection.execute(
      'SELECT id_repuesto, cantidad FROM mantenimiento_repuestos WHERE id_mantenimiento = ?',
      [id_mantenimiento]
    );
    const oldItems = oldRows as { id_repuesto: number; cantidad: number }[];

    // 2. Devolver al stock (sumar) cantidades de repuestos antiguos
    for (const oldItem of oldItems) {
      await connection.execute(
        'UPDATE repuestos SET stock = stock + ? WHERE idrepuestos = ?',
        [oldItem.cantidad, oldItem.id_repuesto]
      );
    }

    // 3. Eliminar relaciones antiguas
    await connection.execute(
      'DELETE FROM mantenimiento_repuestos WHERE id_mantenimiento = ?',
      [id_mantenimiento]
    );

    // 4. Resetear presupuesto y tecnico en la tabla mantenimiento
    await connection.execute(
      'UPDATE mantenimiento SET tecnico = ?, presupuesto = ? WHERE id_mantenimiento = ?',
      ['', '0', id_mantenimiento]
    );

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}
