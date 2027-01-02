const DEFAULT_PROFILE = {
  id: 'default',
  nome: 'Atleta',
  objetivo: 'Força, Condicionamento Geral & Resistência',
  ondeTreina: 'both',
  diasSemanaAlvo: 4,
  nivel: 'Intermédio',
  lowImpact: false,
};

const STORAGE_KEYS = {
  PROFILE: 'fit_rita_profile',
  PROFILES_LIST: 'fit_rita_all_profiles',
  ACTIVE_PROFILE_ID: 'fit_rita_active_profile_id',
  WORKOUTS: 'fit_rita_workouts',
  HISTORY: 'fit_rita_history',
  CHAT: 'fit_rita_chat',
  SETTINGS: 'fit_rita_settings',
};

export const isRitaDomain = () => false;

export const getProfilesList = () => {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.PROFILES_LIST);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return [];
};

export const deleteProfile = (profileId) => {
  try {
    const list = getProfilesList();
    const updated = list.filter((p) => p.id !== profileId);
    localStorage.setItem(STORAGE_KEYS.PROFILES_LIST, JSON.stringify(updated));

    // Registar ID eliminado para que a sincronização com a nuvem não volte a restaurá-lo
    try {
      const deletedRaw = localStorage.getItem('fit_deleted_profile_ids');
      const deletedList = deletedRaw ? JSON.parse(deletedRaw) : [];
      if (Array.isArray(deletedList) && !deletedList.includes(profileId)) {
        deletedList.push(profileId);
        localStorage.setItem('fit_deleted_profile_ids', JSON.stringify(deletedList));
      }
    } catch {}

    if (profileId === 'perfil-rita') {
      localStorage.removeItem(STORAGE_KEYS.HISTORY);
      localStorage.removeItem(STORAGE_KEYS.CHAT);
    } else {
      localStorage.removeItem('fit_history_' + profileId);
      localStorage.removeItem('fit_chat_' + profileId);
    }
    const activeId = localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID);
    if (activeId === profileId) {
      const nextActive = updated[0];
      if (nextActive) {
        localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, nextActive.id);
        localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(nextActive));
      } else {
        localStorage.removeItem(STORAGE_KEYS.ACTIVE_PROFILE_ID);
        localStorage.removeItem(STORAGE_KEYS.PROFILE);
      }
    }
    return updated;
  } catch (e) {
    return getProfilesList();
  }
};

export const getProfile = () => {
  try {
    const list = getProfilesList();
    if (list.length === 0) return null;
    const activeId = localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID);
    const found = activeId ? list.find((p) => p.id === activeId) : null;
    if (found) return found;

    const first = list[0];
    localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, first.id);
    localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(first));
    return first;
  } catch (e) {
    return null;
  }
};

export const saveProfile = (updatedProfile) => {
  try {
    const list = getProfilesList();
    const idx = list.findIndex((p) => p.id === updatedProfile.id);
    let updatedList;
    if (idx >= 0) {
      updatedList = list.map((p) => (p.id === updatedProfile.id ? updatedProfile : p));
    } else {
      updatedList = [...list, updatedProfile];
    }

    localStorage.setItem(STORAGE_KEYS.PROFILES_LIST, JSON.stringify(updatedList));
    localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, updatedProfile.id);
    localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(updatedProfile));
  } catch (e) {
    console.error('Error saving profile', e);
  }
};

export const createNewProfile = (newProfileData) => {
  const newId = 'perfil-' + Date.now();
  const newP = {
    id: newId,
    nome: newProfileData.nome || 'Novo Utilizador',
    peso: parseFloat(newProfileData.peso) || 60,
    massaMuscular: parseFloat(newProfileData.massaMuscular) || 40,
    altura: parseFloat(newProfileData.altura) || 1.65,
    objetivo: newProfileData.objetivo || 'Força, Condicionamento Geral & Resistência',
    ondeTreina: newProfileData.ondeTreina || 'both',
    diasSemanaAlvo: parseInt(newProfileData.diasSemanaAlvo) || 3,
    nivel: newProfileData.nivel || 'Iniciante',
    lowImpact: Boolean(newProfileData.lowImpact),
  };

  const list = getProfilesList();
  const updatedList = [...list, newP];
  localStorage.setItem(STORAGE_KEYS.PROFILES_LIST, JSON.stringify(updatedList));
  localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, newP.id);
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(newP));
  // Novo perfil começa com 0 treinos concluídos
  localStorage.setItem('fit_history_' + newId, JSON.stringify([]));
  return newP;
};

export const switchActiveProfile = (profileId) => {
  const list = getProfilesList();
  const found = list.find((p) => p.id === profileId);
  if (found) {
    localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, found.id);
    localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(found));
    return found;
  }
  return list[0];
};

export const getWorkouts = () => {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.WORKOUTS);
    if (!data) return [];
    let parsed = JSON.parse(data);
    if (!Array.isArray(parsed)) return [];

    // Remover Goblet Squat (ex-1-4) do Treino 1 (redundante com Leg Press e Bulgarian)
    let changed = false;
    parsed = parsed.map((w) => {
      if (w.id === 'treino-1' && Array.isArray(w.exercicios)) {
        const filtered = w.exercicios.filter(
          (e) => e.id !== 'ex-1-4' && !e.nome?.toLowerCase().includes('goblet squat')
        );
        if (filtered.length !== w.exercicios.length) {
          changed = true;
          return { ...w, exercicios: filtered };
        }
      }
      return w;
    });

    if (changed) {
      saveWorkouts(parsed);
    }
    return parsed;
  } catch (e) {
    return [];
  }
};

export const saveWorkouts = (workouts) => {
  localStorage.setItem(STORAGE_KEYS.WORKOUTS, JSON.stringify(workouts));
};

const normalizeHistoryList = (list) => {
  if (!Array.isArray(list)) return { normalized: [], changed: false };
  let changed = false;
  const normalized = list.map((h) => {
    const t = (h?.treinoTitulo || '').toLowerCase();
    if (
      (t.includes('leg') || t.includes('perna') || t.includes('quad')) &&
      (h.foco === 'HIIT & Alta Intensidade' || h.foco === 'Cardio & Resistência' || h.categoria === 'Alta Intensidade')
    ) {
      changed = true;
      return { ...h, foco: 'Quadríceps & Pernas', categoria: 'Pernas', targetArea: 'quads' };
    }
    return h;
  });
  return { normalized, changed };
};

export const getHistory = (targetProfileId) => {
  try {
    const activeId = targetProfileId || localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID) || 'perfil-rita';
    const historyKey = activeId === 'perfil-rita' ? STORAGE_KEYS.HISTORY : 'fit_history_' + activeId;
    const data = localStorage.getItem(historyKey);
    if (!data) return [];
    const parsed = JSON.parse(data);
    const { normalized, changed } = normalizeHistoryList(parsed);
    if (changed) {
      localStorage.setItem(historyKey, JSON.stringify(normalized));
    }
    return normalized;

    // Ensure Sunday (15 Nov) has the Olivia Lawson Pilates workout and remove it from Monday (16 Nov)
    let needsDateFix = false;
    let listWithFixedDates = parsed.map(h => {
      const d = new Date(h.data);
      const isOlivia = (h.treinoId === 'yt-ol-1' || (h.treinoTitulo || '').toLowerCase().includes('olivia') || (h.treinoTitulo || '').toLowerCase().includes('deep core'));
      const isMonday16 = d.getFullYear() === 2026 && d.getMonth() === 10 && d.getDate() === 16;
      if (isOlivia && isMonday16) {
        needsDateFix = true;
        return {
          ...h,
          data: "2026-11-15T18:30:00.000Z", // Mover para Domingo, 15 Nov (ontem)
        };
      }
      return h;
    });

    const hasSundayOlivia = listWithFixedDates.some(h => {
      const d = new Date(h.data);
      const isOlivia = (h.treinoId === 'yt-ol-1' || (h.treinoTitulo || '').toLowerCase().includes('olivia') || (h.treinoTitulo || '').toLowerCase().includes('deep core'));
      return d.getFullYear() === 2026 && d.getMonth() === 10 && d.getDate() === 15 && isOlivia;
    });

    if (!hasSundayOlivia) {
      needsDateFix = true;
      listWithFixedDates = [
        {
          id: "hist-dom",
          data: "2026-11-15T18:30:00.000Z", // Domingo, 15 Nov (Ontem)
          treinoId: "yt-ol-1",
          treinoTitulo: "Olivia Lawson: 30 MIN DEEP CORE AND GLUTES PILATES",
          duracaoMinutos: 30,
          caloriasEstimadas: 225,
          tipo: "video",
          canal: "Olivia Lawson",
          foco: "Glúteos & Core Profundo",
          categoria: "Glúteos",
          rating: 5,
          feedback: "Treino de Pilates sem repetições concluído! Foco intenso na ativação profunda do core e glúteos 🔥",
          tags: ["🔥 Muito Puxado", "❤️‍🔥 Amei o Treino", "✨ Glúteos & Core"],
          exerciciosFeitos: ["30 MIN DEEP CORE AND GLUTES PILATES (No Repeats)"],
        },
        ...listWithFixedDates.filter(h => {
          const d = new Date(h.data);
          const isOlivia = (h.treinoId === 'yt-ol-1' || (h.treinoTitulo || '').toLowerCase().includes('olivia') || (h.treinoTitulo || '').toLowerCase().includes('deep core'));
          const isMonday16 = d.getFullYear() === 2026 && d.getMonth() === 10 && d.getDate() === 16;
          return !(isOlivia && isMonday16);
        })
      ];
    } else {
      const beforeLen = listWithFixedDates.length;
      listWithFixedDates = listWithFixedDates.filter(h => {
        const d = new Date(h.data);
        const isOlivia = (h.treinoId === 'yt-ol-1' || (h.treinoTitulo || '').toLowerCase().includes('olivia') || (h.treinoTitulo || '').toLowerCase().includes('deep core'));
        const isMonday16 = d.getFullYear() === 2026 && d.getMonth() === 10 && d.getDate() === 16;
        return !(isOlivia && isMonday16);
      });
      if (listWithFixedDates.length !== beforeLen) {
        needsDateFix = true;
      }
    }

    // Ensure the Saturday Hyrox entry has the exact title, 5-star rating & feedback
    const enriched = listWithFixedDates.map(h => {
      if (h.treinoId === 'yt-ga-hyrox-1' || h.id === 'hist-sab') {
        return {
          ...h,
          treinoTitulo: "growingannanas: 30 MIN HYROX HIIT – Workout 1",
          rating: h.rating || 5,
          feedback: h.feedback || "Workout 1 Hyrox concluído! Desafiante, alta intensidade e excelente para o corpo todo 🔥",
          tags: h.tags || ["🔥 Muito Puxado", "❤️‍🔥 Amei o Treino", "⚡ Alta Intensidade"],
        };
      }
      return h;
    });

    // Ensure Saturday 21 Nov (Olivia Lawson Upper Body & Core) is logged for Rita
    let finalHistory = enriched;
    const hasSab21 = finalHistory.some(
      (h) => h.id === 'hist-sab-21' || h.youtubeId === 'rPhiowAOJ0E' || (h.treinoTitulo || '').includes('UPPER BODY & CORE WORKOUT')
    );
    if (!hasSab21) {
      needsDateFix = true;
      finalHistory = [
        {
          id: "hist-sab-21",
          data: "2026-11-21T18:00:00.000Z",
          treinoId: "yt-ol-upper-core",
          youtubeId: "rPhiowAOJ0E",
          link: "https://www.youtube.com/watch?v=rPhiowAOJ0E",
          treinoTitulo: "Olivia Lawson: 30 MIN UPPER BODY & CORE WORKOUT",
          duracaoMinutos: 30,
          caloriasEstimadas: 225,
          tipo: "Home Video",
          canal: "Olivia Lawson",
          foco: "Superiores & Core",
          categoria: "Superior",
          rating: 5,
          exerciciosFeitos: ["30 MIN UPPER BODY & CORE WORKOUT- Intermediate Arms & Abs Home Workout"],
        },
        ...finalHistory,
      ];
      finalHistory.sort((a, b) => new Date(b.data || 0) - new Date(a.data || 0));
    }

    if (needsDateFix || JSON.stringify(finalHistory) !== JSON.stringify(parsed)) {
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(finalHistory));
    }

    return finalHistory;
  } catch (e) {
    return [];
  }
};

export const saveHistory = (historyList, targetProfileId) => {
  const activeId = targetProfileId || localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID) || 'perfil-rita';
  const key = activeId === 'perfil-rita' ? STORAGE_KEYS.HISTORY : 'fit_history_' + activeId;
  localStorage.setItem(key, JSON.stringify(historyList));
  return historyList;
};

export const addWorkoutHistory = (entry, targetProfileId) => {
  const activeId = targetProfileId || localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID) || 'perfil-rita';
  const current = getHistory(activeId);
  const updated = [entry, ...current];
  return saveHistory(updated, activeId);
};

export const getChatMessages = (profileName, targetProfileId) => {
  const activeId = targetProfileId || localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID) || (isRitaDomain() ? 'perfil-rita' : 'default');
  const chatKey = activeId === 'perfil-rita' ? STORAGE_KEYS.CHAT : `fit_chat_${activeId}`;
  const userName = (profileName || '').trim() || (isRitaDomain() ? 'Rita' : 'Atleta');

  try {
    const data = localStorage.getItem(chatKey);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        if (parsed[0].id === 'msg-welcome') {
          parsed[0].text = `Olá ${userName}! Como posso ajudar-te hoje com o teu treino?`;
        }
        return parsed;
      }
    }
  } catch (e) {}

  return [
    {
      id: "msg-welcome",
      sender: "ai",
      timestamp: new Date().toISOString(),
      text: `Olá ${userName}! Como posso ajudar-te hoje com o teu treino?`,
    }
  ];
};

export const saveChatMessages = (messages, targetProfileId) => {
  const activeId = targetProfileId || localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID) || (isRitaDomain() ? 'perfil-rita' : 'default');
  const chatKey = activeId === 'perfil-rita' ? STORAGE_KEYS.CHAT : `fit_chat_${activeId}`;
  localStorage.setItem(chatKey, JSON.stringify(messages));
};

// ── BACKUP & CLOUD RESTORE SERVICES ──
export const exportBackupData = () => {
  try {
    const backup = {
      app: "Rise",
      version: 2.0,
      exportDate: new Date().toISOString(),
      deviceTime: new Date().toLocaleString('pt-PT'),
      data: {}
    };

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('fit_') || key === 'gemini_api_key')) {
        const val = localStorage.getItem(key);
        try {
          backup.data[key] = JSON.parse(val);
        } catch {
          backup.data[key] = val;
        }
      }
    }

    return backup;
  } catch (err) {
    console.error('Erro ao gerar cópia de segurança:', err);
    throw new Error('Não foi possível gerar a cópia de segurança.');
  }
};

export const importBackupData = (backupInput) => {
  try {
    let parsed = backupInput;
    if (typeof backupInput === 'string') {
      parsed = JSON.parse(backupInput);
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Formato de ficheiro inválido.');
    }

    // Suporta formato direto ou embrulhado em .data
    const payload = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;

    let restoredCount = 0;
    for (const [key, value] of Object.entries(payload)) {
      if (key && (key.startsWith('fit_') || key === 'gemini_api_key')) {
        if (typeof value === 'object' && value !== null) {
          localStorage.setItem(key, JSON.stringify(value));
        } else {
          localStorage.setItem(key, String(value));
        }
        restoredCount++;
      }
    }

    if (restoredCount === 0) {
      throw new Error('Nenhum dado compatível com o Rise foi encontrado no ficheiro.');
    }

    return { success: true, count: restoredCount };
  } catch (err) {
    console.error('Erro ao restaurar cópia:', err);
    throw err;
  }
};

/**
 * Procura treinos concluídos guardados noutros IDs de perfil (ex: perfil antigo antes de sair/recriar
 * ou histórico guardado noutra chave) e junta-os ao perfil ativo atual sem duplicar.
 */
export const recoverOrphanedHistory = (targetProfileId, extraCloudPayload = null) => {
  const activeId = targetProfileId || localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID) || 'default';
  const targetKey = activeId === 'perfil-rita' ? STORAGE_KEYS.HISTORY : `fit_history_${activeId}`;

  const currentList = getHistory(activeId);
  const seen = new Set(
    currentList.map((item) => item?.id || `${item?.data || ''}_${item?.treinoTitulo || ''}`)
  );

  const candidates = [];
  const collectFromList = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const key = item.id || `${item.data || ''}_${item.treinoTitulo || ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        candidates.push(item);
      }
    });
  };

  // 1. Verificar todas as chaves fit_history_* e fit_rita_history no localStorage
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && (k.startsWith('fit_history_') || k === STORAGE_KEYS.HISTORY)) {
      try {
        collectFromList(JSON.parse(localStorage.getItem(k) || '[]'));
      } catch {}
    }
  }

  // 2. Verificar também no payload do Firestore se disponível
  if (extraCloudPayload && typeof extraCloudPayload === 'object') {
    const payload = extraCloudPayload.data && typeof extraCloudPayload.data === 'object'
      ? extraCloudPayload.data
      : extraCloudPayload;
    Object.entries(payload).forEach(([k, val]) => {
      if (k && (k.startsWith('fit_history_') || k === STORAGE_KEYS.HISTORY)) {
        collectFromList(val);
      }
    });
  }

  if (candidates.length === 0) {
    return { recoveredCount: 0, totalCount: currentList.length };
  }

  const merged = [...currentList, ...candidates].sort(
    (a, b) => new Date(b.data || 0) - new Date(a.data || 0)
  );
  localStorage.setItem(targetKey, JSON.stringify(merged));
  return { recoveredCount: candidates.length, totalCount: merged.length };
};
