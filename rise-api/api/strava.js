const ALLOWED_ORIGINS = new Set([
  'https://rise-grow-glow.web.app',
  'https://rise-grow-glow.firebaseapp.com',
  'https://rise-515012.web.app',
  'https://rise-515012.firebaseapp.com',
  'https://rise-grow-glow.vercel.app',
  'https://dist-users.vercel.app',
]);

function setCorsHeaders(req, res) {
  const origin = req.headers.origin || '';
  if (
    ALLOWED_ORIGINS.has(origin) ||
    origin.startsWith('http://localhost:') ||
    origin.startsWith('http://127.0.0.1:')
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'https://rise-grow-glow.web.app');
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

export default async function handler(req, res) {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const clientId = (process.env.STRAVA_CLIENT_ID || '').trim();
  const clientSecret = (process.env.STRAVA_CLIENT_SECRET || '').trim();

  if (req.method === 'GET') {
    return res.status(200).json({
      configured: Boolean(clientId && clientSecret),
      clientId: clientId || null,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!clientId || !clientSecret) {
    return res.status(503).json({
      error: 'Strava ainda não está configurado no servidor (faltam STRAVA_CLIENT_ID e STRAVA_CLIENT_SECRET).',
    });
  }

  try {
    const { action, code, refresh_token, access_token, per_page = 30 } = req.body || {};

    if (action === 'exchange') {
      if (!code || typeof code !== 'string') {
        return res.status(400).json({ error: 'Missing authorization code' });
      }
      const tokenRes = await fetch('https://www.strava.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          grant_type: 'authorization_code',
        }),
      });
      const data = await tokenRes.json();
      return res.status(tokenRes.status).json(data);
    }

    if (action === 'refresh') {
      if (!refresh_token || typeof refresh_token !== 'string') {
        return res.status(400).json({ error: 'Missing refresh_token' });
      }
      const tokenRes = await fetch('https://www.strava.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token,
          grant_type: 'refresh_token',
        }),
      });
      const data = await tokenRes.json();
      return res.status(tokenRes.status).json(data);
    }

    if (action === 'activities') {
      if (!access_token || typeof access_token !== 'string') {
        return res.status(400).json({ error: 'Missing access_token' });
      }
      const limit = Math.min(50, Math.max(1, Number(per_page) || 30));
      const actRes = await fetch(
        `https://www.strava.com/api/v3/athlete/activities?per_page=${limit}`,
        {
          headers: { Authorization: `Bearer ${access_token}` },
        }
      );
      const data = await actRes.json();
      return res.status(actRes.status).json(data);
    }

    return res.status(400).json({ error: 'Invalid action' });
  } catch (err) {
    console.error('rise-api strava error:', err);
    return res.status(500).json({ error: 'Internal Strava proxy error' });
  }
}
