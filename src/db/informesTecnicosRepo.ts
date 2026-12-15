import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';

import { pool } from './pool';
import { writeHistorial } from './historialRepo';
import { HttpError } from '../utils/httpError';

export type InformeTecnicoRow = {
  id_informe: number;
  sala: string;
  fecha: string;
  id_unidad: number | null;
  unidad_texto: string | null;
  objetivo: string;
  desarrollo: string;
  tecnico_responsable: string;
  conclusiones: string;
  created_at: Date | string | null;
  updated_at: Date | string | null;
  unidad?: string | null;
  nombre_de_la_unidad?: string | null;
};

export type InformeTecnicoInput = {
  sala: string;
  fecha: string;
  id_unidad: number | null;
  unidad_texto: string | null;
  objetivo: string;
  desarrollo: string;
  tecnico_responsable: string;
  conclusiones: string;
};

export type HistorialActor = {
  usuario: string | null;
  email: string | null;
};

const SELECT_WITH_UNIDAD = `
  SELECT
    it.id_informe,
    it.sala,
    DATE_FORMAT(it.fecha, '%Y-%m-%d') AS fecha,
    it.id_unidad,
    it.unidad_texto,
    it.objetivo,
    it.desarrollo,
    it.tecnico_responsable,
    it.conclusiones,
    it.created_at,
    it.updated_at,
    u.unidad,
    COALESCE(u.nombre_de_la_unidad, it.unidad_texto) AS nombre_de_la_unidad
  FROM informes_tecnicos it
  LEFT JOIN unidades u ON u.codigo_unidad = it.id_unidad
`;

export async function listInformesTecnicos(
  salasFilter?: string[],
): Promise<InformeTecnicoRow[]> {
  if (salasFilter && salasFilter.length > 0) {
    const placeholders = salasFilter.map(() => 'LOWER(TRIM(?))').join(', ');
    const [rows] = await pool.execute<RowDataPacket[]>(
      `${SELECT_WITH_UNIDAD}
       WHERE LOWER(TRIM(it.sala)) IN (${placeholders})
       ORDER BY it.fecha DESC, it.id_informe DESC`,
      salasFilter,
    );
    return rows as InformeTecnicoRow[];
  }

  const [rows] = await pool.execute<RowDataPacket[]>(
    `${SELECT_WITH_UNIDAD}
     ORDER BY it.fecha DESC, it.id_informe DESC`,
  );
  return rows as InformeTecnicoRow[];
}

export async function getInformeTecnicoById(
  id_informe: number,
): Promise<InformeTecnicoRow | null> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `${SELECT_WITH_UNIDAD}
     WHERE it.id_informe = ?
     LIMIT 1`,
    [id_informe],
  );
  const typed = rows as InformeTecnicoRow[];
  return typed[0] ?? null;
}

export async function createInformeTecnicoWithHistorial(
  input: InformeTecnicoInput,
  actor: HistorialActor,
  buildEvento: (createdId: number) => string,
): Promise<InformeTecnicoRow> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO informes_tecnicos
         (sala, fecha, id_unidad, unidad_texto, objetivo, desarrollo, tecnico_responsable, conclusiones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.sala,
        input.fecha,
        input.id_unidad,
        input.unidad_texto,
        input.objetivo,
        input.desarrollo,
        input.tecnico_responsable,
        input.conclusiones,
      ],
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
       WHERE it.id_informe = ?
       LIMIT 1`,
      [createdId],
    );

    await conn.commit();
    return (rows as InformeTecnicoRow[])[0];
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateInformeTecnicoWithHistorial(
  id_informe: number,
  input: InformeTecnicoInput,
  actor: HistorialActor,
  assertAllowed: (previous: InformeTecnicoRow) => void,
  buildEvento: (previous: InformeTecnicoRow) => string,
): Promise<InformeTecnicoRow | null> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.execute<RowDataPacket[]>(
      `SELECT
         id_informe,
         sala,
         DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha,
         id_unidad,
         unidad_texto,
         objetivo,
         desarrollo,
         tecnico_responsable,
         conclusiones,
         created_at,
         updated_at
       FROM informes_tecnicos
       WHERE id_informe = ?
       FOR UPDATE`,
      [id_informe],
    );

    const previous = (existingRows as InformeTecnicoRow[])[0];
    if (!previous) {
      await conn.rollback();
      return null;
    }

    assertAllowed(previous);

    await conn.execute<ResultSetHeader>(
      `UPDATE informes_tecnicos
       SET sala = ?,
           fecha = ?,
           id_unidad = ?,
           unidad_texto = ?,
           objetivo = ?,
           desarrollo = ?,
           tecnico_responsable = ?,
           conclusiones = ?
       WHERE id_informe = ?`,
      [
        input.sala,
        input.fecha,
        input.id_unidad,
        input.unidad_texto,
        input.objetivo,
        input.desarrollo,
        input.tecnico_responsable,
        input.conclusiones,
        id_informe,
      ],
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
       WHERE it.id_informe = ?
       LIMIT 1`,
      [id_informe],
    );

    await conn.commit();
    return (updatedRows as InformeTecnicoRow[])[0] ?? null;
  } catch (err) {
    await conn.rollback();
    if (err instanceof HttpError) throw err;
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteInformeTecnicoWithHistorial(
  id_informe: number,
  actor: HistorialActor,
  assertAllowed: (existing: InformeTecnicoRow) => void,
  buildEvento: (deleted: InformeTecnicoRow) => string,
): Promise<InformeTecnicoRow | null> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.execute<RowDataPacket[]>(
      `SELECT
         id_informe,
         sala,
         DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha,
         id_unidad,
         unidad_texto,
         objetivo,
         desarrollo,
         tecnico_responsable,
         conclusiones,
         created_at,
         updated_at
       FROM informes_tecnicos
       WHERE id_informe = ?
       FOR UPDATE`,
      [id_informe],
    );

    const existing = (existingRows as InformeTecnicoRow[])[0];
    if (!existing) {
      await conn.rollback();
      return null;
    }

    assertAllowed(existing);

    await conn.execute<ResultSetHeader>(
      `DELETE FROM informes_tecnicos
       WHERE id_informe = ?`,
      [id_informe],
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
