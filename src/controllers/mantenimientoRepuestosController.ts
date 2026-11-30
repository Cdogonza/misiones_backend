import type { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { HttpError } from '../utils/httpError';
import {
  getRepuestosByMantenimiento,
  MantenimientoRepuestoInput,
  saveRepuestosAndAdjustStock,
  removeRepuestosAndRestoreStock
} from '../db/mantenimientoRepuestosRepo';

function toPositiveInt(value: unknown, field: string): number {
  const parsed = Number(value);
  if (isNaN(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, `${field} debe ser un entero positivo`);
  }
  return parsed;
}

export const getMantenimientoRepuestos = asyncHandler(async (req: Request, res: Response) => {
  const id = toPositiveInt(req.params.id, 'id');
  const rows = await getRepuestosByMantenimiento(id);
  return res.json(rows);
});

export const postMantenimientoRepuestos = asyncHandler(async (req: Request, res: Response) => {
  const id = toPositiveInt(req.params.id, 'id');
  const { repuestos, tecnico, total } = req.body as { 
    repuestos: MantenimientoRepuestoInput[], 
    tecnico: string, 
    total: number 
  };

  if (!Array.isArray(repuestos)) {
    throw new HttpError(400, 'repuestos debe ser un array');
  }

  // Sanitizar / asegurar atributo moneda en cada repuesto
  const sanitizedRepuestos = repuestos.map((item) => ({
    ...item,
    moneda: item.moneda && ['$U', 'U$S'].includes(item.moneda) ? item.moneda : '$U'
  }));

  // Ejecutar el guardado y ajuste de stock en una sola transacción
  await saveRepuestosAndAdjustStock(id, sanitizedRepuestos, tecnico, total);

  return res.status(201).json({ message: 'Presupuesto guardado con éxito' });
});

export const removeMantenimientoRepuestos = asyncHandler(async (req: Request, res: Response) => {
  const id = toPositiveInt(req.params.id, 'id');
  
  // Ejecutar la remoción y devolución de stock en una sola transacción
  await removeRepuestosAndRestoreStock(id);

  return res.status(204).send();
});
