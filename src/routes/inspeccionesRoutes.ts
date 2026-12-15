import { Router } from 'express';

import {
  deleteInspeccion,
  getInspeccion,
  getInspecciones,
  postInspeccion,
  putInspeccion,
} from '../controllers/inspeccionesController';
import { requireAuth, requireInspeccionesWrite } from '../middlewares/authMiddleware';

export const inspeccionesRouter = Router();

inspeccionesRouter.use(requireAuth);

// Lectura: cualquier usuario autenticado
inspeccionesRouter.get('/', getInspecciones);
inspeccionesRouter.get('/:id', getInspeccion);

// Escritura: solo oficinas autorizadas
inspeccionesRouter.post('/', requireInspeccionesWrite, postInspeccion);
inspeccionesRouter.put('/:id', requireInspeccionesWrite, putInspeccion);
inspeccionesRouter.delete('/:id', requireInspeccionesWrite, deleteInspeccion);
