import type { Request, Response } from 'express';

import { asyncHandler } from '../utils/asyncHandler';
import { HttpError } from '../utils/httpError';
import { OFICINAS_JEFATURA_INFORMES } from '../utils/constants';
import { findById, type UsuarioRow } from '../db/usersRepo';
import { getUnidadById } from '../db/unidadesRepo';
import {
  createInformeTecnicoWithHistorial,
  deleteInformeTecnicoWithHistorial,
  getInformeTecnicoById,
  listInformesTecnicos,
  updateInformeTecnicoWithHistorial,
  type InformeTecnicoInput,
  type InformeTecnicoRow,
} from '../db/informesTecnicosRepo';

const JEFATURA_SET = new Set(
  OFICINAS_JEFATURA_INFORMES.map((o) => o.trim().toLowerCase()),
);

const SALA_CANONICAL_MAP: Record<string, string> = {
  'sala v (telefonia)': 'sala v telef.',
  'sala v telef.': 'sala v telef.',
  'sala v (informatica)': 'sala v infca.',
  'sala v infca.': 'sala v infca.',
};

function canonicalSala(value: string): string {
  const normalized = value.trim().toLowerCase();
  return SALA_CANONICAL_MAP[normalized] ?? normalized;
}

function salaQueryVariants(oficina: string): string[] {
  const normalized = oficina.trim().toLowerCase();
  const canonical = canonicalSala(normalized);
  const variants = new Set<string>([normalized, canonical]);
  for (const [alias, target] of Object.entries(SALA_CANONICAL_MAP)) {
    if (target === canonical) {
      variants.add(alias);
    }
  }
  return Array.from(variants);
}

function hasFullInformeAccess(user: UsuarioRow): boolean {
  if (user.rol === 'superAdmin') return true;
  const oficinaNorm = (user.oficina ?? '').trim().toLowerCase();
  return JEFATURA_SET.has(oficinaNorm);
}

function canAccessSala(user: UsuarioRow, sala: string): boolean {
  if (hasFullInformeAccess(user)) return true;
  if (!user.oficina || user.oficina.trim().length === 0) return false;
  return canonicalSala(user.oficina) === canonicalSala(sala);
}

function assertSalaAccess(user: UsuarioRow, sala: string, message?: string): void {
  if (!canAccessSala(user, sala)) {
    throw new HttpError(
      403,
      message ?? 'No tiene permisos para acceder o modificar informes técnicos de esta sala.',
    );
  }
}

async function resolveCurrentUser(req: Request): Promise<UsuarioRow> {
  const userId = req.user?.idusuario;
  if (!userId) {
    throw new HttpError(401, 'Token requerido');
  }
  const dbUser = await findById(userId);
  if (!dbUser) {
    throw new HttpError(401, 'Usuario no encontrado');
  }
  req.user = {
    idusuario: dbUser.idusuario,
    usuario: dbUser.usuario,
    oficina: dbUser.oficina,
    rol: dbUser.rol,
  };
  return dbUser;
}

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

function parseOptionalIdUnidad(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  const str = String(value).trim();
  if (str.length === 0 || str === '0') return null;
  return parseStrictPositiveInt(
    value,
    'El campo id_unidad debe ser un entero positivo válido.',
  );
}

function parseOptionalUnidadTexto(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new HttpError(400, 'El campo unidad_texto debe ser un texto válido.');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 255) {
    throw new HttpError(400, 'El campo unidad_texto no puede superar los 255 caracteres.');
  }
  return trimmed;
}

function parseInformeBody(body: Record<string, unknown>): InformeTecnicoInput {
  const id_unidad = parseOptionalIdUnidad(body.id_unidad);
  const unidad_texto = id_unidad !== null ? null : parseOptionalUnidadTexto(body.unidad_texto);

  if (id_unidad === null && unidad_texto === null) {
    throw new HttpError(
      400,
      'Debe seleccionar una unidad o ingresar el nombre de la unidad/lugar manualmente.',
    );
  }

  return {
    sala: requiredString(body.sala, 'sala', 60),
    fecha: parseFecha(body.fecha),
    id_unidad,
    unidad_texto,
    objetivo: requiredString(body.objetivo, 'objetivo', 500),
    desarrollo: requiredString(body.desarrollo, 'desarrollo'),
    tecnico_responsable: requiredString(body.tecnico_responsable, 'tecnico_responsable', 150),
    conclusiones: requiredString(body.conclusiones, 'conclusiones'),
  };
}

function buildHistorialEvento(
  action: 'CREATE' | 'EDIT' | 'DELETE',
  id: number,
  data: Pick<
    InformeTecnicoInput,
    'sala' | 'id_unidad' | 'unidad_texto' | 'fecha' | 'tecnico_responsable' | 'objetivo'
  >,
): string {
  const unidadLabel = data.id_unidad !== null ? String(data.id_unidad) : (data.unidad_texto ?? 'S/D');
  return `${action} informes_tecnicos #${id} | sala=${data.sala} | unidad=${unidadLabel} | fecha=${data.fecha} | tec=${data.tecnico_responsable} | obj=${data.objetivo}`;
}

export const getInformesTecnicos = asyncHandler(async (req: Request, res: Response) => {
  const user = await resolveCurrentUser(req);
  const rawSala = req.query.sala;

  if (rawSala !== undefined && typeof rawSala !== 'string') {
    throw new HttpError(400, 'El parámetro sala debe ser un texto válido.');
  }

  const salaParam = typeof rawSala === 'string' ? rawSala.trim() : '';

  if (salaParam.length > 0) {
    assertSalaAccess(user, salaParam);
    const rows = await listInformesTecnicos([salaParam]);
    return res.json(rows);
  }

  if (hasFullInformeAccess(user)) {
    const rows = await listInformesTecnicos();
    return res.json(rows);
  }

  if (!user.oficina || user.oficina.trim().length === 0) {
    throw new HttpError(403, 'No tiene permisos para consultar informes técnicos.');
  }

  const rows = await listInformesTecnicos(salaQueryVariants(user.oficina));
  return res.json(rows);
});

export const getInformeTecnico = asyncHandler(async (req: Request, res: Response) => {
  const user = await resolveCurrentUser(req);
  const id = parseStrictPositiveInt(
    req.params.id,
    'El parámetro id debe ser un entero positivo válido.',
  );

  const row = await getInformeTecnicoById(id);
  if (!row) {
    throw new HttpError(404, 'Informe técnico no encontrado.');
  }

  assertSalaAccess(user, row.sala);
  return res.json(row);
});

export const postInformeTecnico = asyncHandler(async (req: Request, res: Response) => {
  const user = await resolveCurrentUser(req);
  const input = parseInformeBody((req.body ?? {}) as Record<string, unknown>);

  assertSalaAccess(user, input.sala);

  if (input.id_unidad !== null) {
    const unidad = await getUnidadById(input.id_unidad);
    if (!unidad) {
      throw new HttpError(400, 'La unidad indicada (id_unidad) no existe.');
    }
  }

  const actor = { usuario: user.usuario, email: user.correo };
  const created = await createInformeTecnicoWithHistorial(input, actor, (createdId) =>
    buildHistorialEvento('CREATE', createdId, input),
  );

  return res.status(201).json(created);
});

export const putInformeTecnico = asyncHandler(async (req: Request, res: Response) => {
  const user = await resolveCurrentUser(req);
  const id = parseStrictPositiveInt(
    req.params.id,
    'El parámetro id debe ser un entero positivo válido.',
  );
  const input = parseInformeBody((req.body ?? {}) as Record<string, unknown>);

  // Verificar que tenga permiso sobre la sala destino antes de consultar/modificar
  assertSalaAccess(user, input.sala);

  if (input.id_unidad !== null) {
    const unidad = await getUnidadById(input.id_unidad);
    if (!unidad) {
      throw new HttpError(400, 'La unidad indicada (id_unidad) no existe.');
    }
  }

  const actor = { usuario: user.usuario, email: user.correo };
  const updated = await updateInformeTecnicoWithHistorial(
    id,
    input,
    actor,
    (previous: InformeTecnicoRow) => assertSalaAccess(user, previous.sala),
    () => buildHistorialEvento('EDIT', id, input),
  );

  if (!updated) {
    throw new HttpError(404, 'Informe técnico no encontrado.');
  }

  return res.status(200).json(updated);
});

export const deleteInformeTecnico = asyncHandler(async (req: Request, res: Response) => {
  const user = await resolveCurrentUser(req);
  const id = parseStrictPositiveInt(
    req.params.id,
    'El parámetro id debe ser un entero positivo válido.',
  );

  const actor = { usuario: user.usuario, email: user.correo };
  const deleted = await deleteInformeTecnicoWithHistorial(
    id,
    actor,
    (existing: InformeTecnicoRow) => assertSalaAccess(user, existing.sala),
    (existing: InformeTecnicoRow) => buildHistorialEvento('DELETE', existing.id_informe, existing),
  );

  if (!deleted) {
    throw new HttpError(404, 'Informe técnico no encontrado.');
  }

  return res.status(200).json({
    message: 'Informe técnico eliminado correctamente.',
    id_informe: deleted.id_informe,
  });
});
