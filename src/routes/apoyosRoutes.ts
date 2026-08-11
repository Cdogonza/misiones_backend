import { Router } from 'express';
import {
  getApoyo,
  getApoyos,
  postApoyo,
  putApoyo,
  removeApoyo,
} from '../controllers/apoyosController';
import { requireAuth } from '../middlewares/authMiddleware';

export const apoyosRouter = Router();

apoyosRouter.use(requireAuth);

apoyosRouter.get('/', getApoyos);
apoyosRouter.get('/:id', getApoyo);
apoyosRouter.post('/', postApoyo);
apoyosRouter.put('/:id', putApoyo);
apoyosRouter.delete('/:id', removeApoyo);
