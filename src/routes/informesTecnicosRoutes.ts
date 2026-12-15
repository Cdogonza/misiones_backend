import { Router } from 'express';

import {
  deleteInformeTecnico,
  getInformeTecnico,
  getInformesTecnicos,
  postInformeTecnico,
  putInformeTecnico,
} from '../controllers/informesTecnicosController';
import { requireAuth } from '../middlewares/authMiddleware';

export const informesTecnicosRouter = Router();

informesTecnicosRouter.use(requireAuth);

informesTecnicosRouter.get('/', getInformesTecnicos);
informesTecnicosRouter.get('/:id', getInformeTecnico);
informesTecnicosRouter.post('/', postInformeTecnico);
informesTecnicosRouter.put('/:id', putInformeTecnico);
informesTecnicosRouter.delete('/:id', deleteInformeTecnico);
