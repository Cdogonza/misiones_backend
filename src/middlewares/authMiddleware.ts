import type { NextFunction, Request, Response } from 'express';

import { HttpError } from '../utils/httpError';
import { verifyToken } from '../services/jwtService';
import { findById } from '../db/usersRepo';
import { OFICINAS_AUTORIZADAS_INSPECCIONES } from '../utils/constants';

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.header('Authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return next(new HttpError(401, 'Token requerido'));
  }

  try {
    const payload = verifyToken(token);
    req.user = { 
      idusuario: payload.sub, 
      usuario: payload.usuario, 
      oficina: payload.oficina, 
      rol: payload.rol 
    };
    return next();
  } catch {
    return next(new HttpError(401, 'Token inválido'));
  }
}

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.rol !== 'superAdmin') {
    return next(new HttpError(403, 'Acceso denegado: Se requiere rol de Super Administrador'));
  }
  next();
}

export function requireOficinas(
  oficinasPermitidas: readonly string[],
  forbiddenMessage: string,
) {
  const allowedSet = new Set(oficinasPermitidas.map((o) => o.trim().toLowerCase()));

  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.idusuario;
      if (!userId) {
        return next(new HttpError(401, 'Token requerido'));
      }

      const dbUser = await findById(userId);
      if (!dbUser) {
        return next(new HttpError(401, 'Usuario no encontrado'));
      }

      // Actualizar req.user con el estado actual de la BD
      req.user = {
        idusuario: dbUser.idusuario,
        usuario: dbUser.usuario,
        oficina: dbUser.oficina,
        rol: dbUser.rol,
      };

      const normalizedOficina = (dbUser.oficina ?? '').trim().toLowerCase();
      if (!allowedSet.has(normalizedOficina)) {
        return next(new HttpError(403, forbiddenMessage));
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export const requireInspeccionesWrite = requireOficinas(
  OFICINAS_AUTORIZADAS_INSPECCIONES,
  'No tiene permisos para modificar registros de inspecciones.',
);

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ message: 'Token requerido' });
  }

  try {
    const token = authHeader.split(' ')[1]; // "Bearer TOKEN"
    const payload = verifyToken(token);

    req.user = { 
        idusuario: payload.sub, 
        usuario: payload.usuario,
        oficina: payload.oficina,
        rol: payload.rol
    };
    next();
  } catch (error) {
    console.error(error);
    res.status(401).json({ message: 'Token inválido' });
  }
}