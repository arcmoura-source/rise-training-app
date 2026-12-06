const ALLOWED_MODEL_RE = /^gemini-[a-z0-9.-]+$/i;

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
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

export default async function handler(req, res) {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { model, payload } = req.body || {};
    if (!model || !ALLOWED_MODEL_RE.test(model) || !payload || typeof payload !== 'object') {
      return res.status(400).json({ error: 'Invalid model or payload' });
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY not configured on server' });
    }

    const upstreamRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );

    const data = await upstreamRes.json();
    return res.status(upstreamRes.status).json(data);
  } catch (err) {
    console.error('rise-api gemini error:', err);
    return res.status(500).json({ error: 'Internal proxy error' });
  }
}
