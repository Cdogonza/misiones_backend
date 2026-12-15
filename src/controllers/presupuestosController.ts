import type { Request, Response } from 'express';

import { asyncHandler } from '../utils/asyncHandler';
import { HttpError } from '../utils/httpError';
import {
  assertSalaAccess,
  hasFullSalaAccess,
  resolveCurrentUser,
  salaQueryVariants,
} from '../utils/salaAuth';
import { getUnidadById } from '../db/unidadesRepo';
import { getInformeTecnicoById } from '../db/informesTecnicosRepo';
import {
  createPresupuestoWithHistorial,
  deletePresupuestoWithHistorial,
  getPresupuestoById,
  listPresupuestos,
  updatePresupuestoWithHistorial,
  type MonedaPresupuesto,
  type PresupuestoInput,
  type PresupuestoItemInput,
  type PresupuestoRow,
} from '../db/presupuestosRepo';

const FORBIDDEN_MSG = 'No tiene permisos para acceder o modificar presupuestos de esta sala.';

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

function parseOptionalPositiveInt(value: unknown, errorMessage: string): number | null {
  if (value === undefined || value === null) return null;
  const str = String(value).trim();
  if (str.length === 0 || str === '0') return null;
  return parseStrictPositiveInt(value, errorMessage);
}

function requiredString(value: unknown, field: string, maxLength?: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new HttpError(400, `El campo ${field} es obligatorio y debe ser un texto no vacío.`);
  }
  const trimmed = value.trim();
  if (maxLength !== undefined && trimmed.length > maxLength) {
    throw new HttpError(400, `El campo ${field} no puede superar los ${maxLength} caracteres.`);
  }
  return trimmed;
}

function optionalString(value: unknown, field: string, maxLength?: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new HttpError(400, `El campo ${field} debe ser un texto válido.`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (maxLength !== undefined && trimmed.length > maxLength) {
    throw new HttpError(400, `El campo ${field} no puede superar los ${maxLength} caracteres.`);
  }
  return trimmed;
}

function parseFecha(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new HttpError(400, 'El campo fecha es obligatorio (formato YYYY-MM-DD).');
  }
  const raw = value.trim().split('T')[0];
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) {
    throw new HttpError(400, 'El campo fecha debe tener el formato válido YYYY-MM-DD.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new HttpError(400, 'El campo fecha no corresponde a una fecha válida.');
  }
  return raw;
}

function parseMoneda(value: unknown): MonedaPresupuesto {
  if (value === undefined || value === null || value === '') {
    return '$U';
  }
  if (value === '$U' || value === 'U$S') {
    return value;
  }
  throw new HttpError(400, "La moneda debe ser '$U' o 'U$S'.");
}

function parseItems(rawItems: unknown): { items: PresupuestoItemInput[]; total: number } {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new HttpError(400, 'Debe incluir al menos un ítem en el presupuesto.');
  }

  const items: PresupuestoItemInput[] = rawItems.map((raw, idx) => {
    if (!raw || typeof raw !== 'object') {
      throw new HttpError(400, `El ítem #${idx + 1} es inválido.`);
    }
    const obj = raw as Record<string, unknown>;
    const descripcion = requiredString(obj.descripcion, `items[${idx}].descripcion`, 500);

    const cantidad = Number(obj.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      throw new HttpError(400, `La cantidad del ítem #${idx + 1} debe ser mayor a 0.`);
    }

    const costo_unitario = Number(obj.costo_unitario);
    if (!Number.isFinite(costo_unitario) || costo_unitario < 0) {
      throw new HttpError(
        400,
        `El costo_unitario del ítem #${idx + 1} debe ser mayor o igual a 0.`,
      );
    }

    const cantidadNorm = Number(cantidad.toFixed(2));
    const costoNorm = Number(costo_unitario.toFixed(2));
    const subtotal = Number((cantidadNorm * costoNorm).toFixed(2));

    return {
      descripcion,
      cantidad: cantidadNorm,
      costo_unitario: costoNorm,
      subtotal,
    };
  });

  const total = Number(items.reduce((acc, it) => acc + it.subtotal, 0).toFixed(2));
  return { items, total };
}

function parsePresupuestoBody(body: Record<string, unknown>): PresupuestoInput {
  const id_informe = parseOptionalPositiveInt(
    body.id_informe,
    'El campo id_informe debe ser un entero positivo válido.',
  );
  const id_unidad = parseOptionalPositiveInt(
    body.id_unidad,
    'El campo id_unidad debe ser un entero positivo válido.',
  );
  const unidad_texto =
    id_unidad !== null ? null : optionalString(body.unidad_texto, 'unidad_texto', 255);

  if (id_unidad === null && unidad_texto === null) {
    throw new HttpError(
      400,
      'Debe seleccionar una unidad o ingresar el nombre de la unidad/lugar manualmente.',
    );
  }

  const { items, total } = parseItems(body.items);

  return {
    id_informe,
    sala: requiredString(body.sala, 'sala', 60),
    fecha: parseFecha(body.fecha),
    id_unidad,
    unidad_texto,
    tecnico_responsable: requiredString(body.tecnico_responsable, 'tecnico_responsable', 150),
    descripcion: optionalString(body.descripcion, 'descripcion'),
    moneda: parseMoneda(body.moneda),
    total,
    observaciones: optionalString(body.observaciones, 'observaciones'),
    items,
  };
}

function buildHistorialEvento(
  action: 'CREATE' | 'EDIT' | 'DELETE',
  id: number,
  data: {
    sala: string;
    id_unidad: number | null;
    unidad_texto: string | null;
    id_informe: number | null;
    moneda: MonedaPresupuesto;
    total: number;
    tecnico_responsable: string;
    descripcion: string | null;
  },
  itemsCount: number,
): string {
  const unidadLabel = data.id_unidad !== null ? String(data.id_unidad) : (data.unidad_texto ?? 'S/D');
  const informeLabel = data.id_informe !== null ? `#${data.id_informe}` : 'indep';
  const descClean = data.descripcion ? data.descripcion.replace(/\s+/g, ' ').trim() : '';
  const descExcerpt = descClean
    ? ` | desc=${descClean.length > 60 ? `${descClean.slice(0, 57)}...` : descClean}`
    : '';
  return `${action} presupuestos #${id} | sala=${data.sala} | unidad=${unidadLabel} | inf=${informeLabel} | ${data.moneda} ${data.total.toFixed(2)} | items=${itemsCount} | tec=${data.tecnico_responsable}${descExcerpt}`;
}

export const getPresupuestos = asyncHandler(async (req: Request, res: Response) => {
  const user = await resolveCurrentUser(req);

  const rawSala = req.query.sala;
  if (rawSala !== undefined && typeof rawSala !== 'string') {
    throw new HttpError(400, 'El parámetro sala debe ser un texto válido.');
  }
  const salaParam = typeof rawSala === 'string' ? rawSala.trim() : '';

  const rawIdInforme = req.query.id_informe;
  const hasIdInforme =
    rawIdInforme !== undefined &&
    (Array.isArray(rawIdInforme) || String(rawIdInforme).trim().length > 0);
  const idInforme = hasIdInforme
    ? parseStrictPositiveInt(
        rawIdInforme,
        'El parámetro id_informe debe ser un entero positivo válido.',
      )
    : undefined;

  if (salaParam.length > 0) {
    assertSalaAccess(user, salaParam, FORBIDDEN_MSG);
    const rows = await listPresupuestos({
      salas: [salaParam],
      id_informe: idInforme,
    });
    return res.json(rows);
  }

  if (hasFullSalaAccess(user)) {
    const rows = await listPresupuestos({ id_informe: idInforme });
    return res.json(rows);
  }

  if (!user.oficina || user.oficina.trim().length === 0) {
    throw new HttpError(403, FORBIDDEN_MSG);
  }

  if (idInforme !== undefined) {
    const informe = await getInformeTecnicoById(idInforme);
    if (informe) {
      assertSalaAccess(user, informe.sala, FORBIDDEN_MSG);
    }
  }

  const rows = await listPresupuestos({
    salas: salaQueryVariants(user.oficina),
    id_informe: idInforme,
  });
  return res.json(rows);
});

export const getPresupuesto = asyncHandler(async (req: Request, res: Response) => {
  const user = await resolveCurrentUser(req);
  const id = parseStrictPositiveInt(
    req.params.id,
    'El parámetro id debe ser un entero positivo válido.',
  );

  const row = await getPresupuestoById(id);
  if (!row) {
    throw new HttpError(404, 'Presupuesto no encontrado.');
  }

  assertSalaAccess(user, row.sala, FORBIDDEN_MSG);
  return res.json(row);
});

export const postPresupuesto = asyncHandler(async (req: Request, res: Response) => {
  const user = await resolveCurrentUser(req);
  const input = parsePresupuestoBody((req.body ?? {}) as Record<string, unknown>);

  assertSalaAccess(user, input.sala, FORBIDDEN_MSG);

  if (input.id_unidad !== null) {
    const unidad = await getUnidadById(input.id_unidad);
    if (!unidad) {
      throw new HttpError(400, 'La unidad indicada (id_unidad) no existe.');
    }
  }

  if (input.id_informe !== null) {
    const informe = await getInformeTecnicoById(input.id_informe);
    if (!informe) {
      throw new HttpError(400, 'El informe técnico indicado (id_informe) no existe.');
    }
    assertSalaAccess(user, informe.sala, FORBIDDEN_MSG);
  }

  const actor = { usuario: user.usuario, email: user.correo };
  const created = await createPresupuestoWithHistorial(input, actor, (createdId) =>
    buildHistorialEvento('CREATE', createdId, input, input.items.length),
  );

  return res.status(201).json(created);
});

export const putPresupuesto = asyncHandler(async (req: Request, res: Response) => {
  const user = await resolveCurrentUser(req);
  const id = parseStrictPositiveInt(
    req.params.id,
    'El parámetro id debe ser un entero positivo válido.',
  );
  const input = parsePresupuestoBody((req.body ?? {}) as Record<string, unknown>);

  assertSalaAccess(user, input.sala, FORBIDDEN_MSG);

  if (input.id_unidad !== null) {
    const unidad = await getUnidadById(input.id_unidad);
    if (!unidad) {
      throw new HttpError(400, 'La unidad indicada (id_unidad) no existe.');
    }
  }

  if (input.id_informe !== null) {
    const informe = await getInformeTecnicoById(input.id_informe);
    if (!informe) {
      throw new HttpError(400, 'El informe técnico indicado (id_informe) no existe.');
    }
    assertSalaAccess(user, informe.sala, FORBIDDEN_MSG);
  }

  const actor = { usuario: user.usuario, email: user.correo };
  const updated = await updatePresupuestoWithHistorial(
    id,
    input,
    actor,
    (previous: PresupuestoRow) => assertSalaAccess(user, previous.sala, FORBIDDEN_MSG),
    () => buildHistorialEvento('EDIT', id, input, input.items.length),
  );

  if (!updated) {
    throw new HttpError(404, 'Presupuesto no encontrado.');
  }

  return res.status(200).json(updated);
});

export const deletePresupuesto = asyncHandler(async (req: Request, res: Response) => {
  const user = await resolveCurrentUser(req);
  const id = parseStrictPositiveInt(
    req.params.id,
    'El parámetro id debe ser un entero positivo válido.',
  );

  const actor = { usuario: user.usuario, email: user.correo };
  const deleted = await deletePresupuestoWithHistorial(
    id,
    actor,
    (existing: PresupuestoRow) => assertSalaAccess(user, existing.sala, FORBIDDEN_MSG),
    (existing: PresupuestoRow) =>
      buildHistorialEvento('DELETE', existing.id_presupuesto, existing, existing.items.length),
  );

  if (!deleted) {
    throw new HttpError(404, 'Presupuesto no encontrado.');
  }

  return res.status(200).json({
    message: 'Presupuesto eliminado correctamente.',
    id_presupuesto: deleted.id_presupuesto,
  });
});
