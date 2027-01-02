const STRAVA_PROXY_URL = 'https://rise-api-livid.vercel.app/api/strava';
const STORAGE_KEY_STRAVA = 'fit_strava_account';

export const getSavedStravaAccount = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_STRAVA);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const disconnectStravaAccount = () => {
  localStorage.removeItem(STORAGE_KEY_STRAVA);
};

export const getStravaConfigStatus = async () => {
  const res = await fetch(`${STRAVA_PROXY_URL}?action=status`);
  if (!res.ok) return { configured: false, clientId: null };
  return res.json();
};

export const startStravaConnect = async () => {
  const status = await getStravaConfigStatus();
  if (!status?.configured || !status?.clientId) {
    throw new Error('Strava ainda não configurado no servidor (falta Client ID / Secret do Strava).');
  }

  const redirectUri = window.location.origin;
  const authUrl =
    `https://www.strava.com/oauth/authorize` +
    `?client_id=${encodeURIComponent(status.clientId)}` +
    `&response_type=code` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&approval_prompt=auto` +
    `&scope=read,activity:read_all` +
    `&state=rise_strava_oauth`;

  window.location.href = authUrl;
};

export const handleStravaCallbackIfPresent = async () => {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');
  const error = params.get('error');

  if (state !== 'rise_strava_oauth') return null;

  // Limpar parâmetros OAuth do URL imediatamente
  const cleanUrl = window.location.origin + window.location.pathname;
  window.history.replaceState({}, document.title, cleanUrl);

  if (error || !code) {
    throw new Error('Autorização do Strava cancelada.');
  }

  const res = await fetch(STRAVA_PROXY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'exchange', code }),
  });
  const data = await res.json();
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.message || data?.error || 'Falha ao ligar ao Strava.');
  }

  const account = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at,
    athlete: data.athlete
      ? {
          id: data.athlete.id,
          name: `${data.athlete.firstname || ''} ${data.athlete.lastname || ''}`.trim() || 'Atleta Strava',
          picture: data.athlete.profile || null,
        }
      : { name: 'Atleta Strava' },
    connectedAt: new Date().toISOString(),
  };

  localStorage.setItem(STORAGE_KEY_STRAVA, JSON.stringify(account));
  return account;
};

const mapStravaType = (sportType = '') => {
  const s = sportType.toLowerCase();
  if (s.includes('run')) return { tipo: 'Corrida', foco: 'Cardio & Resistência', met: 9.0 };
  if (s.includes('walk') || s.includes('hike')) return { tipo: 'Caminhada', foco: 'Cardio & Mobilidade', met: 3.8 };
  if (s.includes('ride') || s.includes('cycling')) return { tipo: 'Spinning', foco: 'Ciclismo & Resistência', met: 8.0 };
  if (s.includes('elliptical')) return { tipo: 'Elíptica', foco: 'Cardio Sem Impacto', met: 7.2 };
  if (s.includes('row')) return { tipo: 'Remo (Rowing)', foco: 'Cardio & Costas', met: 7.5 };
  if (s.includes('swim')) return { tipo: 'Natação', foco: 'Cardio & Corpo Todo', met: 7.0 };
  if (s.includes('weight') || s.includes('workout')) return { tipo: 'Ginásio', foco: 'Musculação & Força', met: 5.5 };
  if (s.includes('yoga') || s.includes('pilates')) return { tipo: 'Pilates / Yoga', foco: 'Core, Postura & Mobilidade', met: 3.5 };
  if (s.includes('stair')) return { tipo: 'Escadas / Stairmaster', foco: 'Cardio & Glúteos', met: 8.8 };
  return { tipo: 'Outro', foco: 'Atividade Strava', met: 5.5 };
};

export const syncStravaActivities = async (profileId, userWeight = 58) => {
  let account = getSavedStravaAccount();
  if (!account?.access_token) {
    throw new Error('Conta Strava não ligada.');
  }

  // Renovar token se estiver prestes a expirar
  const nowSec = Math.floor(Date.now() / 1000);
  if (account.expires_at && account.expires_at - 120 < nowSec && account.refresh_token) {
    const refreshRes = await fetch(STRAVA_PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'refresh', refresh_token: account.refresh_token }),
    });
    const refreshData = await refreshRes.json();
    if (refreshRes.ok && refreshData?.access_token) {
      account = {
        ...account,
        access_token: refreshData.access_token,
        refresh_token: refreshData.refresh_token || account.refresh_token,
        expires_at: refreshData.expires_at,
      };
      localStorage.setItem(STORAGE_KEY_STRAVA, JSON.stringify(account));
    }
  }

  const actRes = await fetch(STRAVA_PROXY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'activities', access_token: account.access_token, per_page: 30 }),
  });
  const activities = await actRes.json();
  if (!actRes.ok || !Array.isArray(activities)) {
    throw new Error(activities?.message || 'Não foi possível obter atividades do Strava.');
  }

  const { getHistory, saveHistory } = await import('./storage');
  const currentHistory = getHistory(profileId);
  const existingIds = new Set(currentHistory.map((h) => h.id));

  let addedCount = 0;
  const newEntries = [];

  for (const act of activities) {
    const entryId = `strava-${act.id}`;
    if (existingIds.has(entryId)) continue;

    const mapped = mapStravaType(act.sport_type || act.type || '');
    const durMins = Math.max(1, Math.round((act.moving_time || act.elapsed_time || 600) / 60));
    const distKm = act.distance ? parseFloat((act.distance / 1000).toFixed(2)) : null;
    const speedKmh = distKm && durMins > 0 ? parseFloat(((distKm / durMins) * 60).toFixed(1)) : null;
    const estCalories = act.kilojoules
      ? Math.round(act.kilojoules * 0.239)
      : Math.max(15, Math.round(mapped.met * userWeight * (durMins / 60)));

    newEntries.push({
      id: entryId,
      data: act.start_date || new Date().toISOString(),
      treinoTitulo: act.name || mapped.tipo,
      treinoId: entryId,
      tipo: mapped.tipo,
      duracaoMinutos: durMins,
      caloriasEstimadas: estCalories,
      distanciaKm: distKm,
      velocidadeKmh: speedKmh,
      foco: mapped.foco,
      source: 'strava',
      rating: 5,
      manual: false,
    });
    addedCount += 1;
  }

  if (addedCount > 0) {
    const merged = [...newEntries, ...currentHistory].sort(
      (a, b) => new Date(b.data || 0) - new Date(a.data || 0)
    );
    saveHistory(merged, profileId);
    window.dispatchEvent(new CustomEvent('fit_data_synchronized', { detail: { count: addedCount } }));
  }

  return { addedCount, totalFetched: activities.length };
};
