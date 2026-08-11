import type { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { HttpError } from '../utils/httpError';
import {
  createApoyo,
  deleteApoyo,
  getApoyoById,
  listApoyos,
  updateApoyo,
  ApoyoInput
} from '../db/apoyosRepo';

function toPositiveInt(value: unknown, field: string): number {
  const parsed = Number(value);
  if (isNaN(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, `${field} debe ser un entero positivo`);
  }
  return parsed;
}

function validateApoyoInput(data: any): ApoyoInput {
  if (!data.fecha_solicitud || typeof data.fecha_solicitud !== 'string') {
    throw new HttpError(400, 'La fecha de solicitud es obligatoria y debe ser una cadena');
  }
  if (!data.unidad_solicitante || typeof data.unidad_solicitante !== 'string') {
    throw new HttpError(400, 'La unidad solicitante es obligatoria y debe ser una cadena');
  }
  if (!data.motivo || typeof data.motivo !== 'string') {
    throw new HttpError(400, 'El motivo es obligatorio y debe ser una cadena');
  }

  return {
    fecha_solicitud: data.fecha_solicitud,
    unidad_solicitante: data.unidad_solicitante,
    motivo: data.motivo,
    fecha_coordinacion: data.fecha_coordinacion ? String(data.fecha_coordinacion) : null,
    realizado: data.realizado !== undefined ? Boolean(data.realizado) : false,
    detalles: data.detalles ? String(data.detalles) : null
  };
}

export const getApoyos = asyncHandler(async (req: Request, res: Response) => {
  const rows = await listApoyos();
  return res.json(rows);
});

export const getApoyo = asyncHandler(async (req: Request, res: Response) => {
  const id = toPositiveInt(req.params.id, 'id');
  const row = await getApoyoById(id);
  if (!row) throw new HttpError(404, 'Solicitud de apoyo no encontrada');
  return res.json(row);
});

export const postApoyo = asyncHandler(async (req: Request, res: Response) => {
  const input = validateApoyoInput(req.body);
  const id = await createApoyo(input);
  return res.status(201).json({ id_apoyo: id, ...input });
});

export const putApoyo = asyncHandler(async (req: Request, res: Response) => {
  const id = toPositiveInt(req.params.id, 'id');
  const input = validateApoyoInput(req.body);
  
  const updated = await updateApoyo(id, input);
  if (!updated) throw new HttpError(404, 'Solicitud de apoyo no encontrada');

  return res.json({ id_apoyo: id, ...input });
});

export const removeApoyo = asyncHandler(async (req: Request, res: Response) => {
  const id = toPositiveInt(req.params.id, 'id');
  const removed = await deleteApoyo(id);
  if (!removed) throw new HttpError(404, 'Solicitud de apoyo no encontrada');

  return res.status(204).send();
});
