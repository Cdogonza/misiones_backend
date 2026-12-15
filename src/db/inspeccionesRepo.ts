import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';

import { pool } from './pool';
import { writeHistorial } from './historialRepo';

export type InspeccionRow = {
  id: number;
  id_unidad: number;
  equipo: string;
  componente: string;
  nro_serie: string | null;
  cantidad: number;
  unidad?: string | null;
  nombre_de_la_unidad?: string | null;
};

export type InspeccionInput = {
  id_unidad: number;
  equipo: string;
  componente: string;
  nro_serie: string | null;
  cantidad: number;
};

export type HistorialActor = {
  usuario: string | null;
  email: string | null;
};

const SELECT_WITH_UNIDAD = `
  SELECT
    i.id,
    i.id_unidad,
    i.equipo,
    i.componente,
    i.nro_serie,
    i.cantidad,
    u.unidad,
    u.nombre_de_la_unidad
  FROM inspecciones i
  LEFT JOIN unidades u ON u.codigo_unidad = i.id_unidad
`;

export type InspeccionesFilter = {
  id_unidad?: number;
  nro_serie?: string;
  search?: string;
};

export async function listInspecciones(
  filters: InspeccionesFilter,
): Promise<InspeccionRow[]> {
  const params: (number | string)[] = [];
  const conditions: string[] = [];

  if (filters.id_unidad !== undefined) {
    conditions.push('i.id_unidad = ?');
    params.push(filters.id_unidad);
  }

  if (filters.nro_serie && filters.nro_serie.trim().length > 0) {
    conditions.push('LOWER(i.nro_serie) LIKE LOWER(?)');
    params.push(`%${filters.nro_serie.trim()}%`);
  }

  if (filters.search && filters.search.trim().length > 0) {
    const pattern = `%${filters.search.trim()}%`;
    conditions.push(
      `(LOWER(i.equipo) LIKE LOWER(?) OR LOWER(i.componente) LIKE LOWER(?) OR LOWER(COALESCE(i.nro_serie, '')) LIKE LOWER(?))`,
    );
    params.push(pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBy =
    filters.id_unidad !== undefined
      ? 'ORDER BY i.equipo ASC, i.componente ASC, i.id ASC'
      : 'ORDER BY u.unidad ASC, i.equipo ASC, i.componente ASC, i.id ASC';

  const [rows] = await pool.execute<RowDataPacket[]>(
    `${SELECT_WITH_UNIDAD}
     ${whereClause}
     ${orderBy}`,
    params,
  );

  return rows as InspeccionRow[];
}

export async function getInspeccionById(id: number): Promise<InspeccionRow | null> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `${SELECT_WITH_UNIDAD}
     WHERE i.id = ?
     LIMIT 1`,
    [id],
  );

  const typed = rows as InspeccionRow[];
  return typed[0] ?? null;
}

export async function createInspeccionWithHistorial(
  input: InspeccionInput,
  actor: HistorialActor,
  buildEvento: (createdId: number) => string,
): Promise<InspeccionRow> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO inspecciones (id_unidad, equipo, componente, nro_serie, cantidad)
       VALUES (?, ?, ?, ?, ?)`,
      [input.id_unidad, input.equipo, input.componente, input.nro_serie, input.cantidad],
    );

    const createdId = Number(result.insertId);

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
       WHERE i.id = ?
       LIMIT 1`,
      [createdId],
    );

    await conn.commit();

    const typed = rows as InspeccionRow[];
    return typed[0];
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateInspeccionWithHistorial(
  id: number,
  input: InspeccionInput,
  actor: HistorialActor,
  buildEvento: (previous: InspeccionRow) => string,
): Promise<InspeccionRow | null> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.execute<RowDataPacket[]>(
      `SELECT id, id_unidad, equipo, componente, nro_serie, cantidad
       FROM inspecciones
       WHERE id = ?
       FOR UPDATE`,
      [id],
    );

    const previous = (existingRows as InspeccionRow[])[0];
    if (!previous) {
      await conn.rollback();
      return null;
    }

    await conn.execute<ResultSetHeader>(
      `UPDATE inspecciones
       SET id_unidad = ?, equipo = ?, componente = ?, nro_serie = ?, cantidad = ?
       WHERE id = ?`,
      [input.id_unidad, input.equipo, input.componente, input.nro_serie, input.cantidad, id],
    );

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
       WHERE i.id = ?
       LIMIT 1`,
      [id],
    );

    await conn.commit();

    const typed = updatedRows as InspeccionRow[];
    return typed[0] ?? null;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteInspeccionWithHistorial(
  id: number,
  actor: HistorialActor,
  buildEvento: (deleted: InspeccionRow) => string,
): Promise<InspeccionRow | null> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.execute<RowDataPacket[]>(
      `SELECT id, id_unidad, equipo, componente, nro_serie, cantidad
       FROM inspecciones
       WHERE id = ?
       FOR UPDATE`,
      [id],
    );

    const existing = (existingRows as InspeccionRow[])[0];
    if (!existing) {
      await conn.rollback();
      return null;
    }

    await conn.execute<ResultSetHeader>(
      `DELETE FROM inspecciones
       WHERE id = ?`,
      [id],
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
    throw err;
  } finally {
    conn.release();
  }
}
