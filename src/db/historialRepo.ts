import type { PoolConnection, ResultSetHeader } from 'mysql2/promise';

import { pool } from './pool';

function truncate(value: string | null | undefined, maxLen: number): string | null {
  if (value === undefined || value === null) return null;
  if (value.length <= maxLen) return value;
  return `${value.slice(0, maxLen - 3)}...`;
}

export async function writeHistorial(
  params: {
    usuario?: string | null;
    email?: string | null;
    evento: string;
  },
  connection?: PoolConnection,
): Promise<number> {
  const executor = connection ?? pool;
  const [result] = await executor.execute<ResultSetHeader>(
    `INSERT INTO historial (historial_date, historial_user, historial_email, historial_evento)
     VALUES (NOW(), ?, ?, ?)`,
    [
      truncate(params.usuario, 45),
      truncate(params.email, 45),
      truncate(params.evento, 255) ?? '',
    ],
  );

  return result.insertId;
}

