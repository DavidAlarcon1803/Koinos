const { esIdValido } = require('./validacion');

const PREFIJO = 'sala:';

function conectarSockets(io, cola) {
  const salas = new Map();
  const { adapter } = io.of('/');

  // Socket.IO crea la sala con el primer socket y la borra con el último,
  // así que solo se escuchan en Firebase las salas que alguien está viendo.
  adapter.on('create-room', nombre => {
    if (!nombre.startsWith(PREFIJO)) return;
    const salaId = nombre.slice(PREFIJO.length);
    const sala = { ultimoEstado: null };
    sala.dejarDeObservar = cola.observar(salaId, canciones => {
      sala.ultimoEstado = { salaId, cola: canciones };
      io.to(nombre).emit('cola:actualizada', sala.ultimoEstado);
    });
    salas.set(nombre, sala);
  });

  adapter.on('delete-room', nombre => {
    salas.get(nombre)?.dejarDeObservar();
    salas.delete(nombre);
  });

  io.on('connection', socket => {
    socket.on('unirse:sala', salaId => {
      if (!esIdValido(salaId)) return;
      const nombre = PREFIJO + salaId;

      for (const otra of socket.rooms) {
        if (otra !== socket.id && otra !== nombre) socket.leave(otra);
      }
      socket.join(nombre);

      const { ultimoEstado } = salas.get(nombre);
      if (ultimoEstado) socket.emit('cola:actualizada', ultimoEstado);
    });
  });
}

module.exports = { conectarSockets };
