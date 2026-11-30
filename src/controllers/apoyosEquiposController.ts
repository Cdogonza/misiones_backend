import type { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { HttpError } from '../utils/httpError';
import {
  createApoyoEquipo,
  deleteApoyoEquipo,
  getApoyoEquipoById,
  listApoyosEquipos,
  updateApoyoEquipo,
  ApoyoEquipoInput,
  EstadoApoyoEquipo,
  DetalleApoyoEquipoItem,
} from '../db/apoyosEquiposRepo';

const VALID_ESTADOS: EstadoApoyoEquipo[] = ['pendiente', 'preparado', 'entregado', 'devuelto'];

function toPositiveInt(value: unknown, fieldName: string): number {
  const parsed = Number(value);
  if (isNaN(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, `El campo ${fieldName} debe ser un entero positivo`);
  }
  return parsed;
}

function parseItems(rawItems: any): DetalleApoyoEquipoItem[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new HttpError(400, 'Debe incluir al menos un equipo en la solicitud (campo items)');
  }

  return rawItems.map((it, idx) => {
    if (!it || typeof it !== 'object') {
      throw new HttpError(400, `El equipo #${idx + 1} debe ser un objeto válido`);
    }

    if (it.equipo === undefined || it.equipo === null || String(it.equipo).trim() === '') {
      throw new HttpError(400, `El campo equipo del ítem #${idx + 1} es obligatorio`);
    }

    if (it.cantidad === undefined || it.cantidad === null || it.cantidad === '') {
      throw new HttpError(400, `La cantidad del ítem #${idx + 1} es obligatoria`);
    }

    const cantNum = Number(it.cantidad);
    if (isNaN(cantNum) || !Number.isInteger(cantNum) || cantNum <= 0) {
      throw new HttpError(400, `La cantidad del ítem #${idx + 1} debe ser un entero mayor o igual a 1`);
    }

    return {
      id_detalle_equipo: it.id_detalle_equipo ? Number(it.id_detalle_equipo) : undefined,
      equipo: String(it.equipo).trim(),
      cantidad: cantNum,
      descripcion: it.descripcion !== undefined && it.descripcion !== null ? String(it.descripcion).trim() : null,
    };
  });
}

function parsePostInput(body: any): ApoyoEquipoInput {
  if (!body || typeof body !== 'object') {
    throw new HttpError(400, 'El cuerpo de la solicitud debe ser un objeto JSON');
  }

  // 1. unidad
  if (body.unidad === undefined || body.unidad === null || String(body.unidad).trim() === '') {
    throw new HttpError(400, 'El campo unidad es obligatorio y no puede estar vacío');
  }

  // 2. fecha_inicio
  if (body.fecha_inicio === undefined || body.fecha_inicio === null || String(body.fecha_inicio).trim() === '') {
    throw new HttpError(400, 'El campo fecha_inicio es obligatorio y no puede estar vacío');
  }

  // 3. fecha_fin
  if (body.fecha_fin === undefined || body.fecha_fin === null || String(body.fecha_fin).trim() === '') {
    throw new HttpError(400, 'El campo fecha_fin es obligatorio y no puede estar vacío');
  }

  // Optional: estado
  let estado: EstadoApoyoEquipo = 'pendiente';
  if (body.estado !== undefined && body.estado !== null && String(body.estado).trim() !== '') {
    const estadoStr = String(body.estado).trim() as EstadoApoyoEquipo;
    if (!VALID_ESTADOS.includes(estadoStr)) {
      throw new HttpError(400, `El campo estado debe ser uno de: ${VALID_ESTADOS.join(', ')}`);
    }
    estado = estadoStr;
  }

  // Parse items (or single item legacy fallback)
  let items: DetalleApoyoEquipoItem[];
  if (Array.isArray(body.items)) {
    items = parseItems(body.items);
  } else if (body.equipo !== undefined && body.equipo !== null && String(body.equipo).trim() !== '') {
    const cantNum = Number(body.cantidad || 1);
    items = [
      {
        equipo: String(body.equipo).trim(),
        cantidad: !isNaN(cantNum) && cantNum > 0 ? cantNum : 1,
        descripcion: body.descripcion !== undefined && body.descripcion !== null ? String(body.descripcion).trim() : null,
      },
    ];
  } else {
    throw new HttpError(400, 'Debe incluir al menos un equipo en la solicitud (campo items)');
  }

  return {
    unidad: String(body.unidad).trim(),
    fecha_inicio: String(body.fecha_inicio).trim(),
    fecha_fin: String(body.fecha_fin).trim(),
    estado,
    observacion: body.observacion !== undefined && body.observacion !== null ? String(body.observacion).trim() : null,
    items,
  };
}

function parsePutInput(body: any, existing: ApoyoEquipoInput): ApoyoEquipoInput {
  if (!body || typeof body !== 'object') {
    throw new HttpError(400, 'El cuerpo de la solicitud debe ser un objeto JSON');
  }

  let unidad = existing.unidad;
  if (body.unidad !== undefined) {
    if (body.unidad === null || String(body.unidad).trim() === '') {
      throw new HttpError(400, 'El campo unidad no puede estar vacío');
    }
    unidad = String(body.unidad).trim();
  }

  let fecha_inicio = existing.fecha_inicio;
  if (body.fecha_inicio !== undefined) {
    if (body.fecha_inicio === null || String(body.fecha_inicio).trim() === '') {
      throw new HttpError(400, 'El campo fecha_inicio no puede estar vacío');
    }
    fecha_inicio = String(body.fecha_inicio).trim();
  }

  let fecha_fin = existing.fecha_fin;
  if (body.fecha_fin !== undefined) {
    if (body.fecha_fin === null || String(body.fecha_fin).trim() === '') {
      throw new HttpError(400, 'El campo fecha_fin no puede estar vacío');
    }
    fecha_fin = String(body.fecha_fin).trim();
  }

  let estado = existing.estado ?? 'pendiente';
  if (body.estado !== undefined) {
    const estadoStr = String(body.estado).trim() as EstadoApoyoEquipo;
    if (!VALID_ESTADOS.includes(estadoStr)) {
      throw new HttpError(400, `El campo estado debe ser uno de: ${VALID_ESTADOS.join(', ')}`);
    }
    estado = estadoStr;
  }

  let observacion = existing.observacion;
  if (body.observacion !== undefined) {
    observacion = body.observacion !== null ? String(body.observacion).trim() : null;
  }

  let items = existing.items;
  if (Array.isArray(body.items)) {
    items = parseItems(body.items);
  } else if (body.equipo !== undefined && body.equipo !== null && String(body.equipo).trim() !== '') {
    const cantNum = Number(body.cantidad || 1);
    items = [
      {
        equipo: String(body.equipo).trim(),
        cantidad: !isNaN(cantNum) && cantNum > 0 ? cantNum : 1,
        descripcion: body.descripcion !== undefined && body.descripcion !== null ? String(body.descripcion).trim() : null,
      },
    ];
  }

  return {
    unidad,
    fecha_inicio,
    fecha_fin,
    estado,
    observacion,
    items,
  };
}

export const getApoyosEquipos = asyncHandler(async (_req: Request, res: Response) => {
  const list = await listApoyosEquipos();
  return res.status(200).json(list);
});

export const getApoyoEquipo = asyncHandler(async (req: Request, res: Response) => {
  const id = toPositiveInt(req.params.id, 'id');
  const item = await getApoyoEquipoById(id);
  if (!item) {
    throw new HttpError(404, 'Apoyo de equipo no encontrado');
  }
  return res.status(200).json(item);
});

export const postApoyoEquipo = asyncHandler(async (req: Request, res: Response) => {
  const input = parsePostInput(req.body);
  const insertId = await createApoyoEquipo(input);
  const created = await getApoyoEquipoById(insertId);
  return res.status(201).json(created || { id_apoyo_equipo: insertId, ...input });
});

export const putApoyoEquipo = asyncHandler(async (req: Request, res: Response) => {
  const id = toPositiveInt(req.params.id, 'id');
  const existing = await getApoyoEquipoById(id);
  if (!existing) {
    throw new HttpError(404, 'Apoyo de equipo no encontrado');
  }

  const input = parsePutInput(req.body, existing);
  await updateApoyoEquipo(id, input);
  const updated = await getApoyoEquipoById(id);
  return res.status(200).json(updated);
});

export const removeApoyoEquipo = asyncHandler(async (req: Request, res: Response) => {
  const id = toPositiveInt(req.params.id, 'id');
  const deleted = await deleteApoyoEquipo(id);
  if (!deleted) {
    throw new HttpError(404, 'Apoyo de equipo no encontrado');
  }
  return res.status(200).json({
    message: 'Apoyo de equipo eliminado correctamente',
    id_apoyo_equipo: id,
  });
});
