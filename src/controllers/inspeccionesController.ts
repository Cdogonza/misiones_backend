import type { Request, Response } from 'express';

import { asyncHandler } from '../utils/asyncHandler';
import { HttpError } from '../utils/httpError';
import { findById } from '../db/usersRepo';
import { getUnidadById } from '../db/unidadesRepo';
import {
  createInspeccionWithHistorial,
  deleteInspeccionWithHistorial,
  getInspeccionById,
  listInspecciones,
  updateInspeccionWithHistorial,
  type InspeccionInput,
  type InspeccionRow,
} from '../db/inspeccionesRepo';

function parseStrictPositiveInt(value: unknown, errorMessage: string): number {
  if (value === undefined || value === null) {
    throw new HttpError(400, errorMessage);
  }
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) {
    throw new HttpError(400, errorMessage);
  }
  const parsed = Number(str);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, errorMessage);
  }
  return parsed;
}

function requiredString(value: unknown, field: string, maxLength = 255): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new HttpError(400, `El campo ${field} es obligatorio y debe ser un texto no vacío.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new HttpError(400, `El campo ${field} no puede superar los ${maxLength} caracteres.`);
  }
  return trimmed;
}

function optionalNroSerie(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new HttpError(400, 'El campo nro_serie debe ser un texto.');
  }
  const trimmed = String(value).trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 255) {
    throw new HttpError(400, 'El campo nro_serie no puede superar los 255 caracteres.');
  }
  return trimmed;
}

function parseCantidad(value: unknown): number {
  if (value === undefined || value === null || value === '') {
    return 1;
  }
  return parseStrictPositiveInt(value, 'El campo cantidad debe ser un número entero mayor o igual a 1.');
}

function parseInspeccionBody(body: Record<string, unknown>): InspeccionInput {
  return {
    id_unidad: parseStrictPositiveInt(
      body.id_unidad,
      'El campo id_unidad es obligatorio y debe ser un entero positivo válido.',
    ),
    equipo: requiredString(body.equipo, 'equipo'),
    componente: requiredString(body.componente, 'componente'),
    nro_serie: optionalNroSerie(body.nro_serie),
    cantidad: parseCantidad(body.cantidad),
  };
}

async function resolveLogUser(req: Request) {
  const userId = req.user?.idusuario;
  if (!userId) {
    return { usuario: req.user?.usuario ?? null, email: null };
  }
  const dbUser = await findById(userId);
  return {
    usuario: dbUser?.usuario ?? req.user?.usuario ?? null,
    email: dbUser?.correo ?? null,
  };
}

function formatSerie(nroSerie: string | null | undefined): string {
  return nroSerie && nroSerie.trim().length > 0 ? nroSerie : 'S/N';
}

function buildCreateEvento(id: number, input: InspeccionInput): string {
  return `CREATE inspecciones #${id} | unidad=${input.id_unidad} | eq=${input.equipo} | comp=${input.componente} | serie=${formatSerie(input.nro_serie)} | cant=${input.cantidad}`;
}

function buildEditEvento(id: number, prev: InspeccionRow, next: InspeccionInput): string {
  const cambios: string[] = [];

  if (Number(prev.id_unidad) !== next.id_unidad) {
    cambios.push(`unidad:${prev.id_unidad}->${next.id_unidad}`);
  }
  if (prev.equipo !== next.equipo) {
    cambios.push(`eq:${prev.equipo}->${next.equipo}`);
  }
  if (prev.componente !== next.componente) {
    cambios.push(`comp:${prev.componente}->${next.componente}`);
  }
  if ((prev.nro_serie ?? null) !== next.nro_serie) {
    cambios.push(`serie:${formatSerie(prev.nro_serie)}->${formatSerie(next.nro_serie)}`);
  }
  if (Number(prev.cantidad) !== next.cantidad) {
    cambios.push(`cant:${prev.cantidad}->${next.cantidad}`);
  }

  if (cambios.length === 0) {
    return `EDIT inspecciones #${id} | unidad=${next.id_unidad} | sin cambios`;
  }

  return `EDIT inspecciones #${id} | unidad=${next.id_unidad} | ${cambios.join(', ')}`;
}

function buildDeleteEvento(deleted: InspeccionRow): string {
  return `DELETE inspecciones #${deleted.id} | unidad=${deleted.id_unidad} | eq=${deleted.equipo} | comp=${deleted.componente} | serie=${formatSerie(deleted.nro_serie)} | cant=${deleted.cantidad}`;
}

export const getInspecciones = asyncHandler(async (req: Request, res: Response) => {
  const rawIdUnidad = req.query.id_unidad;
  const rawNroSerie = req.query.nro_serie;

  const hasIdUnidad =
    rawIdUnidad !== undefined &&
    (Array.isArray(rawIdUnidad) || String(rawIdUnidad).trim().length > 0);

  if (rawNroSerie !== undefined && typeof rawNroSerie !== 'string') {
    throw new HttpError(400, 'El parámetro nro_serie debe ser un texto válido.');
  }

  const nroSerie = typeof rawNroSerie === 'string' ? rawNroSerie.trim() : '';
  const hasNroSerie = nroSerie.length > 0;

  if (!hasIdUnidad && !hasNroSerie) {
    throw new HttpError(
      400,
      'Debe proporcionar id_unidad o nro_serie para consultar inspecciones.',
    );
  }

  const idUnidad = hasIdUnidad
    ? parseStrictPositiveInt(
        rawIdUnidad,
        'El parámetro id_unidad debe ser un entero positivo válido.',
      )
    : undefined;

  if (hasNroSerie && idUnidad === undefined && nroSerie.length < 2) {
    throw new HttpError(
      400,
      'El parámetro nro_serie debe tener al menos 2 caracteres cuando no se especifica id_unidad.',
    );
  }

  const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

  const rows = await listInspecciones({
    id_unidad: idUnidad,
    nro_serie: hasNroSerie ? nroSerie : undefined,
    search,
  });
  return res.json(rows);
});

export const getInspeccion = asyncHandler(async (req: Request, res: Response) => {
  const id = parseStrictPositiveInt(req.params.id, 'El parámetro id debe ser un entero positivo válido.');
  const row = await getInspeccionById(id);
  if (!row) {
    throw new HttpError(404, 'Registro de inspección no encontrado.');
  }
  return res.json(row);
});

export const postInspeccion = asyncHandler(async (req: Request, res: Response) => {
  const input = parseInspeccionBody((req.body ?? {}) as Record<string, unknown>);

  const unidad = await getUnidadById(input.id_unidad);
  if (!unidad) {
    throw new HttpError(400, 'La unidad indicada (id_unidad) no existe.');
  }

  const actor = await resolveLogUser(req);
  const created = await createInspeccionWithHistorial(input, actor, (createdId) =>
    buildCreateEvento(createdId, input),
  );

  return res.status(201).json(created);
});

export const putInspeccion = asyncHandler(async (req: Request, res: Response) => {
  const id = parseStrictPositiveInt(req.params.id, 'El parámetro id debe ser un entero positivo válido.');
  const input = parseInspeccionBody((req.body ?? {}) as Record<string, unknown>);

  const unidad = await getUnidadById(input.id_unidad);
  if (!unidad) {
    throw new HttpError(400, 'La unidad indicada (id_unidad) no existe.');
  }

  const actor = await resolveLogUser(req);
  const updated = await updateInspeccionWithHistorial(id, input, actor, (previous) =>
    buildEditEvento(id, previous, input),
  );

  if (!updated) {
    throw new HttpError(404, 'Registro de inspección no encontrado.');
  }

  return res.status(200).json(updated);
});

export const deleteInspeccion = asyncHandler(async (req: Request, res: Response) => {
  const id = parseStrictPositiveInt(req.params.id, 'El parámetro id debe ser un entero positivo válido.');

  const actor = await resolveLogUser(req);
  const deleted = await deleteInspeccionWithHistorial(id, actor, (existing) =>
    buildDeleteEvento(existing),
  );

  if (!deleted) {
    throw new HttpError(404, 'Registro de inspección no encontrado.');
  }

  return res.status(200).json({
    message: 'Registro de inspección eliminado correctamente.',
    id: deleted.id,
  });
});
