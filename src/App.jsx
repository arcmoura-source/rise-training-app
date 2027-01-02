import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import HomeView from './components/HomeView';
import WorkoutsListView from './components/WorkoutsListView';
import WorkoutDetailView from './components/WorkoutDetailView';
import VideosView from './components/VideosView';
import AiCoachView from './components/AiCoachView';
import ProfileView from './components/ProfileView';
import RestTimerModal from './components/RestTimerModal';
import SplashScreen from './components/SplashScreen';
import OnboardingQuiz from './components/OnboardingQuiz';

import {
  getProfile,
  getProfilesList,
  saveProfile,
  createNewProfile,
  switchActiveProfile,
  deleteProfile,
  getWorkouts,
  saveWorkouts,
  getHistory,
  addWorkoutHistory,
} from './services/storage';
import { triggerAutoSyncToGoogleDrive, initFirebaseSyncListener, requestGoogleLogin, syncWithGoogleDrive } from './services/googleAuth';
import { handleStravaCallbackIfPresent, syncStravaActivities } from './services/strava';

export default function App() {
  const FALLBACK_TEMP_PROFILE = {
    id: 'perfil-temp',
    nome: '',
    peso: 60,
    massaMuscular: 38,
    altura: 1.65,
    objetivo: 'Hipertrofia & Força',
    ondeTreina: 'both',
    diasSemanaAlvo: 4,
    nivel: 'Iniciante',
  };

  const [profiles, setProfiles] = useState(() => getProfilesList());
  const [profile, setProfileState] = useState(() => {
    const saved = getProfile();
    if (saved && saved.nome && saved.nome.trim() !== '' && saved.id !== 'perfil-temp') {
      localStorage.setItem('fit_app_onboarding_completed', 'true');
      return saved;
    }
    if (!localStorage.getItem('fit_app_onboarding_completed')) {
      return FALLBACK_TEMP_PROFILE;
    }
    return saved || FALLBACK_TEMP_PROFILE;
  });
  const [workouts, setWorkoutsState] = useState(() => getWorkouts());
  const [history, setHistoryState] = useState(() => {
    const currentId = getProfile()?.id;
    if (currentId && currentId !== 'perfil-temp') {
      localStorage.setItem('fit_app_onboarding_completed', 'true');
      return getHistory(currentId);
    }
    return [];
  });

  // Ensure persistent storage so mobile OSes never purge local data
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().then((persistent) => {
        if (persistent) console.log('Rise: Armazenamento persistente ativo.');
      }).catch(() => {});
    }
  }, []);

  // Sincronizar estado React quando novos dados são restaurados ou sincronizados da nuvem
  useEffect(() => {
    const handleDataSynchronized = () => {
      setProfiles(getProfilesList());
      const current = getProfile();
      if (current) {
        setProfileState(current);
        setWorkoutsState(getWorkouts());
        if (current.id) {
          setHistoryState(getHistory(current.id));
        }
      } else {
        setProfileState(FALLBACK_TEMP_PROFILE);
        setWorkoutsState(getWorkouts());
        setHistoryState([]);
      }
    };

    window.addEventListener('fit_data_synchronized', handleDataSynchronized);
    return () => window.removeEventListener('fit_data_synchronized', handleDataSynchronized);
  }, []);

  // Automatically synchronize history when active profile changes
  useEffect(() => {
    if (profile?.id) {
      if (profile.id === 'perfil-temp') {
        setHistoryState([]);
      } else {
        setHistoryState(getHistory(profile.id));
      }
    }
  }, [profile?.id]);

  const [currentTab, setCurrentTab] = useState('home');
  const [activeWorkout, setActiveWorkout] = useState(null);
  const [selectedVideoToOpen, setSelectedVideoToOpen] = useState(null);
  const [isTimerOpen, setIsTimerOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(() => {
    return localStorage.getItem('fit_app_onboarding_completed') === 'true';
  });
  const [reauthAccount, setReauthAccount] = useState(null);
  const [isReauthing, setIsReauthing] = useState(false);
  const [reauthError, setReauthError] = useState('');

  useEffect(() => {
    // Ativa ouvinte permanente do Firebase Auth e sincronização em tempo real (Firestore)
    const unsubscribeFirebase = initFirebaseSyncListener();
    const handleNeedsReauth = (e) => {
      if (e?.detail?.account) setReauthAccount(e.detail.account);
    };
    const handleAuthChanged = (e) => {
      if (e?.detail?.user) {
        setReauthAccount(null);
        setReauthError('');
      }
    };
    window.addEventListener('fit_needs_reauth', handleNeedsReauth);
    window.addEventListener('fit_google_auth_changed', handleAuthChanged);

    // Processar callback OAuth do Strava se acabou de regressar da autorização
    handleStravaCallbackIfPresent()
      .then((stravaAcc) => {
        if (stravaAcc) {
          return syncStravaActivities(profile?.id, profile?.peso || 58).then(() => {
            triggerAutoSyncToGoogleDrive(500);
          });
        }
      })
      .catch((err) => {
        console.warn('Strava callback warning:', err);
      });

    // Sincronização automática em segundo plano pouco depois de iniciar a app
    const timer = setTimeout(() => {
      triggerAutoSyncToGoogleDrive(0);
    }, 4500);
    return () => {
      unsubscribeFirebase();
      window.removeEventListener('fit_needs_reauth', handleNeedsReauth);
      window.removeEventListener('fit_google_auth_changed', handleAuthChanged);
      clearTimeout(timer);
    };
  }, []);

  const handleConfirmReauth = async () => {
    setIsReauthing(true);
    setReauthError('');
    try {
      const res = await requestGoogleLogin();
      if (res?.success) {
        await syncWithGoogleDrive().catch(() => {});
        setReauthAccount(null);
      }
    } catch (err) {
      setReauthError(err?.message || 'Não foi possível confirmar a sessão Google. Tenta novamente.');
    } finally {
      setIsReauthing(false);
    }
  };

  const handleStartWorkout = (workout) => {
    setActiveWorkout(workout);
  };

  const handleFinishWorkout = (summary, finalWorkoutData) => {
    const updatedHistory = addWorkoutHistory(summary, profile?.id);
    setHistoryState(updatedHistory);

    // Update base workouts if weights changed during workout
    const updatedWorkouts = workouts.map((w) =>
      w.id === finalWorkoutData.id ? finalWorkoutData : w
    );
    setWorkoutsState(updatedWorkouts);
    saveWorkouts(updatedWorkouts);

    setActiveWorkout(null);
    setCurrentTab('profile');

    // Auto-Sync em segundo plano para o Google Drive
    triggerAutoSyncToGoogleDrive(1200);
  };

  const handleLogVideoWorkout = (videoLogEntry) => {
    const updatedHistory = addWorkoutHistory(videoLogEntry, profile?.id);
    setHistoryState(updatedHistory);
    setCurrentTab('home');

    // Auto-Sync em segundo plano para o Google Drive
    triggerAutoSyncToGoogleDrive(1200);
  };

  const handleLogManualActivity = (activityEntry) => {
    const updatedHistory = addWorkoutHistory(activityEntry, profile?.id);
    setHistoryState(updatedHistory);

    // Auto-Sync em segundo plano para o Google Drive
    triggerAutoSyncToGoogleDrive(1200);
  };

  const handleAddWorkout = (newWorkout) => {
    const updated = [...workouts, newWorkout];
    setWorkoutsState(updated);
    saveWorkouts(updated);
    triggerAutoSyncToGoogleDrive(2500);
  };

  const handleUpdateWorkout = (updatedWorkout) => {
    const updated = workouts.map((w) =>
      w.id === updatedWorkout.id ? updatedWorkout : w
    );
    setWorkoutsState(updated);
    saveWorkouts(updated);
    triggerAutoSyncToGoogleDrive(2500);
  };

  const handleDeleteWorkout = (workoutId) => {
    const updated = workouts.filter((w) => w.id !== workoutId);
    setWorkoutsState(updated);
    saveWorkouts(updated);
    triggerAutoSyncToGoogleDrive(2500);
  };

  const handleUpdateProfile = (newProfile) => {
    setProfileState(newProfile);
    saveProfile(newProfile);
    setProfiles(getProfilesList());

    // Auto-Sync em segundo plano para o Google Drive
    triggerAutoSyncToGoogleDrive(2000);

    // Adapt active tab if restricted
    if (newProfile.ondeTreina === 'gym' && currentTab === 'videos') {
      setCurrentTab('home');
    } else if (newProfile.ondeTreina === 'home' && currentTab === 'workouts') {
      setCurrentTab('home');
    }
  };

  const handleCreateProfile = (profileData) => {
    const created = createNewProfile(profileData);
    setProfileState(created);
    setProfiles(getProfilesList());
    setHistoryState(getHistory(created.id)); // O novo perfil começa com 0 treinos
    if (created.ondeTreina === 'gym' && currentTab === 'videos') {
      setCurrentTab('home');
    } else if (created.ondeTreina === 'home' && currentTab === 'workouts') {
      setCurrentTab('home');
    }
  };

  const handleDeleteProfile = (profileId) => {
    const updated = deleteProfile(profileId);
    setProfiles(updated);
    const newActive = getProfile();
    setProfileState(newActive || FALLBACK_TEMP_PROFILE);
    setHistoryState(newActive?.id ? getHistory(newActive.id) : []);
    triggerAutoSyncToGoogleDrive(300);
  };

  const handleSwitchProfile = (profileId) => {
    const switched = switchActiveProfile(profileId);
    setProfileState(switched);
    setProfiles(getProfilesList());
    setHistoryState(getHistory(switched.id)); // Alterna para o histórico próprio do utilizador
    if (switched.ondeTreina === 'gym' && currentTab === 'videos') {
      setCurrentTab('home');
    } else if (switched.ondeTreina === 'home' && currentTab === 'workouts') {
      setCurrentTab('home');
    }
  };

  const handleCompleteOnboarding = (newProfile) => {
    localStorage.setItem('fit_app_onboarding_completed', 'true');
    setHasCompletedOnboarding(true);
    handleUpdateProfile(newProfile);
    setHistoryState(getHistory(newProfile.id));
    setCurrentTab('home');
  };

  const onTabChange = (tabId) => {
    setCurrentTab(tabId);
  };

    return (
    <div className="h-[100dvh] w-full bg-sand-200/40 flex justify-center text-sand-500 font-sans overflow-hidden">
      <div className="w-full lg:max-w-5xl h-full bg-cream-100 relative flex flex-col justify-between shadow-none lg:shadow-2xl overflow-hidden pt-[max(0.75rem,env(safe-area-inset-top))]">
        {/* Splash Screen on app launch */}
        {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}

        {/* First-time Onboarding Quiz (for new users / clients) */}
        {!showSplash && !hasCompletedOnboarding && (
          <OnboardingQuiz onComplete={handleCompleteOnboarding} />
        )}

        {/* Dynamic Content Area */}
        <div className="flex-1 px-4 sm:px-5 md:px-8 pt-1 pb-3 overflow-y-auto min-h-0">
          {activeWorkout ? (
            <WorkoutDetailView
              workout={activeWorkout}
              onBack={() => setActiveWorkout(null)}
              onFinishWorkout={handleFinishWorkout}
              onOpenTimer={() => setIsTimerOpen(true)}
            />
          ) : (
            <>
              {currentTab === 'home' && (
                <HomeView
                  profile={profile}
                  workouts={workouts}
                  onStartWorkout={handleStartWorkout}
                  setTab={setCurrentTab}
                  history={history}
                  onLogActivity={handleLogManualActivity}
                  onOpenVideo={(video) => {
                    setSelectedVideoToOpen(video);
                    setCurrentTab('videos');
                  }}
                />
              )}

              {currentTab === 'workouts' && (
                <WorkoutsListView
                  workouts={workouts}
                  onStartWorkout={handleStartWorkout}
                  onAddWorkout={handleAddWorkout}
                  onUpdateWorkout={handleUpdateWorkout}
                  onDeleteWorkout={handleDeleteWorkout}
                  profile={profile}
                />
              )}

              {currentTab === 'videos' && (
                <VideosView
                  profile={profile}
                  onLogVideoWorkout={handleLogVideoWorkout}
                  history={history}
                  initialVideo={selectedVideoToOpen}
                  onClearInitialVideo={() => setSelectedVideoToOpen(null)}
                />
              )}

              {currentTab === 'coach' && (
                <AiCoachView profile={profile} workouts={workouts} history={history} />
              )}

              {currentTab === 'profile' && (
                <ProfileView
                  profile={profile}
                  profiles={profiles}
                  onUpdateProfile={handleUpdateProfile}
                  onCreateProfile={handleCreateProfile}
                  onSwitchProfile={handleSwitchProfile}
                  onDeleteProfile={handleDeleteProfile}
                  history={history}
                />
              )}
            </>
          )}
        </div>

        {/* Bottom Navigation (dynamically adapts based on user's ondeTreina) */}
        <Navbar
          currentTab={currentTab}
          setTab={onTabChange}
          isWorkoutActive={!!activeWorkout}
          ondeTreina={profile?.ondeTreina || 'both'}
        />

        {/* Rest Timer Modal */}
        <RestTimerModal
          isOpen={isTimerOpen}
          onClose={() => setIsTimerOpen(false)}
          initialSeconds={90}
        />

        {/* Pop-up automático quando a sessão Google precisa de ser renovada para sincronizar entre dispositivos */}
        {!showSplash && hasCompletedOnboarding && reauthAccount && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sand-600/60 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-roseGold-200 space-y-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto text-xl font-bold">
                ☁️
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-extrabold text-sand-600">
                  Sincronização em Pausa
                </h3>
                <p className="text-xs text-sand-400 leading-relaxed">
                  Confirma novamente o login da tua conta Google (
                  <span className="font-semibold text-sand-500">
                    {reauthAccount.email || reauthAccount.name}
                  </span>
                  ) para manteres os treinos atualizados entre telemóvel e tablet.
                </p>
              </div>

              {reauthError && (
                <p className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-xl p-2 font-medium">
                  {reauthError}
                </p>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={handleConfirmReauth}
                  disabled={isReauthing}
                  className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white text-xs font-bold shadow-md transition active:scale-[0.98] disabled:opacity-60"
                >
                  {isReauthing ? 'A ligar & sincronizar...' : 'Entrar com Google & Sincronizar'}
                </button>
                <button
                  type="button"
                  onClick={() => setReauthAccount(null)}
                  disabled={isReauthing}
                  className="w-full py-2 px-4 rounded-2xl text-xs font-semibold text-sand-400 hover:text-sand-600 transition"
                >
                  Mais tarde
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
