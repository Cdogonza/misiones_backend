import { env } from './config/env';
import { app } from './app';
import { pool } from './db/pool';

const PORT = env.port || 3000;

// Update database schema for new 'reposicion' status
pool.execute("ALTER TABLE pedidos MODIFY COLUMN estado ENUM('pendiente','aprobado','rechazado','entregado','devuelto','borrador','reposicion') NOT NULL DEFAULT 'pendiente'")
  .then(() => {
    console.log('Database schema check: "reposicion" state is registered in ENUM column.');
  })
  .catch(err => {
    console.error('Failed to update database schema for "reposicion" state:', err);
  });

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
});


