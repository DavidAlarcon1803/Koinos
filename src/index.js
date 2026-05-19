require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { db } = require('./config/firebase');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.FRONTEND_URL || 'http://localhost:5173' }
});

app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json());

io.on('connection', socket => {
  socket.on('unirse:sala', salaId => socket.join(`sala:${salaId}`));
});

db.ref('salas').on('child_added', snap => {
  const salaId = snap.key;
  db.ref(`salas/${salaId}/cola`).on('value', colaSnap => {
    const cola = [];
    colaSnap.forEach(c => cola.push({ id: c.key, ...c.val() }));
    io.to(`sala:${salaId}`).emit('cola:actualizada', { salaId, cola });
  });
});

app.use('/api/buscar', require('./routes/buscar'));
app.use('/api/salas/:salaId/cola', require('./routes/cola'));

app.get('/health', (req, res) => res.json({ estado: 'ok' }));

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`\n Servidor corriendo en http://localhost:${PORT}`);
  console.log(` YouTube: ${process.env.YOUTUBE_API_KEY ? 'OK' : 'sin clave'}`);
  console.log(` Spotify: ${process.env.SPOTIFY_CLIENT_ID ? 'OK' : 'sin clave'}\n`);
});