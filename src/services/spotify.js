const axios = require('axios');
let cache = { token: null, expira: 0 };

async function getToken() {
  if (cache.token && Date.now() < cache.expira) return cache.token;
  const creds = Buffer.from(
    `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
  ).toString('base64');
  const res = await axios.post(
    'https://accounts.spotify.com/api/token',
    'grant_type=client_credentials',
    { headers: { Authorization: `Basic ${creds}`, 'Content-Type': 'application/x-www-form-urlencoded' } }
  );
  cache = { token: res.data.access_token, expira: Date.now() + (res.data.expires_in - 60) * 1000 };
  return cache.token;
}

async function buscarEnSpotify(query, max = 8) {
  const token = await getToken();
  const res = await axios.get('https://api.spotify.com/v1/search', {
    headers: { Authorization: `Bearer ${token}` },
    params: { q: query, type: 'track', limit: max, market: 'CO' },
  });
  return res.data.tracks.items.map(t => ({
    id: t.id, fuente: 'spotify',
    titulo: t.name,
    artista: t.artists.map(a => a.name).join(', '),
    thumbnail: t.album.images?.[1]?.url,
    uri: t.uri, trackId: t.id,
    previewUrl: t.preview_url,
    url: t.external_urls.spotify,
  }));
}

module.exports = { buscarEnSpotify };