const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const { crearCola } = require('./services/cola');
const { manejarErrores } = require('./errores');
const { conectarSockets } = require('./sockets');
const rutasBuscar = require('./routes/buscar');
const rutasCola = require('./routes/cola');

function crearServidor({ db, auth }) {
  const origin = process.env.FRONTEND_URL || 'http://localhost:5173';
  const cola = crearCola(db);
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', Number(process.env.TRUST_PROXY) || false);
  app.use(cors({ origin }));
  app.use(express.json());

  app.get('/health', (req, res) => res.json({ estado: 'ok' }));
  app.use('/api/buscar', rutasBuscar());
  app.use('/api/salas', rutasCola({ cola, auth }));
  app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
  app.use(manejarErrores);

  const servidor = http.createServer(app);
  conectarSockets(new Server(servidor, { cors: { origin } }), cola);
  return servidor;
}

module.exports = { crearServidor };
