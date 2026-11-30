import type { ResultSetHeader } from 'mysql2/promise';
import { pool } from './pool';

export type EstadoApoyoEquipo = 'pendiente' | 'preparado' | 'entregado' | 'devuelto';

export type DetalleApoyoEquipoItem = {
  id_detalle_equipo?: number;
  id_apoyo_equipo?: number;
  equipo: string;
  cantidad: number;
  descripcion?: string | null;
};

export type ApoyoEquipoRow = {
  id_apoyo_equipo: number;
  unidad: string;
  fecha_inicio: string;
  fecha_fin: string;
  estado: EstadoApoyoEquipo;
  observacion: string | null;
  items: DetalleApoyoEquipoItem[];
  created_at?: string;
  updated_at?: string;
};

export type ApoyoEquipoInput = {
  unidad: string;
  fecha_inicio: string;
  fecha_fin: string;
  estado?: EstadoApoyoEquipo;
  observacion?: string | null;
  items: {
    id_detalle_equipo?: number;
    equipo: string;
    cantidad: number;
    descripcion?: string | null;
  }[];
};

function formatDate(val: any): string {
  if (!val) return '';
  if (val instanceof Date) {
    const year = val.getFullYear();
    const month = String(val.getMonth() + 1).padStart(2, '0');
    const day = String(val.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  const str = String(val);
  return str.includes('T') ? str.split('T')[0] : str;
}

export async function listApoyosEquipos(): Promise<ApoyoEquipoRow[]> {
  const [masterRows] = await pool.execute(
    'SELECT id_apoyo_equipo, unidad, cantidad, equipo, descripcion, fecha_inicio, fecha_fin, estado, observacion, created_at, updated_at FROM apoyos_equipos ORDER BY created_at DESC, id_apoyo_equipo DESC'
  );
  const masters = masterRows as any[];

  if (masters.length === 0) return [];

  const ids = masters.map(m => Number(m.id_apoyo_equipo));
  const placeholders = ids.map(() => '?').join(',');
  const [itemRows] = await pool.execute(
    `SELECT id_detalle_equipo, id_apoyo_equipo, equipo, cantidad, descripcion FROM apoyos_equipos_items WHERE id_apoyo_equipo IN (${placeholders}) ORDER BY id_detalle_equipo ASC`,
    ids
  );
  const items = itemRows as any[];

  const itemsByMasterId = new Map<number, DetalleApoyoEquipoItem[]>();
  for (const it of items) {
    const masterId = Number(it.id_apoyo_equipo);
    const list = itemsByMasterId.get(masterId) ?? [];
    list.push({
      id_detalle_equipo: Number(it.id_detalle_equipo),
      id_apoyo_equipo: masterId,
      equipo: String(it.equipo),
      cantidad: Number(it.cantidad),
      descripcion: it.descripcion ? String(it.descripcion) : null,
    });
    itemsByMasterId.set(masterId, list);
  }

  return masters.map(m => {
    const masterId = Number(m.id_apoyo_equipo);
    let detailItems = itemsByMasterId.get(masterId);

    // Fallback para registros simples/legacy sin items
    if ((!detailItems || detailItems.length === 0) && m.equipo) {
      detailItems = [
        {
          equipo: String(m.equipo),
          cantidad: Number(m.cantidad || 1),
          descripcion: m.descripcion ? String(m.descripcion) : null,
        },
      ];
    }

    return {
      id_apoyo_equipo: masterId,
      unidad: String(m.unidad),
      fecha_inicio: formatDate(m.fecha_inicio),
      fecha_fin: formatDate(m.fecha_fin),
      estado: (m.estado as EstadoApoyoEquipo) || 'pendiente',
      observacion: m.observacion ? String(m.observacion) : null,
      items: detailItems || [],
      created_at: m.created_at instanceof Date ? m.created_at.toISOString() : (m.created_at ? String(m.created_at) : undefined),
      updated_at: m.updated_at instanceof Date ? m.updated_at.toISOString() : (m.updated_at ? String(m.updated_at) : undefined),
    };
  });
}

export async function getApoyoEquipoById(id: number): Promise<ApoyoEquipoRow | null> {
  const [rows] = await pool.execute(
    'SELECT id_apoyo_equipo, unidad, cantidad, equipo, descripcion, fecha_inicio, fecha_fin, estado, observacion, created_at, updated_at FROM apoyos_equipos WHERE id_apoyo_equipo = ? LIMIT 1',
    [id]
  );
  const masters = rows as any[];
  if (masters.length === 0) return null;
  const m = masters[0];
  const masterId = Number(m.id_apoyo_equipo);

  const [itemRows] = await pool.execute(
    'SELECT id_detalle_equipo, id_apoyo_equipo, equipo, cantidad, descripcion FROM apoyos_equipos_items WHERE id_apoyo_equipo = ? ORDER BY id_detalle_equipo ASC',
    [masterId]
  );
  let detailItems: DetalleApoyoEquipoItem[] = (itemRows as any[]).map(it => ({
    id_detalle_equipo: Number(it.id_detalle_equipo),
    id_apoyo_equipo: masterId,
    equipo: String(it.equipo),
    cantidad: Number(it.cantidad),
    descripcion: it.descripcion ? String(it.descripcion) : null,
  }));

  if (detailItems.length === 0 && m.equipo) {
    detailItems = [
      {
        equipo: String(m.equipo),
        cantidad: Number(m.cantidad || 1),
        descripcion: m.descripcion ? String(m.descripcion) : null,
      },
    ];
  }

  return {
    id_apoyo_equipo: masterId,
    unidad: String(m.unidad),
    fecha_inicio: formatDate(m.fecha_inicio),
    fecha_fin: formatDate(m.fecha_fin),
    estado: (m.estado as EstadoApoyoEquipo) || 'pendiente',
    observacion: m.observacion ? String(m.observacion) : null,
    items: detailItems,
    created_at: m.created_at instanceof Date ? m.created_at.toISOString() : (m.created_at ? String(m.created_at) : undefined),
    updated_at: m.updated_at instanceof Date ? m.updated_at.toISOString() : (m.updated_at ? String(m.updated_at) : undefined),
  };
}

export async function createApoyoEquipo(data: ApoyoEquipoInput): Promise<number> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const firstItem = data.items && data.items.length > 0 ? data.items[0] : null;
    const [masterResult] = await connection.execute<ResultSetHeader>(
      `INSERT INTO apoyos_equipos 
        (unidad, cantidad, equipo, descripcion, fecha_inicio, fecha_fin, estado, observacion) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.unidad,
        firstItem ? firstItem.cantidad : 1,
        firstItem ? firstItem.equipo : null,
        firstItem ? (firstItem.descripcion ?? null) : null,
        data.fecha_inicio,
        data.fecha_fin,
        data.estado ?? 'pendiente',
        data.observacion ?? null,
      ]
    );

    const masterId = masterResult.insertId;

    for (const item of data.items) {
      await connection.execute(
        `INSERT INTO apoyos_equipos_items (id_apoyo_equipo, equipo, cantidad, descripcion)
         VALUES (?, ?, ?, ?)`,
        [masterId, item.equipo, item.cantidad, item.descripcion ?? null]
      );
    }

    await connection.commit();
    return masterId;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateApoyoEquipo(id: number, data: ApoyoEquipoInput): Promise<boolean> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const firstItem = data.items && data.items.length > 0 ? data.items[0] : null;

    const [updateResult] = await connection.execute<ResultSetHeader>(
      `UPDATE apoyos_equipos 
       SET unidad = ?, cantidad = ?, equipo = ?, descripcion = ?, fecha_inicio = ?, fecha_fin = ?, estado = ?, observacion = ? 
       WHERE id_apoyo_equipo = ?`,
      [
        data.unidad,
        firstItem ? firstItem.cantidad : null,
        firstItem ? firstItem.equipo : null,
        firstItem ? (firstItem.descripcion ?? null) : null,
        data.fecha_inicio,
        data.fecha_fin,
        data.estado ?? 'pendiente',
        data.observacion ?? null,
        id,
      ]
    );

    if (updateResult.affectedRows === 0) {
      await connection.rollback();
      return false;
    }

    if (data.items) {
      await connection.execute('DELETE FROM apoyos_equipos_items WHERE id_apoyo_equipo = ?', [id]);
      for (const item of data.items) {
        await connection.execute(
          `INSERT INTO apoyos_equipos_items (id_apoyo_equipo, equipo, cantidad, descripcion)
           VALUES (?, ?, ?, ?)`,
          [id, item.equipo, item.cantidad, item.descripcion ?? null]
        );
      }
    }

    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteApoyoEquipo(id: number): Promise<boolean> {
  const [result] = await pool.execute<ResultSetHeader>(
    'DELETE FROM apoyos_equipos WHERE id_apoyo_equipo = ?',
    [id]
  );
  return result.affectedRows > 0;
}
