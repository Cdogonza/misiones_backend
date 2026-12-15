import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

import { pool } from './pool';
import { writeHistorial } from './historialRepo';
import { HttpError } from '../utils/httpError';

export type MonedaPresupuesto = '$U' | 'U$S';

export type PresupuestoItemRow = {
  id_item: number;
  id_presupuesto: number;
  descripcion: string;
  cantidad: number;
  costo_unitario: number;
  subtotal: number;
};

export type PresupuestoItemInput = {
  descripcion: string;
  cantidad: number;
  costo_unitario: number;
  subtotal: number;
};

export type PresupuestoRow = {
  id_presupuesto: number;
  id_informe: number | null;
  sala: string;
  fecha: string;
  id_unidad: number | null;
  unidad_texto: string | null;
  tecnico_responsable: string;
  descripcion: string | null;
  moneda: MonedaPresupuesto;
  total: number;
  observaciones: string | null;
  created_at: Date | string | null;
  updated_at: Date | string | null;
  unidad?: string | null;
  nombre_de_la_unidad?: string | null;
  items: PresupuestoItemRow[];
};

export type PresupuestoInput = {
  id_informe: number | null;
  sala: string;
  fecha: string;
  id_unidad: number | null;
  unidad_texto: string | null;
  tecnico_responsable: string;
  descripcion: string | null;
  moneda: MonedaPresupuesto;
  total: number;
  observaciones: string | null;
  items: PresupuestoItemInput[];
};

export type HistorialActor = {
  usuario: string | null;
  email: string | null;
};

const SELECT_WITH_UNIDAD = `
  SELECT
    p.id_presupuesto,
    p.id_informe,
    p.sala,
    DATE_FORMAT(p.fecha, '%Y-%m-%d') AS fecha,
    p.id_unidad,
    p.unidad_texto,
    p.tecnico_responsable,
    p.descripcion,
    p.moneda,
    p.total,
    p.observaciones,
    p.created_at,
    p.updated_at,
    u.unidad AS unidad,
    COALESCE(u.nombre_de_la_unidad, p.unidad_texto) AS nombre_de_la_unidad
  FROM presupuestos p
  LEFT JOIN unidades u ON u.codigo_unidad = p.id_unidad
`;

function mapItemRow(raw: RowDataPacket): PresupuestoItemRow {
  return {
    id_item: Number(raw.id_item),
    id_presupuesto: Number(raw.id_presupuesto),
    descripcion: String(raw.descripcion),
    cantidad: Number(raw.cantidad),
    costo_unitario: Number(raw.costo_unitario),
    subtotal: Number(raw.subtotal),
  };
}

function mapPresupuestoRow(raw: RowDataPacket, items: PresupuestoItemRow[]): PresupuestoRow {
  return {
    id_presupuesto: Number(raw.id_presupuesto),
    id_informe: raw.id_informe !== null && raw.id_informe !== undefined ? Number(raw.id_informe) : null,
    sala: String(raw.sala),
    fecha: String(raw.fecha),
    id_unidad: raw.id_unidad !== null && raw.id_unidad !== undefined ? Number(raw.id_unidad) : null,
    unidad_texto: raw.unidad_texto ?? null,
    tecnico_responsable: String(raw.tecnico_responsable),
    descripcion: raw.descripcion ?? null,
    moneda: raw.moneda as MonedaPresupuesto,
    total: Number(raw.total),
    observaciones: raw.observaciones ?? null,
    created_at: raw.created_at ?? null,
    updated_at: raw.updated_at ?? null,
    unidad: raw.unidad ?? null,
    nombre_de_la_unidad: raw.nombre_de_la_unidad ?? null,
    items,
  };
}

async function fetchItemsForPresupuestos(
  ids: number[],
  connection?: PoolConnection,
): Promise<Map<number, PresupuestoItemRow[]>> {
  const map = new Map<number, PresupuestoItemRow[]>();
  if (ids.length === 0) return map;

  const executor = connection ?? pool;
  const placeholders = ids.map(() => '?').join(', ');
  const [itemRows] = await executor.execute<RowDataPacket[]>(
    `SELECT id_item, id_presupuesto, descripcion, cantidad, costo_unitario, subtotal
     FROM presupuestos_items
     WHERE id_presupuesto IN (${placeholders})
     ORDER BY id_item ASC`,
    ids,
  );

  for (const row of itemRows) {
    const mapped = mapItemRow(row);
    const list = map.get(mapped.id_presupuesto) ?? [];
    list.push(mapped);
    map.set(mapped.id_presupuesto, list);
  }

  return map;
}

async function insertItems(
  conn: PoolConnection,
  id_presupuesto: number,
  items: PresupuestoItemInput[],
): Promise<void> {
  for (const item of items) {
    await conn.execute<ResultSetHeader>(
      `INSERT INTO presupuestos_items
         (id_presupuesto, descripcion, cantidad, costo_unitario, subtotal)
       VALUES (?, ?, ?, ?, ?)`,
      [id_presupuesto, item.descripcion, item.cantidad, item.costo_unitario, item.subtotal],
    );
  }
}

export async function listPresupuestos(filters: {
  salas?: string[];
  id_informe?: number;
}): Promise<PresupuestoRow[]> {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (filters.salas && filters.salas.length > 0) {
    const placeholders = filters.salas.map(() => 'LOWER(TRIM(?))').join(', ');
    conditions.push(`LOWER(TRIM(p.sala)) IN (${placeholders})`);
    params.push(...filters.salas);
  }

  if (filters.id_informe !== undefined) {
    conditions.push('p.id_informe = ?');
    params.push(filters.id_informe);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rows] = await pool.execute<RowDataPacket[]>(
    `${SELECT_WITH_UNIDAD}
     ${whereClause}
     ORDER BY p.fecha DESC, p.id_presupuesto DESC`,
    params,
  );

  const ids = rows.map((r) => Number(r.id_presupuesto));
  const itemsByPresupuesto = await fetchItemsForPresupuestos(ids);

  return rows.map((row) =>
    mapPresupuestoRow(row, itemsByPresupuesto.get(Number(row.id_presupuesto)) ?? []),
  );
}

export async function getPresupuestoById(
  id_presupuesto: number,
): Promise<PresupuestoRow | null> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `${SELECT_WITH_UNIDAD}
     WHERE p.id_presupuesto = ?
     LIMIT 1`,
    [id_presupuesto],
  );

  if (rows.length === 0) return null;
  const itemsMap = await fetchItemsForPresupuestos([id_presupuesto]);
  return mapPresupuestoRow(rows[0], itemsMap.get(id_presupuesto) ?? []);
}

export async function createPresupuestoWithHistorial(
  input: PresupuestoInput,
  actor: HistorialActor,
  buildEvento: (createdId: number) => string,
): Promise<PresupuestoRow> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO presupuestos
         (id_informe, sala, fecha, id_unidad, unidad_texto, tecnico_responsable, descripcion, moneda, total, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.id_informe,
        input.sala,
        input.fecha,
        input.id_unidad,
        input.unidad_texto,
        input.tecnico_responsable,
        input.descripcion,
        input.moneda,
        input.total,
        input.observaciones,
      ],
    );

    const createdId = Number(result.insertId);
    await insertItems(conn, createdId, input.items);

    await writeHistorial(
      {
        usuario: actor.usuario,
        email: actor.email,
        evento: buildEvento(createdId),
      },
      conn,
    );

    const [rows] = await conn.execute<RowDataPacket[]>(
      `${SELECT_WITH_UNIDAD}
       WHERE p.id_presupuesto = ?
       LIMIT 1`,
      [createdId],
    );
    const itemsMap = await fetchItemsForPresupuestos([createdId], conn);

    await conn.commit();
    return mapPresupuestoRow(rows[0], itemsMap.get(createdId) ?? []);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function updatePresupuestoWithHistorial(
  id_presupuesto: number,
  input: PresupuestoInput,
  actor: HistorialActor,
  assertAllowed: (previous: PresupuestoRow) => void,
  buildEvento: (previous: PresupuestoRow) => string,
): Promise<PresupuestoRow | null> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.execute<RowDataPacket[]>(
      `SELECT
         id_presupuesto,
         id_informe,
         sala,
         DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha,
         id_unidad,
         unidad_texto,
         tecnico_responsable,
         descripcion,
         moneda,
         total,
         observaciones,
         created_at,
         updated_at
       FROM presupuestos
       WHERE id_presupuesto = ?
       FOR UPDATE`,
      [id_presupuesto],
    );

    if (existingRows.length === 0) {
      await conn.rollback();
      return null;
    }

    const previousItemsMap = await fetchItemsForPresupuestos([id_presupuesto], conn);
    const previous = mapPresupuestoRow(existingRows[0], previousItemsMap.get(id_presupuesto) ?? []);

    assertAllowed(previous);

    await conn.execute<ResultSetHeader>(
      `UPDATE presupuestos
       SET id_informe = ?,
           sala = ?,
           fecha = ?,
           id_unidad = ?,
           unidad_texto = ?,
           tecnico_responsable = ?,
           descripcion = ?,
           moneda = ?,
           total = ?,
           observaciones = ?
       WHERE id_presupuesto = ?`,
      [
        input.id_informe,
        input.sala,
        input.fecha,
        input.id_unidad,
        input.unidad_texto,
        input.tecnico_responsable,
        input.descripcion,
        input.moneda,
        input.total,
        input.observaciones,
        id_presupuesto,
      ],
    );

    await conn.execute<ResultSetHeader>(
      `DELETE FROM presupuestos_items WHERE id_presupuesto = ?`,
      [id_presupuesto],
    );
    await insertItems(conn, id_presupuesto, input.items);

    await writeHistorial(
      {
        usuario: actor.usuario,
        email: actor.email,
        evento: buildEvento(previous),
      },
      conn,
    );

    const [updatedRows] = await conn.execute<RowDataPacket[]>(
      `${SELECT_WITH_UNIDAD}
       WHERE p.id_presupuesto = ?
       LIMIT 1`,
      [id_presupuesto],
    );
    const updatedItemsMap = await fetchItemsForPresupuestos([id_presupuesto], conn);

    await conn.commit();
    return mapPresupuestoRow(updatedRows[0], updatedItemsMap.get(id_presupuesto) ?? []);
  } catch (err) {
    await conn.rollback();
    if (err instanceof HttpError) throw err;
    throw err;
  } finally {
    conn.release();
  }
}

export async function deletePresupuestoWithHistorial(
  id_presupuesto: number,
  actor: HistorialActor,
  assertAllowed: (existing: PresupuestoRow) => void,
  buildEvento: (deleted: PresupuestoRow) => string,
): Promise<PresupuestoRow | null> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.execute<RowDataPacket[]>(
      `SELECT
         id_presupuesto,
         id_informe,
         sala,
         DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha,
         id_unidad,
         unidad_texto,
         tecnico_responsable,
         descripcion,
         moneda,
         total,
         observaciones,
         created_at,
         updated_at
       FROM presupuestos
       WHERE id_presupuesto = ?
       FOR UPDATE`,
      [id_presupuesto],
    );

    if (existingRows.length === 0) {
      await conn.rollback();
      return null;
    }

    const existingItemsMap = await fetchItemsForPresupuestos([id_presupuesto], conn);
    const existing = mapPresupuestoRow(existingRows[0], existingItemsMap.get(id_presupuesto) ?? []);

    assertAllowed(existing);

    await conn.execute<ResultSetHeader>(
      `DELETE FROM presupuestos WHERE id_presupuesto = ?`,
      [id_presupuesto],
    );

    await writeHistorial(
      {
        usuario: actor.usuario,
        email: actor.email,
        evento: buildEvento(existing),
      },
      conn,
    );

    await conn.commit();
    return existing;
  } catch (err) {
    await conn.rollback();
    if (err instanceof HttpError) throw err;
    throw err;
  } finally {
    conn.release();
  }
}
