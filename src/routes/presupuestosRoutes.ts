import { Router } from 'express';

import {
  deletePresupuesto,
  getPresupuesto,
  getPresupuestos,
  postPresupuesto,
  putPresupuesto,
} from '../controllers/presupuestosController';
import { requireAuth } from '../middlewares/authMiddleware';

export const presupuestosRouter = Router();

presupuestosRouter.use(requireAuth);

presupuestosRouter.get('/', getPresupuestos);
presupuestosRouter.get('/:id', getPresupuesto);
presupuestosRouter.post('/', postPresupuesto);
presupuestosRouter.put('/:id', putPresupuesto);
presupuestosRouter.delete('/:id', deletePresupuesto);
