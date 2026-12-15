import type { Request } from 'express';

import { HttpError } from './httpError';
import { OFICINAS_JEFATURA_INFORMES } from './constants';
import { findById, type UsuarioRow } from '../db/usersRepo';

const JEFATURA_SET = new Set(
  OFICINAS_JEFATURA_INFORMES.map((o) => o.trim().toLowerCase()),
);

const SALA_CANONICAL_MAP: Record<string, string> = {
  'sala v (telefonia)': 'sala v telef.',
  'sala v telef.': 'sala v telef.',
  'sala v (informatica)': 'sala v infca.',
  'sala v infca.': 'sala v infca.',
};

export function canonicalSala(value: string): string {
  const normalized = value.trim().toLowerCase();
  return SALA_CANONICAL_MAP[normalized] ?? normalized;
}

export function salaQueryVariants(oficina: string): string[] {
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

export function hasFullSalaAccess(user: UsuarioRow): boolean {
  if (user.rol === 'superAdmin') return true;
  const oficinaNorm = (user.oficina ?? '').trim().toLowerCase();
  return JEFATURA_SET.has(oficinaNorm);
}

export function canAccessSala(user: UsuarioRow, sala: string): boolean {
  if (hasFullSalaAccess(user)) return true;
  if (!user.oficina || user.oficina.trim().length === 0) return false;
  return canonicalSala(user.oficina) === canonicalSala(sala);
}

export function assertSalaAccess(
  user: UsuarioRow,
  sala: string,
  forbiddenMessage: string,
): void {
  if (!canAccessSala(user, sala)) {
    throw new HttpError(403, forbiddenMessage);
  }
}

export async function resolveCurrentUser(req: Request): Promise<UsuarioRow> {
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
