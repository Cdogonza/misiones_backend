import { Router } from 'express';
import {
  getApoyoEquipo,
  getApoyosEquipos,
  postApoyoEquipo,
  putApoyoEquipo,
  removeApoyoEquipo,
} from '../controllers/apoyosEquiposController';
import { requireAuth } from '../middlewares/authMiddleware';

export const apoyosEquiposRouter = Router();

apoyosEquiposRouter.use(requireAuth);

apoyosEquiposRouter.get('/', getApoyosEquipos);
apoyosEquiposRouter.get('/:id', getApoyoEquipo);
apoyosEquiposRouter.post('/', postApoyoEquipo);
apoyosEquiposRouter.put('/:id', putApoyoEquipo);
apoyosEquiposRouter.delete('/:id', removeApoyoEquipo);
