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

async function fetchWithTimeout(url, options, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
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
    const { model, models, payload } = req.body || {};
    const candidateList = Array.isArray(models) && models.length > 0
      ? models.filter((m) => typeof m === 'string' && ALLOWED_MODEL_RE.test(m)).slice(0, 4)
      : (typeof model === 'string' && ALLOWED_MODEL_RE.test(model) ? [model] : []);

    if (candidateList.length === 0 || !payload || typeof payload !== 'object') {
      return res.status(400).json({ error: 'Invalid model or payload' });
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY not configured on server' });
    }

    let lastStatus = 502;
    let lastData = { error: 'Upstream timeout or unavailable' };

    for (const candidateModel of candidateList) {
      try {
        const upstreamRes = await fetchWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${candidateModel}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          },
          6500
        );

        const data = await upstreamRes.json();
        if (upstreamRes.ok) {
          return res.status(200).json(data);
        }
        lastStatus = upstreamRes.status;
        lastData = data;
      } catch (err) {
        // Timeout ou erro de rede neste modelo -> tenta imediatamente o próximo
      }
    }

    return res.status(lastStatus).json(lastData);
  } catch (err) {
    console.error('rise-api gemini error:', err);
    return res.status(500).json({ error: 'Internal proxy error' });
  }
}
