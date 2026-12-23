require('dotenv').config({ quiet: true });

const faltantes = [
  'FIREBASE_PROJECT_ID',
  'FIREBASE_CLIENT_EMAIL',
  'FIREBASE_PRIVATE_KEY',
  'FIREBASE_DATABASE_URL',
].filter(nombre => !process.env[nombre]);

if (faltantes.length > 0) {
  console.error(`Faltan variables de entorno: ${faltantes.join(', ')}. Revisa .env.example.`);
  process.exit(1);
}

const { db, auth } = require('./config/firebase');
const { crearServidor } = require('./servidor');

const servidor = crearServidor({ db, auth });
const PORT = process.env.PORT || 3001;

servidor.listen(PORT, () => {
  console.log(`Servidor en http://localhost:${PORT}`);
  console.log(`YouTube: ${process.env.YOUTUBE_API_KEY ? 'configurado' : 'sin clave'}`);
  console.log(`Spotify: ${process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET ? 'configurado' : 'sin credenciales'}`);
});
