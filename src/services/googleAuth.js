// ── SERVIÇO DE AUTENTICAÇÃO E SINCRONIZAÇÃO EM TEMPO REAL (FIREBASE AUTH + FIRESTORE) ──
import { signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { auth, googleProvider, db } from './firebase';

const STORAGE_KEY_GOOGLE = 'fit_google_account';
const STORAGE_KEY_CLIENT_ID = 'fit_google_client_id';

export const getGoogleClientId = () => {
  return (
    (import.meta.env ? import.meta.env.VITE_GOOGLE_CLIENT_ID : '') ||
    localStorage.getItem(STORAGE_KEY_CLIENT_ID) ||
    '1013151979499-ei0mjkgl458u9s0hmlm41hb9shdi9sfg.apps.googleusercontent.com'
  );
};

export const setGoogleClientId = (clientId) => {
  if (clientId && clientId.trim()) {
    localStorage.setItem(STORAGE_KEY_CLIENT_ID, clientId.trim());
  } else {
    localStorage.removeItem(STORAGE_KEY_CLIENT_ID);
  }
};

export const getSavedGoogleAccount = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GOOGLE);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const formatUserObject = (user) => ({
  uid: user.uid,
  name: user.displayName || 'Utilizador Google',
  email: user.email,
  picture: user.photoURL,
  token: user.uid, // Firebase gere os tokens automaticamente e sem expiração de 1h
  connectedAt: new Date().toISOString(),
});

/**
 * Faz merge inteligente entre os dados locais e os dados na nuvem (Firestore),
 * garantindo que nenhum treino, histórico ou perfil é perdido ou duplicado.
 */
const mergeCloudAndLocalData = (localPayload = {}, cloudPayload = {}) => {
  const mergedPayload = { ...localPayload };
  let newItemsMerged = 0;

  // A) Merge de Histórico (todas as chaves de histórico: fit_history_* e fit_rita_history)
  const allHistoryKeys = new Set([
    ...Object.keys(localPayload).filter((k) => k.startsWith('fit_history_') || k === 'fit_rita_history'),
    ...Object.keys(cloudPayload).filter((k) => k.startsWith('fit_history_') || k === 'fit_rita_history'),
  ]);

  allHistoryKeys.forEach((key) => {
    const localList = Array.isArray(localPayload[key]) ? localPayload[key] : [];
    const cloudList = Array.isArray(cloudPayload[key]) ? cloudPayload[key] : [];

    const seen = new Set();
    const combined = [];

    [...localList, ...cloudList].forEach((item) => {
      if (!item) return;
      const dedupeKey = item.id || `${item.data || ''}_${item.treinoTitulo || ''}`;
      if (!seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        combined.push(item);
      }
    });

    combined.sort((a, b) => new Date(b.data || 0) - new Date(a.data || 0));
    mergedPayload[key] = combined;
    if (combined.length > localList.length) {
      newItemsMerged += combined.length - localList.length;
    }
  });

  // B) Merge de Treinos (fit_rita_workouts)
  const localWorkouts = Array.isArray(localPayload['fit_rita_workouts']) ? localPayload['fit_rita_workouts'] : [];
  const cloudWorkouts = Array.isArray(cloudPayload['fit_rita_workouts']) ? cloudPayload['fit_rita_workouts'] : [];
  const workoutMap = new Map();

  cloudWorkouts.forEach((w) => {
    if (w?.id) workoutMap.set(w.id, w);
  });
  localWorkouts.forEach((w) => {
    if (w?.id) {
      const existing = workoutMap.get(w.id);
      if (!existing || (w.exercicios?.length || 0) >= (existing.exercicios?.length || 0)) {
        workoutMap.set(w.id, w);
      }
    }
  });
  mergedPayload['fit_rita_workouts'] = Array.from(workoutMap.values());

  // C) Merge de Perfis (fit_rita_all_profiles) respeitando perfis explicitamente eliminados
  const localDeleted = Array.isArray(localPayload['fit_deleted_profile_ids']) ? localPayload['fit_deleted_profile_ids'] : [];
  const cloudDeleted = Array.isArray(cloudPayload['fit_deleted_profile_ids']) ? cloudPayload['fit_deleted_profile_ids'] : [];
  const deletedSet = new Set([...localDeleted, ...cloudDeleted]);
  if (deletedSet.size > 0) {
    mergedPayload['fit_deleted_profile_ids'] = Array.from(deletedSet);
  }

  const localProfiles = Array.isArray(localPayload['fit_rita_all_profiles']) ? localPayload['fit_rita_all_profiles'] : [];
  const cloudProfiles = Array.isArray(cloudPayload['fit_rita_all_profiles']) ? cloudPayload['fit_rita_all_profiles'] : [];
  const profileMap = new Map();

  cloudProfiles.forEach((p) => {
    if (p?.id && !deletedSet.has(p.id)) profileMap.set(p.id, p);
  });
  localProfiles.forEach((p) => {
    if (p?.id && !deletedSet.has(p.id)) {
      profileMap.set(p.id, { ...(profileMap.get(p.id) || {}), ...p });
    }
  });
  mergedPayload['fit_rita_all_profiles'] = Array.from(profileMap.values());

  // D) Importar chaves adicionais da cloud que faltem localmente
  Object.keys(cloudPayload).forEach((k) => {
    if (mergedPayload[k] === undefined && (k.startsWith('fit_') || k === 'gemini_api_key')) {
      mergedPayload[k] = cloudPayload[k];
    }
  });

  return { mergedPayload, newItemsMerged };
};

/**
 * Inicia o fluxo oficial de login Google via Firebase Auth (sessão permanente!)
 */
export const requestGoogleLogin = async () => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const googleUser = formatUserObject(result.user);
    localStorage.setItem(STORAGE_KEY_GOOGLE, JSON.stringify(googleUser));
    window.dispatchEvent(new CustomEvent('fit_google_auth_changed', { detail: { user: googleUser } }));
    return { success: true, user: googleUser };
  } catch (err) {
    console.error('Erro no login Firebase Google:', err);
    if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
      throw new Error('A janela da Google foi fechada. Tenta novamente.');
    }
    throw new Error(err?.message || 'Não foi possível concluir o login com a Google.');
  }
};

/**
 * Garante que existe uma sessão real ativa no Firebase Auth (evita erros de permission-denied no Firestore).
 */
export const isFirebaseSessionActive = () => !!auth.currentUser;

const requireAuthenticatedUid = async () => {
  if (typeof auth.authStateReady === 'function') {
    await auth.authStateReady();
  }
  const uid = auth.currentUser?.uid;
  if (!uid) {
    const err = new Error('A tua sessão Google precisa de ser renovada neste dispositivo. Clica em "Renovar Sessão" para sincronizar.');
    err.isAuthError = true;
    throw err;
  }
  return uid;
};

/**
 * Guarda os dados na base de dados Firestore da utilizadora (`users/{uid}`).
 */
export const uploadBackupToGoogleDrive = async (backupData) => {
  const uid = await requireAuthenticatedUid();

  const userDocRef = doc(db, 'users', uid);
  await setDoc(
    userDocRef,
    {
      ...backupData,
      updatedAt: serverTimestamp(),
      email: auth.currentUser?.email || getSavedGoogleAccount()?.email || '',
    },
    { merge: true }
  );

  return {
    success: true,
    fileId: uid,
    filename: 'Firebase Cloud (Firestore)',
    updated: true,
  };
};

/**
 * Descarrega os dados mais recentes da base de dados Firestore (`users/{uid}`).
 */
export const downloadLatestBackupFromGoogleDrive = async () => {
  const uid = await requireAuthenticatedUid();

  const userDocRef = doc(db, 'users', uid);
  const snap = await getDoc(userDocRef);

  if (!snap.exists()) {
    return { found: false, message: 'Nenhuma cópia anterior encontrada na tua conta Firebase.' };
  }

  const docData = snap.data();
  if (!docData || (!docData.data && Object.keys(docData).length === 0)) {
    return { found: false, message: 'Nenhuma cópia anterior encontrada na tua conta Firebase.' };
  }

  return {
    found: true,
    file: { id: uid, name: 'Firebase Cloud (Firestore)' },
    backupData: docData,
  };
};

/**
 * Sincronização Inteligente Bidirecional com a Cloud Firestore:
 * 1. Descarrega os dados existentes no Firestore.
 * 2. Faz merge com os dados locais sem perder nem duplicar treinos.
 * 3. Grava localmente e atualiza o Firestore.
 */
export const syncWithGoogleDrive = async () => {
  await requireAuthenticatedUid();

  const { exportBackupData, importBackupData } = await import('./storage');
  const localBackup = exportBackupData();

  let cloudBackup = null;
  try {
    const driveRes = await downloadLatestBackupFromGoogleDrive();
    if (driveRes.found && driveRes.backupData) {
      cloudBackup = driveRes.backupData;
    }
  } catch (err) {
    console.warn('[Firebase Sync] Não foi possível ler dados prévios da nuvem:', err);
  }

  let mergedPayload = { ...(localBackup.data || {}) };
  let newItemsMerged = 0;

  if (cloudBackup) {
    const cloudPayload =
      cloudBackup.data && typeof cloudBackup.data === 'object' ? cloudBackup.data : cloudBackup;
    const merged = mergeCloudAndLocalData(localBackup.data || {}, cloudPayload);
    mergedPayload = merged.mergedPayload;
    newItemsMerged = merged.newItemsMerged;
    importBackupData({ data: mergedPayload });
  }

  const finalBackup = {
    ...localBackup,
    exportDate: new Date().toISOString(),
    deviceTime: new Date().toLocaleString('pt-PT'),
    data: mergedPayload,
  };

  const uploadResult = await uploadBackupToGoogleDrive(finalBackup);

  const timeString = new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  localStorage.setItem('fit_last_autosync_time', timeString);
  window.dispatchEvent(new CustomEvent('fit_autosync_updated', { detail: { time: timeString } }));
  window.dispatchEvent(new CustomEvent('fit_data_synchronized', { detail: { newItemsMerged } }));

  return {
    success: true,
    fileId: uploadResult.fileId,
    newItemsMerged,
    timeString,
    cloudHadData: !!cloudBackup,
  };
};

/**
 * Desconecta a conta Google (Firebase signOut)
 */
export const disconnectGoogleAccount = async () => {
  try {
    await signOut(auth);
  } catch {}
  localStorage.removeItem(STORAGE_KEY_GOOGLE);
  localStorage.removeItem('fit_last_autosync_time');
  window.dispatchEvent(new CustomEvent('fit_google_auth_changed', { detail: { user: null } }));
};

let syncDebounceTimer = null;

export const getLastAutoSyncTime = () => {
  try {
    return localStorage.getItem('fit_last_autosync_time') || null;
  } catch {
    return null;
  }
};

/**
 * Executa a sincronização automática em segundo plano para a Cloud Firestore
 * sempre que um treino é concluído, pesos editados ou perfil atualizado.
 */
export const triggerAutoSyncToGoogleDrive = async (delayMs = 1500) => {
  if (typeof window === 'undefined') return { skipped: true };

  const uid = auth.currentUser?.uid;
  if (!uid) {
    return { skipped: true, reason: 'no_account' };
  }

  if (syncDebounceTimer) clearTimeout(syncDebounceTimer);

  return new Promise((resolve) => {
    syncDebounceTimer = setTimeout(async () => {
      try {
        const { exportBackupData } = await import('./storage');
        const backup = exportBackupData();
        const res = await uploadBackupToGoogleDrive(backup);

        const timeString = new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
        localStorage.setItem('fit_last_autosync_time', timeString);
        window.dispatchEvent(new CustomEvent('fit_autosync_updated', { detail: { time: timeString } }));
        console.log(`[Rise Firebase Auto-Sync] Guardado automaticamente na nuvem às ${timeString}`);
        resolve({ success: true, res });
      } catch (err) {
        console.warn('[Rise Firebase Auto-Sync] Erro silencioso:', err);
        resolve({ success: false, error: err });
      }
    }, delayMs);
  });
};

/**
 * Liga o ouvinte permanente de autenticação e sincronização em tempo real do Firebase.
 */
export const initFirebaseSyncListener = () => {
  let unsubscribeSnapshot = null;

  const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }

    if (!firebaseUser) {
      const savedAcc = getSavedGoogleAccount();
      if (savedAcc) {
        window.dispatchEvent(new CustomEvent('fit_needs_reauth', { detail: { account: savedAcc } }));
      }
      return;
    }

    const googleUser = formatUserObject(firebaseUser);
    localStorage.setItem(STORAGE_KEY_GOOGLE, JSON.stringify(googleUser));
    window.dispatchEvent(new CustomEvent('fit_google_auth_changed', { detail: { user: googleUser } }));

    // Escuta em tempo real alterações feitas noutro dispositivo
    const userDocRef = doc(db, 'users', firebaseUser.uid);
    unsubscribeSnapshot = onSnapshot(
      userDocRef,
      async (snapshot) => {
        if (!snapshot.exists() || snapshot.metadata.hasPendingWrites) return;
        const cloudData = snapshot.data();
        const cloudPayload = cloudData?.data && typeof cloudData.data === 'object' ? cloudData.data : null;
        if (!cloudPayload) return;

        try {
          const { exportBackupData, importBackupData } = await import('./storage');
          const localBackup = exportBackupData();
          const { mergedPayload, newItemsMerged } = mergeCloudAndLocalData(localBackup.data || {}, cloudPayload);
          if (newItemsMerged > 0 || JSON.stringify(mergedPayload) !== JSON.stringify(localBackup.data)) {
            importBackupData({ data: mergedPayload });
            const timeString = new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
            localStorage.setItem('fit_last_autosync_time', timeString);
            window.dispatchEvent(new CustomEvent('fit_autosync_updated', { detail: { time: timeString } }));
            window.dispatchEvent(new CustomEvent('fit_data_synchronized', { detail: { newItemsMerged } }));
          }
        } catch (err) {
          console.warn('[Firebase Snapshot] Erro ao aplicar atualização da nuvem:', err);
        }
      },
      (err) => {
        console.warn('[Firebase Snapshot] Listener warning:', err);
      }
    );
  });

  return () => {
    if (unsubscribeSnapshot) unsubscribeSnapshot();
    unsubscribeAuth();
  };
};
