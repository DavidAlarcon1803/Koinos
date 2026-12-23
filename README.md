# Koinos

Backend de una cola musical compartida para bares y restaurantes. Los clientes buscan canciones en YouTube o Spotify y las añaden a la cola de la sala; el dueño del local la hace avanzar o quita canciones, y todos ven los cambios al momento.

Es la primera pieza de una idea más amplia: una aplicación para celular, computador y televisor con la que un local muestre en sus pantallas, sobre el video o junto a él, información, promociones, rifas y apuestas, y sus clientes participen a cambio de descuentos.

## Estado

El proyecto está en desarrollo. Este repositorio contiene solo el backend de la cola musical.

| Funciona | Planeado |
|---|---|
| Búsqueda en YouTube y Spotify | Crear y administrar salas desde la API |
| Agregar, listar, avanzar y eliminar canciones | Votar canciones (`votos` ya se guarda, siempre en 0) |
| Cola en tiempo real con Socket.IO | Aplicaciones para clientes, dueño y televisor |
| Avanzar y eliminar reservado al dueño de la sala | Promociones, rifas y descuentos |
| | Partidos, resultados, cuotas y apuestas |

## Arquitectura

```mermaid
flowchart LR
    C[Clientes] -->|HTTP| E[Express]
    C <-->|cola:actualizada| S[Socket.IO]
    E --> Q[Servicio de cola]
    E --> K[Catálogo con caché]
    Q --> K
    K --> Y[YouTube]
    K --> P[Spotify]
    Q <--> F[(Firebase RTDB)]
    S --> Q
```

```
src/
  index.js        lee la configuración y arranca
  servidor.js     monta Express y Socket.IO
  sockets.js      suscripción de los clientes a cada sala
  routes/         búsqueda y cola
  middleware/     propietario de la sala y límite de peticiones
  services/       cola, catálogo y proveedores de música
test/             pruebas y dobles de Firebase, YouTube y Spotify
```

Los datos de cada sala en Realtime Database:

```
salas/{salaId}/info    activa, propietario, configuracion/maxCancionesEnCola
salas/{salaId}/cola    una entrada por canción, con clave generada por push()
```

## Puesta en marcha

Necesitas Node.js 22 o posterior y un proyecto de Firebase con Realtime Database y Authentication. Las claves de [YouTube Data API](https://developers.google.com/youtube/v3/getting-started) y [Spotify](https://developer.spotify.com/documentation/web-api) son opcionales por separado, pero sin ninguna no se puede buscar ni agregar.

```bash
git clone https://github.com/DavidAlarcon1803/Koinos.git
cd Koinos
npm ci
cp .env.example .env
```

1. Completa `.env` con la cuenta de servicio de Firebase (Configuración del proyecto > Cuentas de servicio) y las claves de música.
2. Publica las reglas de `database.rules.json` en Realtime Database. Bloquean el acceso directo de los clientes: todo pasa por este backend.
3. Crea una sala desde la consola de Firebase, en `salas/mi-sala/info`. `propietario` es el UID del dueño en Firebase Authentication:

   ```json
   {
     "activa": true,
     "propietario": "UID_DEL_DUEÑO",
     "configuracion": { "maxCancionesEnCola": 20 }
   }
   ```

4. Arranca el servidor con `npm start`, o con `npm run dev` para que se reinicie al guardar cambios.

```bash
curl "http://localhost:3001/api/buscar?q=salsa"
```

### Variables de entorno

| Variable | Obligatoria | Uso |
|---|---|---|
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Sí | Cuenta de servicio |
| `FIREBASE_DATABASE_URL` | Sí | URL de Realtime Database |
| `YOUTUBE_API_KEY` | No | Búsqueda en YouTube |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | No | Búsqueda en Spotify |
| `FRONTEND_URL` | No | Origen permitido por CORS. Por defecto, `http://localhost:5173` |
| `TRUST_PROXY` | No | Número de proxies delante del servidor. Por defecto, 0 |
| `PORT` | No | Por defecto, 3001 |

## API

| Método y ruta | Acceso | Descripción |
|---|---|---|
| `GET /health` | Público | Indica que el proceso responde |
| `GET /api/buscar?q=&fuente=` | Público | `fuente`: `youtube`, `spotify` o `ambas` (por defecto) |
| `GET /api/salas/:salaId/cola` | Público | Canciones en orden de reproducción |
| `POST /api/salas/:salaId/cola` | Público | Agrega una canción: `{ "fuente": "youtube", "id": "dQw4w9WgXcQ" }` |
| `POST /api/salas/:salaId/cola/siguiente` | Dueño | Quita la canción actual e inicia la siguiente: `{ "actualId": "..." }` |
| `DELETE /api/salas/:salaId/cola/:cancionId` | Dueño | Elimina una canción |

- Las rutas del dueño requieren `Authorization: Bearer <token>`, con el ID token de Firebase Authentication del usuario indicado en `propietario`.
- Al agregar, `id` es el que devuelve la búsqueda. Dentro de la cola pasa a llamarse `idExterno`, y `id` identifica esa entrada: es el que se usa para eliminar y en `actualId`.
- `actualId` es la canción que el cliente ve en reproducción, o `null` si no suena ninguna. Si ya cambió, la respuesta es 409 y la cola no se mueve. Si no quedan canciones, devuelve `cancion: null`.
- Si falla una de las dos fuentes, la búsqueda devuelve los resultados de la otra y lo indica en `errores`. Si fallan todas las consultadas, responde 502.
- Los errores tienen la forma `{ "error": "mensaje" }`.

Una canción de la cola (los campos sin valor no aparecen):

```json
{
  "id": "-P9YEZbOb9OISa5vf9mb",
  "idExterno": "dQw4w9WgXcQ",
  "fuente": "youtube",
  "titulo": "Título del video",
  "artista": "Nombre del canal",
  "thumbnail": "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg",
  "videoId": "dQw4w9WgXcQ",
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "estado": "en_espera",
  "votos": 0,
  "agregadaEn": 1798035098076
}
```

`estado` es `en_espera` o `reproduciendo`. Las canciones de Spotify llevan `uri` y, si existe, `previewUrl` en lugar de `videoId`.

### Tiempo real

```js
const socket = io('http://localhost:3001');

socket.on('cola:actualizada', ({ salaId, cola }) => console.log(salaId, cola));
socket.on('connect', () => socket.emit('unirse:sala', 'mi-sala'));
```

El servidor envía la cola completa al entrar y después de cada cambio. Cada conexión sigue una sola sala: al unirse a otra, sale de la anterior.

## Pruebas

```bash
npm run lint
npm test
```

Usan `node:test` y levantan el servidor con dobles en memoria, así que no necesitan credenciales ni conexión a internet. GitHub Actions ejecuta ambos comandos en cada pull request y en cada push a `main`.

## Decisiones técnicas

- **Transacciones en la cola.** Agregar y avanzar se resuelven con `transaction()`. Dos altas a la vez no superan el máximo de la sala, y un doble clic en "siguiente" no salta una canción.
- **Orden por clave.** Las claves de `push()` son cronológicas, por lo que no hace falta un campo de orden que haya que recalcular cuando la cola avanza.
- **Metadatos desde el servidor.** Quien agrega una canción solo envía la fuente y el id. El título y la carátula se piden al proveedor, para que una petición no pueda colar textos o imágenes propios en la cola.
- **Un dueño por sala.** El permiso es una comparación entre el UID del token y `propietario`. Una sala sin ese campo no la puede administrar nadie.
- **Escucha bajo demanda.** El servidor observa en Firebase solo las salas con alguien conectado.
- **Límites por IP.** 60 búsquedas y 20 altas por minuto. Son amplios porque los clientes de un local suelen compartir la IP del wifi.

## Limitaciones

- La caché de búsquedas (6 horas) y los límites viven en memoria: se pierden al reiniciar y no se comparten entre instancias.
- YouTube permite por defecto unas 100 búsquedas diarias por proyecto. La caché evita repetirlas, pero un local con mucho uso necesitaría ampliar la cuota.
- Las búsquedas de Spotify usan el mercado de Colombia.
- Las condiciones de los proveedores afectan a la idea general, y conviene revisarlas antes de un uso comercial:
  - [YouTube](https://developers.google.com/youtube/terms/required-minimum-functionality) no permite superponer elementos a su reproductor ni taparlo. Con YouTube, el contenido propio iría al lado del reproductor o entre canciones; mostrarlo encima exige una fuente de video con derechos para ello.
  - [Spotify](https://developer.spotify.com/policy) no admite la reproducción pública en negocios. Aquí debería limitarse a búsqueda y metadatos, o sustituirse por un proveedor con licencia para locales.

## Próximos pasos

1. Crear, pausar y configurar salas desde la API.
2. Votos para ordenar la cola.
3. Pantalla de televisor y panel del dueño.
4. Definir la fuente de música y video para uso en locales.
