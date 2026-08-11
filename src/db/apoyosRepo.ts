import type { ResultSetHeader } from 'mysql2/promise';
import { pool } from './pool';

export type ApoyoRow = {
  id_apoyo: number;
  fecha_solicitud: string; // 'YYYY-MM-DD'
  unidad_solicitante: string;
  motivo: string;
  fecha_coordinacion: string | null; // 'YYYY-MM-DD' or null
  realizado: boolean; // mapped from TINYINT(1)
  detalles: string | null;
};

export type ApoyoInput = Omit<ApoyoRow, 'id_apoyo'>;

export async function listApoyos(): Promise<ApoyoRow[]> {
  const [rows] = await pool.execute(
    'SELECT id_apoyo, fecha_solicitud, unidad_solicitante, motivo, fecha_coordinacion, realizado, detalles FROM apoyos ORDER BY id_apoyo DESC'
  );
  return (rows as any[]).map(row => ({
    ...row,
    realizado: !!row.realizado,
    fecha_solicitud: row.fecha_solicitud instanceof Date ? row.fecha_solicitud.toISOString().split('T')[0] : row.fecha_solicitud,
    fecha_coordinacion: row.fecha_coordinacion instanceof Date ? row.fecha_coordinacion.toISOString().split('T')[0] : row.fecha_coordinacion,
    detalles: row.detalles
  }));
}

export async function getApoyoById(id: number): Promise<ApoyoRow | null> {
  const [rows] = await pool.execute(
    'SELECT id_apoyo, fecha_solicitud, unidad_solicitante, motivo, fecha_coordinacion, realizado, detalles FROM apoyos WHERE id_apoyo = ? LIMIT 1',
    [id]
  );
  const typed = rows as any[];
  if (typed.length === 0) return null;
  const row = typed[0];
  return {
    ...row,
    realizado: !!row.realizado,
    fecha_solicitud: row.fecha_solicitud instanceof Date ? row.fecha_solicitud.toISOString().split('T')[0] : row.fecha_solicitud,
    fecha_coordinacion: row.fecha_coordinacion instanceof Date ? row.fecha_coordinacion.toISOString().split('T')[0] : row.fecha_coordinacion,
    detalles: row.detalles
  };
}

export async function createApoyo(data: ApoyoInput): Promise<number> {
  const [result] = await pool.execute<ResultSetHeader>(
    'INSERT INTO apoyos (fecha_solicitud, unidad_solicitante, motivo, fecha_coordinacion, realizado, detalles) VALUES (?, ?, ?, ?, ?, ?)',
    [
      data.fecha_solicitud,
      data.unidad_solicitante,
      data.motivo,
      data.fecha_coordinacion || null,
      data.realizado ? 1 : 0,
      data.detalles || null
    ]
  );
  return result.insertId;
}

export async function updateApoyo(id: number, data: ApoyoInput): Promise<boolean> {
  const [result] = await pool.execute<ResultSetHeader>(
    'UPDATE apoyos SET fecha_solicitud = ?, unidad_solicitante = ?, motivo = ?, fecha_coordinacion = ?, realizado = ?, detalles = ? WHERE id_apoyo = ?',
    [
      data.fecha_solicitud,
      data.unidad_solicitante,
      data.motivo,
      data.fecha_coordinacion || null,
      data.realizado ? 1 : 0,
      data.detalles || null,
      id
    ]
  );
  return result.affectedRows > 0;
}

export async function deleteApoyo(id: number): Promise<boolean> {
  const [result] = await pool.execute<ResultSetHeader>(
    'DELETE FROM apoyos WHERE id_apoyo = ?',
    [id]
  );
  return result.affectedRows > 0;
}
