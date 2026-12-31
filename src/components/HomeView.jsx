import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Play,
  Calendar as CalendarIcon,
  Home as HomeIcon,
  Dumbbell,
  Clock,
  ArrowRight,
  Flame,
  Heart,
  CheckCircle2,
  Check,
  TrendingUp,
  Award,
  X,
  Plus,
} from 'lucide-react';
import { YOUTUBE_VIDEOS, CANAIS_FAVORITOS } from '../data/videoData';
import AddActivityModal from './AddActivityModal';
import { analyzeRecentFeedback, getFeedbackAdaptedStrategy } from '../services/feedbackAdvisor';
import { getMuscleIcon } from '../utils/muscleIcons';

const STORAGE_LIKED = 'rise_liked_videos';
function getLiked() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_LIKED) || '[]');
  } catch {
    return [];
  }
}

export default function HomeView({
  profile,
  workouts,
  onStartWorkout,
  setTab,
  history = [],
  onLogActivity,
  onOpenVideo,
}) {
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const userPref = profile?.ondeTreina || 'both';
  const [workoutMode, setWorkoutMode] = useState(() => (userPref === 'gym' ? 'gym' : 'home'));
  const [likedIds] = useState(() => getLiked());
  const [showTipModal, setShowTipModal] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalTargetDate, setModalTargetDate] = useState(() => new Date());
  const [isMonthModalOpen, setIsMonthModalOpen] = useState(false);
  const [monthCursor, setMonthCursor] = useState(() => new Date());
  const [monthSelectedDate, setMonthSelectedDate] = useState(() => new Date());

  const handleOpenAddModal = (date) => {
    setModalTargetDate(date || selectedDate || new Date());
    setIsAddModalOpen(true);
  };

  const handleOpenMonthModal = () => {
    setMonthCursor(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    setMonthSelectedDate(selectedDate);
    setIsMonthModalOpen(true);
  };

  // ── Monthly Calendar Grid Data ───────────────────────────────────────────
  const monthGridDays = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDayWeekday = new Date(year, month, 1).getDay(); // 0=Dom ... 6=Sáb
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const now = new Date();

    const cells = [];
    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push(null);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      const dayWorkouts = (history || []).filter((h) => {
        if (!h.data) return false;
        const hd = new Date(h.data);
        return (
          hd.getDate() === day &&
          hd.getMonth() === month &&
          hd.getFullYear() === year
        );
      });
      const isToday =
        day === now.getDate() &&
        month === now.getMonth() &&
        year === now.getFullYear();

      cells.push({
        date: d,
        dayNum: day,
        isToday,
        workouts: dayWorkouts,
        hasWorkout: dayWorkouts.length > 0,
      });
    }

    return cells;
  }, [monthCursor, history]);

  const monthSelectedDayWorkouts = useMemo(() => {
    return (history || []).filter((h) => {
      if (!h.data) return false;
      const hd = new Date(h.data);
      return (
        hd.getDate() === monthSelectedDate.getDate() &&
        hd.getMonth() === monthSelectedDate.getMonth() &&
        hd.getFullYear() === monthSelectedDate.getFullYear()
      );
    });
  }, [history, monthSelectedDate]);

  React.useEffect(() => {
    if (userPref === 'gym') setWorkoutMode('gym');
    else if (userPref === 'home') setWorkoutMode('home');
  }, [userPref]);

  // ── Calculate Current Week Days (Domingo a Sábado) ─────────────────────────
  const weekDays = useMemo(() => {
    const now = new Date();
    const currentDay = now.getDay(); // 0 is Sunday, 1 is Monday, ..., 6 is Saturday
    const sunday = new Date(now);
    sunday.setDate(now.getDate() - currentDay);

    const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const fullDayNames = [
      'Domingo',
      'Segunda-feira',
      'Terça-feira',
      'Quarta-feira',
      'Quinta-feira',
      'Sexta-feira',
      'Sábado'
    ];

    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + i);

      const isToday =
        d.getDate() === now.getDate() &&
        d.getMonth() === now.getMonth() &&
        d.getFullYear() === now.getFullYear();

      // All workouts logged on this specific calendar day
      const dayWorkouts = history.filter((h) => {
        if (!h.data) return false;
        const hd = new Date(h.data);
        return (
          hd.getDate() === d.getDate() &&
          hd.getMonth() === d.getMonth() &&
          hd.getFullYear() === d.getFullYear()
        );
      });

      return {
        date: d,
        dayName: dayNames[i],
        fullDayName: fullDayNames[i],
        dayNum: d.getDate(),
        isToday,
        workouts: dayWorkouts,
        hasWorkout: dayWorkouts.length > 0,
      };
    });
  }, [history]);

  // Selected day helper
  const selectedDayData = useMemo(() => {
    return weekDays.find(
      (d) =>
        d.date.getDate() === selectedDate.getDate() &&
        d.date.getMonth() === selectedDate.getMonth() &&
        d.date.getFullYear() === selectedDate.getFullYear()
    ) || weekDays[0];
  }, [weekDays, selectedDate]);

  const isTodaySelected = useMemo(() => {
    const today = new Date();
    return (
      selectedDate.getDate() === today.getDate() &&
      selectedDate.getMonth() === today.getMonth() &&
      selectedDate.getFullYear() === today.getFullYear()
    );
  }, [selectedDate]);

  // Workouts completed TODAY
  const todayWorkouts = useMemo(() => {
    return weekDays.find((d) => d.isToday)?.workouts || [];
  }, [weekDays]);

  const hasTrainedToday = todayWorkouts.length > 0;

  // All workouts completed this week
  const thisWeekWorkouts = useMemo(() => {
    return weekDays.flatMap((d) => d.workouts);
  }, [weekDays]);

  const completedThisWeek = weekDays.filter((d) => d.hasWorkout).length;
  const weeklyGoal = profile.diasSemanaAlvo || 4;

  const classifyWorkoutFocus = (w) => {
    if (!w) return 'fullbody';
    if (w.targetArea === 'quads' || w.targetArea === 'glutes' || w.targetArea === 'upper') {
      return w.targetArea;
    }
    const title = (w.treinoTitulo || '').toLowerCase();
    const id = (w.treinoId || '').toLowerCase();

    if (id === 'treino-1' || title.includes('quadríceps') || title.includes('leg day')) return 'quads';
    if (id === 'treino-2' || title.includes('glúteo') || title.includes('booty')) return 'glutes';
    if (id === 'treino-3' || title.includes('costas') || title.includes('ombros') || title.includes('superior') || title.includes('upper')) return 'upper';

    const videoMatch = YOUTUBE_VIDEOS.find((v) => v.id === id);
    if (videoMatch) {
      if (videoMatch.targetArea === 'quads') return 'quads';
      if (videoMatch.targetArea === 'glutes') return 'glutes';
      if (videoMatch.targetArea === 'upper') return 'upper';
      return 'fullbody';
    }

    if (title.includes('glúteo') || title.includes('glute') || title.includes('booty') || title.includes('bunda')) return 'glutes';
    if (title.includes('perna') || title.includes('quad') || title.includes('leg') || title.includes('lower body')) return 'quads';
    if (title.includes('superior') || title.includes('upper') || title.includes('arm') || title.includes('costas') || title.includes('braço')) return 'upper';
    return 'fullbody';
  };

  // Último foco concluído (para nunca sugerir glúteos logo a seguir a quadríceps ou vice-versa)
  const lastCompletedFocus = useMemo(() => {
    if (!history || history.length === 0) return null;
    const sorted = [...history].sort((a, b) => new Date(b.data || 0) - new Date(a.data || 0));
    return classifyWorkoutFocus(sorted[0]);
  }, [history]);

  // ── Body Balance Analysis (Treinar o Corpo Todo) ───────────────────────────
  const bodyBalance = useMemo(() => {
    let quads = 0;
    let glutes = 0;
    let upper = 0;
    let fullCore = 0;

    thisWeekWorkouts.forEach((w) => {
      const focus = classifyWorkoutFocus(w);
      if (focus === 'quads') quads += 1;
      else if (focus === 'glutes') glutes += 1;
      else if (focus === 'upper') upper += 1;
      else fullCore += 1;
    });

    return { quads, glutes, upper, fullCore };
  }, [thisWeekWorkouts]);

  // ── Smart Recommendation Strategy to Train the Whole Body ──────────────────
  const recommendationStrategy = useMemo(() => {
    const { quads, glutes, upper, fullCore } = bodyBalance;
    const now = new Date();
    const currentDay = now.getDay(); // 0 is Sunday, 1 is Monday, ..., 6 is Saturday
    const isWeekStart = currentDay === 0 || currentDay === 1; // Domingo ou Segunda
    const isWeekEnd = currentDay === 5 || currentDay === 6; // Sexta ou Sábado
    const todayTitles = todayWorkouts.map((w) => w.treinoTitulo).join(', ') || 'Treino';

    // Apenas considera a meta semanal concluída quando atingir o nº de treinos definido pelo utilizador (ex: 4, 5 ou 6)
    const isAllWorkoutsDone = completedThisWeek >= weeklyGoal;

    // Rule 1: No lower body yet -> prioritize Quads & Legs (or Upper if last session was lower body)
    if (quads === 0 && glutes === 0) {
      if ((lastCompletedFocus === 'quads' || lastCompletedFocus === 'glutes') && upper === 0) {
        return {
          focusArea: 'upper',
          targetLabel: hasTrainedToday ? 'Próxima Sessão: Superiores & Braços' : 'Superiores & Braços',
          motivo: hasTrainedToday
            ? `Treino de hoje já registado com sucesso! 🎉 Para não fazeres pernas e glúteos em sessões seguidas, na próxima sessão (amanhã) vamos intercalar com Superiores & Braços.`
            : 'Como o teu último treino foi de pernas/glúteos, hoje intercalamos com Superiores & Braços (Costas, Ombros & Braços) para dar descanso aos membros inferiores.',
          gymId: 'treino-3',
        };
      }
      return {
        focusArea: 'quads',
        targetLabel: hasTrainedToday ? 'Próxima Sessão: Quadríceps & Pernas' : 'Quadríceps & Pernas',
        motivo: hasTrainedToday
          ? `Treino de hoje já registado com sucesso! 🎉 O teu estímulo diário está concluído. Para a tua próxima sessão (amanhã), a recomendação do plano será Quadríceps & Pernas.`
          : isWeekStart
          ? 'Nova semana, novo foco! Começa a semana em grande com o teu estímulo principal em Quadríceps & Pernas.'
          : 'Estímulo prioritário da semana nas pernas e grandes grupos musculares com foco em hipertrofia.',
        gymId: 'treino-1',
      };
    }

    // Rule 2: Done Quads or Glutes, and Upper Body still pending -> ALWAYS interleave with Braços / Superiores before the next lower session!
    if ((quads > 0 || glutes > 0) && upper === 0) {
      const doneLowerLabel = quads > 0 ? 'Quadríceps' : 'Glúteos';
      return {
        focusArea: 'upper',
        targetLabel: hasTrainedToday ? 'Próxima Sessão: Superiores & Braços' : 'Superiores & Braços',
        motivo: hasTrainedToday
          ? `Treino de hoje concluído com sucesso! 🎉 Como já treinaste ${doneLowerLabel}, para não fazeres pernas e glúteos seguidos, na próxima sessão (amanhã) vamos intercalar com Superiores & Braços!`
          : `Já treinaste ${doneLowerLabel} esta semana! Para não fazeres glúteos e quadríceps seguidos, hoje intercalamos com Superiores & Braços (Costas, Ombros & Braços) enquanto as pernas recuperam.`,
        gymId: 'treino-3',
      };
    }

    // Rule 3: Upper already done, and one lower session missing -> if the very last session was lower, interleave Core/Full Body first
    if (upper > 0 && glutes === 0) {
      if (lastCompletedFocus === 'quads' && fullCore === 0) {
        return {
          focusArea: 'fullbody',
          targetLabel: hasTrainedToday ? 'Próxima Sessão: Core & Full Body' : 'Core & Full Body',
          motivo: hasTrainedToday
            ? `Treino de hoje concluído com sucesso! 🎉 Para não fazeres Glúteos logo a seguir a Quadríceps, na próxima sessão (amanhã) intercalamos com Core & Full Body.`
            : 'Como o teu último treino foi Quadríceps, intercalamos hoje com Core & Full Body antes de avançarmos para Glúteos & Posterior.',
          gymId: 'treino-4',
        };
      }
      return {
        focusArea: 'glutes',
        targetLabel: hasTrainedToday ? 'Próxima Sessão: Glúteos & Posterior' : 'Glúteos & Posterior',
        motivo: hasTrainedToday
          ? `Treino de hoje já registado com sucesso! 🎉 Já intercalaste com superiores — para a tua próxima sessão (amanhã), o foco ideal será Glúteos & Posterior (Hip Thrust, RDL e Back Extension).`
          : 'Já recuperaste os membros inferiores com Superiores! O foco ideal agora é Glúteos & Posterior (Hip Thrust, RDL e Back Extension).',
        gymId: 'treino-2',
      };
    }

    if (upper > 0 && quads === 0) {
      if (lastCompletedFocus === 'glutes' && fullCore === 0) {
        return {
          focusArea: 'fullbody',
          targetLabel: hasTrainedToday ? 'Próxima Sessão: Core & Full Body' : 'Core & Full Body',
          motivo: hasTrainedToday
            ? `Treino de hoje concluído com sucesso! 🎉 Para não fazeres Quadríceps logo a seguir a Glúteos, na próxima sessão (amanhã) intercalamos com Core & Full Body.`
            : 'Como o teu último treino foi Glúteos, intercalamos hoje com Core & Full Body antes de avançarmos para Quadríceps & Pernas.',
          gymId: 'treino-4',
        };
      }
      return {
        focusArea: 'quads',
        targetLabel: hasTrainedToday ? 'Próxima Sessão: Quadríceps & Pernas' : 'Quadríceps & Pernas',
        motivo: hasTrainedToday
          ? `Treino de hoje já registado com sucesso! 🎉 Já intercalaste com superiores — para a tua próxima sessão (amanhã), o foco ideal será Quadríceps & Pernas (Leg Press e agachamento).`
          : 'Já recuperaste os membros inferiores com Superiores! O foco ideal agora é Quadríceps & Pernas (Leg Press e agachamento).',
        gymId: 'treino-1',
      };
    }

    // Rule 5: Weekly target reached (e.g. 4/4, 5/5, 6/6)
    if (isAllWorkoutsDone) {
      return {
        focusArea: 'mobility',
        targetLabel: 'Meta Semanal 100% Concluída! 🏆',
        motivo: hasTrainedToday
          ? `Meta da semana cumprida (${completedThisWeek}/${weeklyGoal} treinos)! 🏆 Parabéns! Atingiste o teu objetivo semanal — agora o foco é descanso merecido, hidratação e sono reparador.`
          : `Meta semanal concluída (${completedThisWeek}/${weeklyGoal} treinos) com chave de ouro! 🏆 A sugestão agora é descanso merecido ou uma sessão relaxante de mobilidade e alongamento.`,
        gymId: null,
        isAllWorkoutsDone: true,
      };
    }

    // Rule 6A: Missing Full/Core -> prioritize Full Body / Core
    if (fullCore === 0) {
      return {
        focusArea: 'fullbody',
        targetLabel: hasTrainedToday ? 'Próxima Sessão: Core & Full Body' : 'Core & Full Body',
        motivo: hasTrainedToday
          ? `Treino de hoje concluído com sucesso! 🎉 Já trabalhaste pernas, glúteos e superiores. Para completar os 4 grupos da semana na próxima sessão (amanhã), o foco será Core & Full Body!`
          : 'Excelente! Já trabalhaste pernas, glúteos e superiores esta semana. Para treinares o corpo todo em equilíbrio, o foco ideal de hoje é Core & Full Body!',
        gymId: 'treino-4',
      };
    }

    // Rule 6B: All 4 groups covered at least once, but weeklyGoal (e.g. 5 or 6) not reached yet -> rotate without back-to-back lower body
    if (lastCompletedFocus === 'quads' || lastCompletedFocus === 'glutes') {
      return {
        focusArea: 'upper',
        targetLabel: hasTrainedToday ? 'Próxima Sessão: 2º Foco em Superiores & Braços' : '2º Estímulo em Superiores & Braços',
        motivo: hasTrainedToday
          ? `Treino de hoje concluído! 🎉 Para o teu próximo treino (${completedThisWeek}/${weeklyGoal} da meta), intercalamos com Superiores & Braços para não sobrecarregar as pernas.`
          : `Já cobriste todos os grupos musculares esta semana (${completedThisWeek}/${weeklyGoal} treinos)! Como o último treino foi de pernas/glúteos, hoje intercalamos com Superiores & Braços.`,
        gymId: 'treino-3',
      };
    }

    if (glutes <= quads && glutes <= upper) {
      return {
        focusArea: 'glutes',
        targetLabel: hasTrainedToday ? 'Próxima Sessão: 2º Foco em Glúteos' : '2º Estímulo em Glúteos & Posterior',
        motivo: hasTrainedToday
          ? `Treino de hoje concluído! 🎉 Já cobriste todos os grupos musculares esta semana. Para o teu próximo treino (${completedThisWeek}/${weeklyGoal} da meta), sugerimos um 2º estímulo em Glúteos & Posterior.`
          : `Já cobriste todos os grupos musculares esta semana (${completedThisWeek}/${weeklyGoal} treinos)! Para continuares a evoluir rumo à tua meta semanal, sugerimos um 2º estímulo em Glúteos & Posterior.`,
        gymId: 'treino-2',
      };
    }

    if (upper <= quads && upper <= glutes) {
      return {
        focusArea: 'upper',
        targetLabel: hasTrainedToday ? 'Próxima Sessão: 2º Foco em Superiores & Braços' : '2º Estímulo em Superiores & Braços',
        motivo: hasTrainedToday
          ? `Treino de hoje concluído! 🎉 Para o teu próximo treino (${completedThisWeek}/${weeklyGoal} da meta), sugerimos equilibrar com um 2º estímulo em Superiores & Braços.`
          : `Já cobriste todos os grupos musculares esta semana (${completedThisWeek}/${weeklyGoal} treinos)! Para manteres o equilíbrio corporal até à meta semanal, sugerimos hoje Superiores & Braços.`,
        gymId: 'treino-3',
      };
    }

    return {
      focusArea: 'quads',
      targetLabel: hasTrainedToday ? 'Próxima Sessão: 2º Foco em Quadríceps' : '2º Estímulo em Quadríceps & Pernas',
      motivo: hasTrainedToday
        ? `Treino de hoje concluído! 🎉 Para o teu próximo treino (${completedThisWeek}/${weeklyGoal} da meta), sugerimos um 2º estímulo em Quadríceps & Pernas.`
        : `Já cobriste todos os grupos musculares esta semana (${completedThisWeek}/${weeklyGoal} treinos)! Para continuares rumo à tua meta semanal, sugerimos hoje Quadríceps & Pernas.`,
      gymId: 'treino-1',
    };
  }, [bodyBalance, hasTrainedToday, todayWorkouts, completedThisWeek, weeklyGoal, lastCompletedFocus]);

  // ── Previsão de Treino Sugerido por Dia da Semana (Domingo a Sábado) ────────
  const suggestedWorkoutByDayIndex = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    let q = bodyBalance.quads;
    let g = bodyBalance.glutes;
    let u = bodyBalance.upper;
    let fc = bodyBalance.fullCore;
    let total = completedThisWeek;
    let lastFocus = lastCompletedFocus;

    const focusMeta = {
      quads: { emoji: '🦵', label: 'Quadríceps & Pernas', detail: 'Foco em pernas e força base' },
      glutes: { emoji: '🍑', label: 'Glúteos & Posterior', detail: 'Foco em cadeia posterior e glúteos' },
      upper: { emoji: '💪', label: 'Superiores & Braços', detail: 'Costas, ombros, braços e postura' },
      fullbody: { emoji: '⚡', label: 'Core & Full Body', detail: 'Estabilidade, core e corpo todo' },
    };

    return weekDays.map((d) => {
      const dStart = new Date(d.date);
      dStart.setHours(0, 0, 0, 0);
      if (d.hasWorkout || dStart < todayStart) return null;

      if (total >= weeklyGoal) {
        return {
          emoji: '🛌',
          label: 'Descanso ou Mobilidade Suave',
          detail: `Meta semanal (${weeklyGoal}/${weeklyGoal}) atingida!`,
          isRest: true,
        };
      }

      let pick = 'quads';
      if (q === 0 && g === 0) {
        pick = (lastFocus === 'quads' || lastFocus === 'glutes') && u === 0 ? 'upper' : 'quads';
      } else if ((q > 0 || g > 0) && u === 0) {
        pick = 'upper';
      } else if (u > 0 && g === 0) {
        pick = lastFocus === 'quads' && fc === 0 ? 'fullbody' : 'glutes';
      } else if (u > 0 && q === 0) {
        pick = lastFocus === 'glutes' && fc === 0 ? 'fullbody' : 'quads';
      } else if (fc === 0) {
        pick = 'fullbody';
      } else if (lastFocus === 'quads' || lastFocus === 'glutes') {
        pick = 'upper';
      } else if (g <= q && g <= u) {
        pick = 'glutes';
      } else if (u <= q && u <= g) {
        pick = 'upper';
      } else {
        pick = 'quads';
      }

      total += 1;
      lastFocus = pick;
      if (pick === 'quads') q += 1;
      else if (pick === 'glutes') g += 1;
      else if (pick === 'upper') u += 1;
      else fc += 1;

      return { ...focusMeta[pick], focusArea: pick, isRest: false };
    });
  }, [weekDays, bodyBalance, completedThisWeek, weeklyGoal, lastCompletedFocus]);

  const selectedDayIndex = useMemo(() => {
    const idx = weekDays.findIndex(
      (d) =>
        d.date.getDate() === selectedDate.getDate() &&
        d.date.getMonth() === selectedDate.getMonth() &&
        d.date.getFullYear() === selectedDate.getFullYear()
    );
    return idx >= 0 ? idx : 0;
  }, [weekDays, selectedDate]);

  const selectedDaySuggestion = suggestedWorkoutByDayIndex[selectedDayIndex] || null;

  // ── Análise Inteligente do Feedback Recente ──────────────────────────────
  const feedbackAnalysis = useMemo(() => {
    return analyzeRecentFeedback(history);
  }, [history]);

  // ── Estratégia Adaptada (Equilíbrio Semanal + Impacto do Feedback + Treino de Hoje) ──────
  const activeStrategy = useMemo(() => {
    return getFeedbackAdaptedStrategy(
      recommendationStrategy,
      feedbackAnalysis,
      hasTrainedToday,
      todayWorkouts
    );
  }, [recommendationStrategy, feedbackAnalysis, hasTrainedToday, todayWorkouts]);

  // ── Recommended Gym Workout ───────────────────────────────────────────────
  const recommendedGymWorkout = useMemo(() => {
    const match = workouts.find((w) => w.id === activeStrategy.gymId);
    return match || workouts[0];
  }, [workouts, activeStrategy]);

  // ── Vídeo de Alongamento Pós-Treino Adaptado ao Grupo Muscular Realmente Treinado ────
  const postWorkoutStretchVideo = useMemo(() => {
    const stretchVideos = YOUTUBE_VIDEOS.filter((v) => v.categoria === 'Mobilidade');
    if (stretchVideos.length === 0) return YOUTUBE_VIDEOS[0];

    if (!todayWorkouts || todayWorkouts.length === 0) {
      return stretchVideos.find((v) => v.stretchTarget === 'fullbody') || stretchVideos[0];
    }

    // Garantir que analisamos o treino MAIS RECENTE de hoje (não o sugerido pela app!)
    const sortedToday = [...todayWorkouts].sort(
      (a, b) => new Date(b.data || b.date || 0) - new Date(a.data || a.date || 0)
    );
    const lastToday = sortedToday[0];
    const exercisesText = Array.isArray(lastToday?.exerciciosFeitos)
      ? lastToday.exerciciosFeitos.join(' ')
      : '';
    const combinedText = `${lastToday?.treinoTitulo || ''} ${lastToday?.foco || ''} ${lastToday?.categoria || ''} ${lastToday?.tipo || ''} ${exercisesText}`.toLowerCase();
    const detectedFocus = classifyWorkoutFocus(lastToday);

    let desiredStretch = 'fullbody';
    if (
      detectedFocus === 'quads' ||
      detectedFocus === 'glutes' ||
      lastToday?.targetArea === 'quads' ||
      lastToday?.targetArea === 'glutes' ||
      combinedText.includes('quad') ||
      combinedText.includes('perna') ||
      combinedText.includes('glúteo') ||
      combinedText.includes('glute') ||
      combinedText.includes('booty') ||
      combinedText.includes('lower') ||
      combinedText.includes('leg') ||
      combinedText.includes('hip thrust') ||
      combinedText.includes('rdl') ||
      combinedText.includes('squat') ||
      combinedText.includes('caminhada') ||
      combinedText.includes('corrida') ||
      combinedText.includes('spinning') ||
      combinedText.includes('elíptica') ||
      combinedText.includes('eliptica') ||
      combinedText.includes('escadas')
    ) {
      desiredStretch = 'lower';
    } else if (
      detectedFocus === 'upper' ||
      lastToday?.targetArea === 'upper' ||
      combinedText.includes('superior') ||
      combinedText.includes('upper') ||
      combinedText.includes('costas') ||
      combinedText.includes('ombro') ||
      combinedText.includes('braço') ||
      combinedText.includes('arm') ||
      combinedText.includes('back') ||
      combinedText.includes('peito') ||
      combinedText.includes('bícep') ||
      combinedText.includes('trícep') ||
      combinedText.includes('bicep') ||
      combinedText.includes('tricep') ||
      combinedText.includes('remo')
    ) {
      desiredStretch = 'upper';
    }

    // Se o treino de hoje foi explicitamente Full Body / Core / Pilates, manter alongamento de corpo todo
    if (
      lastToday?.targetArea === 'fullbody' ||
      lastToday?.targetArea === 'fullCore' ||
      combinedText.includes('full body') ||
      combinedText.includes('corpo todo') ||
      combinedText.includes('pilates')
    ) {
      desiredStretch = 'fullbody';
    }

    return (
      stretchVideos.find((v) => v.stretchTarget === desiredStretch) ||
      stretchVideos.find((v) => v.stretchTarget === 'fullbody') ||
      stretchVideos[0]
    );
  }, [todayWorkouts]);

  // ── Recommended Home Video (Smart matching level, favorites, targetArea & feedback) ──
  const recommendedHomeVideo = useMemo(() => {
    if (hasTrainedToday && postWorkoutStretchVideo) {
      return postWorkoutStretchVideo;
    }

    const target = activeStrategy.focusArea;
    const favChannelNames = CANAIS_FAVORITOS.map((c) => c.nome.toLowerCase());
    const nivelLower = (profile?.nivel || 'Intermédio').toLowerCase();
    const isBeginner = nivelLower.includes('inici');
    const isAdvanced = nivelLower.includes('avan');
    const isIntermediate = !isBeginner && !isAdvanced;

    const userAge = profile?.idade ? Number(profile.idade) : 30;
    const preferLowImpact = (userAge >= 50 && !isAdvanced) || userAge >= 60;

    const isHighImpactVideo = (v) => {
      const text = `${v.titulo || ''} ${v.descricao || ''} ${v.foco || ''}`.toLowerCase();
      if (text.includes('no jumping') || text.includes('low impact') || text.includes('sem impacto')) {
        return false;
      }
      return (
        v.categoria === 'Alta Intensidade' ||
        text.includes('hiit') ||
        text.includes('hyrox') ||
        text.includes('jump') ||
        text.includes('plyo') ||
        text.includes('tabata') ||
        text.includes('explosiv')
      );
    };

    // Excluir vídeos com avaliação baixa (<= 2 estrelas) no histórico do utilizador
    const lowRatedIds = (history || [])
      .filter((h) => (h.tipo === 'video' || h.treinoId) && Number(h.rating) <= 2)
      .map((h) => h.treinoId);

    // Vídeos já feitos recentemente (para evitar repetir sempre os mesmos!)
    const recentDoneIds = new Set(
      (history || [])
        .slice(0, 12)
        .flatMap((h) => [h.treinoId, h.youtubeId].filter(Boolean))
    );

    // Se o utilizador reportou dor/fadiga ou tem >= 50 anos (não avançado), evitar impacto elevado na recomendação
    const areaPool = YOUTUBE_VIDEOS.filter((v) => {
      if (lowRatedIds.includes(v.id)) return false;
      if ((preferLowImpact || feedbackAnalysis?.hasPainOrDiscomfort) && isHighImpactVideo(v)) {
        return false;
      }
      if (feedbackAnalysis?.hasPainOrDiscomfort) {
        return v.categoria === 'Mobilidade' || v.categoria === 'Pilates' || v.targetArea === target;
      }
      return v.targetArea === target;
    });

    const safePool = YOUTUBE_VIDEOS.filter(
      (v) => !lowRatedIds.includes(v.id) && (!(preferLowImpact || feedbackAnalysis?.hasPainOrDiscomfort) || !isHighImpactVideo(v))
    );
    const basePool = areaPool.length > 0 ? areaPool : (safePool.length > 0 ? safePool : YOUTUBE_VIDEOS.filter((v) => !lowRatedIds.includes(v.id)));

    // Priorizar vídeos NOVOS (ainda não feitos recentemente) para não estar sempre a repetir os mesmos
    const freshPool = basePool.filter((v) => !recentDoneIds.has(v.id) && !recentDoneIds.has(v.youtubeId));
    const pool = freshPool.length > 0 ? freshPool : basePool;

    // 1. First choice: Liked video matching targetArea and appropriate level
    const likedMatch = pool.find((v) => {
      if (!likedIds.includes(v.id)) return false;
      if (isBeginner) return (v.intensidade || 0) <= 3;
      if (isAdvanced) return (v.intensidade || 0) >= 4;
      return (v.intensidade || 0) >= 3 && (v.intensidade || 0) <= 4;
    });
    if (likedMatch) return likedMatch;

    // 2. Level-specific curated match inside the target area
    if (isBeginner) {
      const beginnerMatch = pool.find((v) => (v.intensidade || 0) <= 3);
      if (beginnerMatch) return beginnerMatch;
    } else if (isIntermediate) {
      // Para Intermédio: Intensidade 3 a 4 (NUNCA nível 5 / Hyrox!)
      const intermediateMatch = pool.find(
        (v) => (v.intensidade || 0) >= 3 && (v.intensidade || 0) <= 4
      );
      if (intermediateMatch) return intermediateMatch;
    } else if (isAdvanced) {
      const advancedMatch = pool.find((v) => (v.intensidade || 0) >= 4);
      if (advancedMatch) return advancedMatch;
    }

    // 3. Favorite channels match with level filter
    const favMatch = pool.find((v) => {
      if (!favChannelNames.includes(v.canal.toLowerCase())) return false;
      if (isBeginner) return (v.intensidade || 0) <= 3;
      if (isIntermediate) return (v.intensidade || 0) <= 4;
      return true;
    });
    if (favMatch) return favMatch;

    // 4. Safe fallback guaranteeing level compatibility
    if (isBeginner) {
      return pool.find((v) => (v.intensidade || 0) <= 3) || YOUTUBE_VIDEOS[1];
    }
    if (isIntermediate) {
      return (
        pool.find((v) => (v.intensidade || 0) === 4 && v.categoria !== 'Alta Intensidade') ||
        pool.find((v) => (v.intensidade || 0) === 4) ||
        YOUTUBE_VIDEOS[1]
      );
    }
    return pool[0] || YOUTUBE_VIDEOS[0];
  }, [activeStrategy, likedIds, profile?.nivel, profile?.idade, history, feedbackAnalysis, hasTrainedToday, postWorkoutStretchVideo]);

  // ── Dica Dinâmica do AI Coach (Adaptada ao Vídeo Sugerido, Pesos e Feedback) ───
  const currentAiTip = useMemo(() => {
    if (hasTrainedToday) {
      const todayNames = todayWorkouts.map((w) => w.treinoTitulo).join(', ') || 'Treino';
      return `Missão cumprida por hoje com ${todayNames}! 🎉 O teu estímulo muscular já está garantido. Para hoje, o segredo é beber água, alimentar bem os músculos com boa proteína e dormir 7 a 8 horas. É no descanso que a hipertrofia realmente acontece!`;
    }

    // Prefixo dinâmico se houver feedback recente
    let feedbackPrefix = '';
    if (feedbackAnalysis && (feedbackAnalysis.rawFeedback || feedbackAnalysis.tags.length > 0)) {
      if (feedbackAnalysis.hasPainOrDiscomfort) {
        feedbackPrefix = `💡 Adaptado ao teu registo em ${feedbackAnalysis.treinoTitulo}: Hoje preservamos as tuas articulações com movimento seguro e regenerativo. `;
      } else if (feedbackAnalysis.isFatigueOrHeavy) {
        feedbackPrefix = `💡 Tendo em conta o esforço elevado em ${feedbackAnalysis.treinoTitulo}: Garante descanso entre séries e boa hidratação. `;
      } else if (feedbackAnalysis.isHighEnergy) {
        feedbackPrefix = `💡 Embalada pelo ótimo treino em ${feedbackAnalysis.treinoTitulo}: Mantém a consistência no ponto! `;
      }
    }

    if (workoutMode === 'home') {
      if (!recommendedHomeVideo) {
        return feedbackPrefix + 'Para hipertrofia e definição em casa, foca-te em controlar a fase excêntrica (3 segundos a descer). O tempo sob tensão ativa as fibras musculares com o dobro da eficácia!';
      }

      const titleLower = (recommendedHomeVideo.titulo || '').toLowerCase();
      const descLower = (recommendedHomeVideo.descricao || '').toLowerCase();
      const hasWeights =
        titleLower.includes('weight') ||
        titleLower.includes('dumbbell') ||
        titleLower.includes('haltere') ||
        titleLower.includes('db ') ||
        titleLower.includes('com pesos') ||
        descLower.includes('haltere') ||
        descLower.includes('pesos') ||
        descLower.includes('dumbbells');

      const isHighIntensity =
        recommendedHomeVideo.categoria === 'Alta Intensidade' ||
        titleLower.includes('hyrox') ||
        titleLower.includes('hiit') ||
        titleLower.includes('tabata') ||
        titleLower.includes('cardio');

      const isGlutes =
        recommendedHomeVideo.categoria === 'Glúteos' ||
        titleLower.includes('glute') ||
        titleLower.includes('booty') ||
        titleLower.includes('bunda');

      const isPilates =
        recommendedHomeVideo.categoria === 'Pilates' ||
        titleLower.includes('pilates');

      const isMobility =
        recommendedHomeVideo.categoria === 'Mobilidade' ||
        titleLower.includes('stretch') ||
        titleLower.includes('mobility') ||
        titleLower.includes('alongamento');

      // 1. Treino com pesos / halteres em casa
      if (hasWeights) {
        if (isGlutes) {
          return feedbackPrefix + 'Para hipertrofia e definição dos glúteos com pesos, foca-te em controlar a fase excêntrica (3 segundos a descer). O tempo sob tensão ativa as fibras musculares profundas com o dobro da eficácia!';
        }
        return feedbackPrefix + 'Para hipertrofia e definição em casa com halteres, foca-te em controlar a fase excêntrica (3 segundos a descer o haltere). O tempo sob tensão ativa as fibras musculares profundas com o dobro da eficácia!';
      }

      // 2. Alta Intensidade / Cardio / Hyrox (sem pesos ou peso corporal)
      if (isHighIntensity) {
        return feedbackPrefix + 'Sessão de alta intensidade e ritmo cardíaco elevado! O segredo é gerir a energia: mantém uma respiração constante pelo nariz nos blocos intensos e bebe pequenos goles de água nos intervalos.';
      }

      // 3. Glúteos sem pesos (peso corporal / bandas)
      if (isGlutes) {
        return feedbackPrefix + 'Treino de glúteos focado em ativação profunda e tempo sob tensão! Pensa na ligação mente-músculo: aperta bem o glúteo no pico do movimento sem balançar o tronco.';
      }

      // 4. Pilates / Core
      if (isPilates) {
        return feedbackPrefix + 'Nesta sessão de Pilates, o foco é a estabilidade profunda do core e o controlo respiratório. Expira ao fazer o maior esforço e mantém os ombros relaxados para evitar tensão no pescoço.';
      }

      // 5. Mobilidade e Recuperação
      if (isMobility) {
        return feedbackPrefix + 'Momento de regeneração ativa! Respira profundamente e nunca forces até à dor. Libertar as tensões nas ancas e pernas vai aumentar a tua força e amplitude nos próximos treinos.';
      }

      return feedbackPrefix + 'Controla o ritmo de cada movimento e mantém o core ligeiramente ativo. A técnica e a consistência trazem resultados visíveis com total segurança!';
    }

    // ── Dicas para Treinos de Ginásio (Gym Mode) ──
    const gymId = recommendedGymWorkout?.id;
    if (gymId === 'treino-1') {
      return feedbackPrefix + 'Foco em Quadríceps e Adutores! No Leg Press e no Seated Hip Adductor, empurra e aperta com controlo total da descida. Lembra-te de apontar as cargas de hoje para acompanhar a tua evolução!';
    }
    if (gymId === 'treino-2') {
      return feedbackPrefix + 'Dia de Glúteos & Posterior! No Hip Thrust, Romanian Deadlift (RDL) e Back Extension, foca-te na extensão completa da anca sem arquear a lombar. Ajustar as cargas série a série garante o estímulo ideal.';
    }
    if (gymId === 'treino-3') {
      return feedbackPrefix + 'Foco em Superiores e Postura! Nas remadas e puxadas, pensa em "puxar com os cotovelos" para sentires as costas e os dorsais. Mantém o peito aberto e os ombros afastados das orelhas!';
    }
    if (gymId === 'treino-4') {
      return feedbackPrefix + 'Foco em Core e Definição Abdominal! No Ab Crunch no Banco Inclinado com peso (5 kg / 10 kg) e no Rollout, não uses o balanço do corpo. Concentra a força no abdómen profundo e controla a respiração a cada repetição!';
    }

    return feedbackPrefix + 'No ginásio, a consistência de cargas e o registo de cada série fazem toda a magia. Mantém a técnica impecável e desafia-te!';
  }, [workoutMode, recommendedHomeVideo, recommendedGymWorkout, feedbackAnalysis, hasTrainedToday, todayWorkouts]);

  return (
    <div className="space-y-5 pb-24">
      {/* Header Greeting */}
      <div className="pt-2 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#ECA1B8] via-[#DF86A3] to-[#CF6E8E] p-2 flex items-center justify-center shadow-md shadow-roseGold-500/20 flex-shrink-0">
            <img
              src="/logo-white.png"
              alt="Rise Logo"
              className="w-full h-full object-contain drop-shadow-sm"
            />
          </div>
          <div>
            <span className="text-xs font-bold tracking-wider uppercase text-roseGold-500 block">
              Rise • AI Coach
            </span>
            <h1 className="text-xl font-extrabold text-sand-500 tracking-tight leading-tight">
              Olá, {profile.nome} ✨
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenMonthModal}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-white hover:bg-cream-100 border border-sand-200 text-xs shadow-soft flex-shrink-0 transition active:scale-95"
          title="Ver Calendário do Mês"
        >
          <CalendarIcon className="w-3.5 h-3.5 text-roseGold-500" />
          <span className="font-bold text-sand-500">
            {selectedDate.toLocaleDateString('pt-PT', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            })}
          </span>
        </button>
      </div>

      {/* ── META SEMANAL & CALENDÁRIO COM HISTÓRICO ── */}
      <div className="bg-white rounded-3xl p-4 shadow-soft border border-sand-100 space-y-3.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-roseGold-500" />
            <span className="text-xs font-bold uppercase tracking-wider text-sand-500">
              Meta Semanal
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold font-mono px-2.5 py-0.5 rounded-full bg-cream-200 text-roseGold-600 border border-cream-300">
              {completedThisWeek}/{weeklyGoal} treinos
            </span>
            <button
              type="button"
              onClick={handleOpenMonthModal}
              className="p-1.5 rounded-xl bg-cream-100 hover:bg-roseGold-50 text-sand-500 hover:text-roseGold-600 border border-sand-200 transition active:scale-95"
              title="Abrir Calendário Mensal"
              aria-label="Abrir Calendário Mensal"
            >
              <CalendarIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 7 Days Strip in Warm Beige & Rose Gold */}
        <div className="grid grid-cols-7 gap-1.5">
          {weekDays.map((d, idx) => {
            const isSel =
              d.date.getDate() === selectedDate.getDate() &&
              d.date.getMonth() === selectedDate.getMonth() &&
              d.date.getFullYear() === selectedDate.getFullYear();

            return (
              <button
                key={idx}
                onClick={() => setSelectedDate(d.date)}
                className={`relative flex flex-col items-center justify-center py-2.5 rounded-2xl transition-all duration-200 ${
                  isSel
                    ? 'bg-roseGold-400 text-white shadow-md shadow-roseGold-200 scale-105 font-bold'
                    : 'bg-cream-50 text-sand-400 hover:bg-cream-200 border border-sand-100'
                }`}
              >
                <span className={`text-xs tracking-tight uppercase ${isSel ? 'text-white' : 'text-sand-400'}`}>
                  {d.dayName}
                </span>
                <span className="text-sm font-extrabold mt-0.5 font-mono">
                  {d.dayNum}
                </span>

                {/* Status Dot / Check / Add indicator */}
                <div className="mt-1 flex items-center justify-center h-2">
                  {d.hasWorkout ? (
                    <div className={`w-2 h-2 rounded-full ${isSel ? 'bg-white' : 'bg-emerald-500'}`} />
                  ) : isSel ? (
                    <span className="text-[10px] font-extrabold text-white leading-none">+</span>
                  ) : d.isToday ? (
                    <span className={`w-1.5 h-1.5 rounded-full animate-ping bg-roseGold-400`} />
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>

        {/* Workouts Completed on Selected Date */}
        <div className="pt-2 border-t border-sand-100">
          <div className="px-1 mb-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-sand-400 block">
              {selectedDayData.isToday
                ? `Treinos de Hoje (${selectedDayData.fullDayName})`
                : `Treinos de ${selectedDayData.fullDayName} (${selectedDayData.dayNum})`}
            </span>
          </div>

          {selectedDayData.workouts.length > 0 ? (
            <div className="space-y-1.5">
              {selectedDayData.workouts.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2.5 rounded-2xl bg-cream-50 border border-sand-200 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                    <div>
                      <span className="font-bold text-sand-500 block leading-tight">
                        {w.treinoTitulo || 'Treino Concluído'}
                      </span>
                      <span className="text-xs text-sand-400">
                        {w.tipo || 'Ginásio'} • {w.duracaoMinutos || 45} min
                        {w.distanciaKm ? ` • ${w.distanciaKm} km` : ''}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    Feito ✓
                  </span>
                </div>
              ))}
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => handleOpenAddModal(selectedDayData.date)}
                  className="text-[11px] font-bold text-roseGold-600 hover:text-roseGold-700 transition"
                >
                  + Registar outro treino neste dia
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-cream-50/70 border border-dashed border-sand-300/80 text-center space-y-2.5">
              {selectedDaySuggestion && (
                <div
                  className={`p-2.5 rounded-2xl border text-left flex items-center gap-2.5 ${
                    selectedDaySuggestion.isRest
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-roseGold-50/80 border-roseGold-200'
                  }`}
                >
                  <span className="text-lg shrink-0">{selectedDaySuggestion.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-roseGold-600 block">
                      {selectedDayData.isToday
                        ? 'Sugestão para Hoje'
                        : `Treino Sugerido (${selectedDayData.fullDayName})`}
                    </span>
                    <span className="text-xs font-extrabold text-sand-600 block truncate">
                      {selectedDaySuggestion.label}
                    </span>
                    <span className="text-[11px] text-sand-400 block truncate">
                      {selectedDaySuggestion.detail}
                    </span>
                  </div>
                </div>
              )}

              <span className="text-xs text-sand-400 block">
                {selectedDayData.isToday
                  ? 'Ainda não registaste nenhum treino hoje.'
                  : `Sem registo de treino em ${selectedDayData.fullDayName.toLowerCase()} (${selectedDayData.dayNum}).`}
              </span>
              <button
                type="button"
                onClick={() => handleOpenAddModal(selectedDayData.date)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-roseGold-400 to-roseGold-500 text-white text-xs font-bold shadow-sm shadow-roseGold-200/50 hover:opacity-95 active:scale-95 transition"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>Registar Treino / Atividade</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── EQUILÍBRIO CORPORAL DA SEMANA (CORPO TODO) ── */}
      <div className="bg-white rounded-3xl p-4 shadow-soft border border-sand-100 space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <Award className="w-4 h-4 text-roseGold-500" />
            <span className="text-xs font-bold uppercase tracking-wider text-sand-500">
              Equilíbrio Corporal da Semana
            </span>
          </div>
          <span className="text-xs font-bold text-roseGold-600 bg-roseGold-50 px-2 py-0.5 rounded-full border border-roseGold-200">
            Corpo Todo
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 pt-1">
          {/* Quads */}
          <div
            className={`p-2.5 rounded-2xl border text-center transition ${
              bodyBalance.quads > 0
                ? 'bg-cream-100 border-roseGold-300'
                : 'bg-cream-50 border-sand-200 opacity-70'
            }`}
          >
            <span className="text-sm">🦵</span>
            <span className="text-xs font-bold text-sand-500 block mt-0.5">Quads</span>
            <span
              className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full inline-block mt-1 ${
                bodyBalance.quads > 0
                  ? 'bg-roseGold-400 text-white'
                  : 'bg-sand-200 text-sand-500'
              }`}
            >
              {bodyBalance.quads}x
            </span>
          </div>

          {/* Glutes */}
          <div
            className={`p-2.5 rounded-2xl border text-center transition ${
              bodyBalance.glutes > 0
                ? 'bg-cream-100 border-roseGold-300'
                : 'bg-cream-50 border-sand-200 opacity-70'
            }`}
          >
            <span className="text-sm">🍑</span>
            <span className="text-xs font-bold text-sand-500 block mt-0.5">Glúteos</span>
            <span
              className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full inline-block mt-1 ${
                bodyBalance.glutes > 0
                  ? 'bg-roseGold-400 text-white'
                  : 'bg-sand-200 text-sand-500'
              }`}
            >
              {bodyBalance.glutes}x
            </span>
          </div>

          {/* Upper Body */}
          <div
            className={`p-2.5 rounded-2xl border text-center transition ${
              bodyBalance.upper > 0
                ? 'bg-cream-100 border-roseGold-300'
                : 'bg-cream-50 border-sand-200 opacity-70'
            }`}
          >
            <span className="text-sm">💪</span>
            <span className="text-xs font-bold text-sand-500 block mt-0.5">Superiores</span>
            <span
              className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full inline-block mt-1 ${
                bodyBalance.upper > 0
                  ? 'bg-roseGold-400 text-white'
                  : 'bg-sand-200 text-sand-500'
              }`}
            >
              {bodyBalance.upper}x
            </span>
          </div>

          {/* Full / Core */}
          <div
            className={`p-2.5 rounded-2xl border text-center transition ${
              bodyBalance.fullCore > 0
                ? 'bg-cream-100 border-roseGold-300'
                : 'bg-cream-50 border-sand-200 opacity-70'
            }`}
          >
            <span className="text-sm">⚡</span>
            <span className="text-xs font-bold text-sand-500 block mt-0.5">Full/Core</span>
            <span
              className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full inline-block mt-1 ${
                bodyBalance.fullCore > 0
                  ? 'bg-roseGold-400 text-white'
                  : 'bg-sand-200 text-sand-500'
              }`}
            >
              {bodyBalance.fullCore}x
            </span>
          </div>
        </div>
      </div>

      {/* ── LOCAL DE TREINO (SLIDING SWITCH OU INDICADOR DE PREFERÊNCIA) ── */}
      {userPref === 'both' ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-sand-500">
              Local de Treino
            </span>
            <span className="text-xs text-roseGold-600 font-semibold">
              {workoutMode === 'home' ? '🏠 Em Casa (Vídeos)' : '🏋️‍♀️ No Ginásio (Aparelhos)'}
            </span>
          </div>

          <div className="relative p-1 bg-cream-200/80 rounded-2xl border border-sand-200 select-none shadow-inner h-12 flex items-center">
            <div
              className={`absolute top-1 bottom-1 w-[calc(50%-4px)] bg-white rounded-xl shadow-md transition-all duration-300 ease-out flex items-center justify-center ${
                workoutMode === 'home' ? 'left-1' : 'left-[calc(50%+4px-4px)] translate-x-0'
              }`}
            />
            <button
              onClick={() => setWorkoutMode('home')}
              className={`relative z-10 flex-1 h-full rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                workoutMode === 'home' ? 'text-roseGold-600' : 'text-sand-400 hover:text-sand-600'
              }`}
            >
              <HomeIcon className="w-4 h-4" />
              <span>Home</span>
            </button>
            <button
              onClick={() => setWorkoutMode('gym')}
              className={`relative z-10 flex-1 h-full rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                workoutMode === 'gym' ? 'text-roseGold-600' : 'text-sand-400 hover:text-sand-600'
              }`}
            >
              <Dumbbell className="w-4 h-4" />
              <span>Gym</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between px-4 py-2.5 bg-white rounded-2xl border border-sand-100 shadow-soft text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-bold text-sand-500 text-xs uppercase tracking-wide">
              {userPref === 'gym' ? 'Treino no Ginásio' : 'Treino em Casa'}
            </span>
          </div>
          <span className="text-xs font-semibold text-roseGold-600 flex items-center gap-1.5 bg-roseGold-50 px-2.5 py-0.5 rounded-full border border-roseGold-200">
            {userPref === 'gym' ? <Dumbbell className="w-3.5 h-3.5" /> : <HomeIcon className="w-3.5 h-3.5" />}
            {userPref === 'gym' ? 'Rotinas com Aparelhos' : 'Aulas & Vídeos'}
          </span>
        </div>
      )}

      {/* ── RECOMENDAÇÃO INTELIGENTE (BASEADA NO HISTÓRICO DA SEMANA) ── */}
      {workoutMode === 'home' ? (
        <div className="space-y-4 animate-fade-in">
          {/* Recommendation Banner explaining WHY */}
          <div className="bg-gradient-to-r from-roseGold-50 to-cream-100 rounded-3xl p-4 border border-roseGold-200/80 shadow-soft space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-roseGold-600 font-bold text-xs">
                {hasTrainedToday ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {hasTrainedToday ? 'Treino de Hoje Concluído 🎉' : 'Recomendação do Coach AI'}
                </span>
              </div>
              {hasTrainedToday ? (
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 shadow-2xs">
                  ✓ Missão Cumprida
                </span>
              ) : activeStrategy.feedbackNotice ? (
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-roseGold-100 text-roseGold-700 border border-roseGold-200 shadow-2xs">
                  ✨ Adaptado ao Feedback
                </span>
              ) : null}
            </div>
            <p className="text-xs text-sand-500 leading-relaxed">
              {activeStrategy.motivo}
            </p>
          </div>

          {/* Featured Video Card */}
          {recommendedHomeVideo && (
            <div
              onClick={() => (onOpenVideo ? onOpenVideo(recommendedHomeVideo) : setTab('videos'))}
              className="bg-white rounded-3xl overflow-hidden shadow-soft border border-sand-100 hover:border-roseGold-200 transition-all cursor-pointer group"
            >
              <div className="relative aspect-video w-full bg-sand-200">
                <img
                  src={recommendedHomeVideo.thumbnail}
                  alt={recommendedHomeVideo.titulo}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-sand-600/30 flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-white text-roseGold-500 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                    <Play className="w-5 h-5 ml-0.5 fill-current" />
                  </div>
                </div>

                <div className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-white/95 text-roseGold-600 text-xs font-bold">
                  {hasTrainedToday
                    ? 'Relaxamento / Alongamento Pós-Treino'
                    : `${recommendedHomeVideo.canal} • ${recommendedHomeVideo.nivel}`}
                </div>

                <div className="absolute bottom-3 right-3 px-2 py-0.5 rounded-md bg-sand-600/80 text-white text-xs font-mono font-bold flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {recommendedHomeVideo.duracao}
                </div>
              </div>

              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-roseGold-500">
                    Foco: {recommendedHomeVideo.foco}
                  </span>
                  <span className="text-xs text-sand-400 font-medium">
                    {recommendedHomeVideo.categoria}
                  </span>
                </div>

                <h3 className="text-sm font-bold text-sand-500">
                  {recommendedHomeVideo.titulo}
                </h3>

                <p className="text-xs text-sand-400 line-clamp-2">
                  {recommendedHomeVideo.descricao}
                </p>

                <div className="pt-2 flex items-center justify-between border-t border-sand-100">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onOpenVideo) onOpenVideo(recommendedHomeVideo);
                      else setTab('videos');
                    }}
                    className="w-full py-2.5 rounded-2xl bg-roseGold-400 hover:bg-roseGold-500 text-white text-xs font-bold transition shadow-md shadow-roseGold-200 flex items-center justify-center gap-2 active:scale-95"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {hasTrainedToday ? 'Ver Alongamento & Relaxamento (Opcional)' : 'Abrir Aula & Começar Treino'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* GYM WORKOUT MODE */
        <div className="space-y-4 animate-fade-in">
          {/* Recommendation Banner explaining WHY */}
          <div className="bg-gradient-to-r from-roseGold-50 to-cream-100 rounded-3xl p-4 border border-roseGold-200/80 shadow-soft space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-roseGold-600 font-bold text-xs">
                {hasTrainedToday ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {hasTrainedToday ? 'Treino de Hoje Concluído 🎉' : 'Recomendação do Coach AI'}
                </span>
              </div>
              {hasTrainedToday ? (
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 shadow-2xs">
                  ✓ Missão Cumprida
                </span>
              ) : activeStrategy.feedbackNotice ? (
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-roseGold-100 text-roseGold-700 border border-roseGold-200 shadow-2xs">
                  ✨ Adaptado ao Feedback
                </span>
              ) : null}
            </div>
            <p className="text-xs text-sand-500 leading-relaxed">
              {activeStrategy.motivo}
            </p>
          </div>

          {activeStrategy.isAllWorkoutsDone ? (
            <div className="bg-white rounded-3xl p-5 shadow-soft border border-sand-100 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide bg-emerald-100 text-emerald-700">
                  🏆 Meta Semanal Concluída
                </span>
                <span className="text-xs text-sand-400 font-semibold font-mono">
                  {completedThisWeek}/{weeklyGoal} Treinos
                </span>
              </div>

              <h3 className="text-base font-bold text-sand-500">
                Meta de {weeklyGoal} Treinos Concluída 🎉
              </h3>

              <p className="text-xs text-sand-400 leading-relaxed">
                Já completaste todos os teus {weeklyGoal} treinos planeados para esta semana. O corpo precisa agora de repouso para consolidar a recuperação até ao início da próxima semana!
              </p>

              <div className="p-3 rounded-2xl bg-cream-50 border border-sand-200 text-xs text-sand-500 space-y-1">
                <span className="font-bold text-roseGold-600 block">💡 Sugestão para o Ginásio:</span>
                <span>Descanso merecido até ao próximo ciclo! Se quiseres ir ao ginásio hoje ou no fim de semana, faz apenas caminhada inclinada na passadeira, 15 min de mobilidade/alongamento suave ou sauna. Cargas pesadas só na próxima semana.</span>
              </div>

              <div className="pt-1">
                <button
                  onClick={() => setTab('workouts')}
                  className="w-full py-3 rounded-2xl bg-cream-200 hover:bg-cream-300 text-sand-600 text-xs font-bold transition shadow-sm flex items-center justify-center gap-2 active:scale-95"
                >
                  Ver Todas as Rotinas / Próxima Semana <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : !recommendedGymWorkout ? (
            <div className="bg-white rounded-3xl p-5 shadow-soft border border-sand-100 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-roseGold-50 border border-roseGold-100 text-roseGold-500 flex items-center justify-center mx-auto">
                <Dumbbell className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-sand-500">
                  Ainda não tens planos de ginásio
                </h3>
                <p className="text-xs text-sand-400 leading-relaxed">
                  Cria a tua rotina personalizada ou pede ao AI Coach para gerar um plano de treino à tua medida.
                </p>
              </div>
              <button
                onClick={() => setTab('workouts')}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-roseGold-400 to-[#CF6E8E] text-white text-xs font-bold shadow-md shadow-roseGold-200 flex items-center justify-center gap-2 transition active:scale-95"
              >
                <Sparkles className="w-4 h-4" />
                <span>Criar / Gerar Meu Primeiro Treino</span>
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-3xl p-5 shadow-soft border border-sand-100 space-y-3">
              {hasTrainedToday && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div className="flex-1">
                      <span className="font-bold block">Treino de hoje já registado!</span>
                      <span className="text-[11px] text-emerald-700">
                        {todayWorkouts.map((w) => w.treinoTitulo).join(', ')} • {todayWorkouts[0]?.duracaoMinutos || 30} min
                      </span>
                    </div>
                  </div>

                  {postWorkoutStretchVideo && (
                    <div
                      onClick={() => (onOpenVideo ? onOpenVideo(postWorkoutStretchVideo) : setTab('videos'))}
                      className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-roseGold-50/70 hover:bg-roseGold-50 border border-roseGold-200/80 cursor-pointer transition group"
                    >
                      <img
                        src={postWorkoutStretchVideo.thumbnail}
                        alt={postWorkoutStretchVideo.titulo}
                        className="w-14 h-10 rounded-xl object-cover shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-roseGold-600 block">
                          🧘‍♀️ Alongamento Pós-Treino ({postWorkoutStretchVideo.duracao})
                        </span>
                        <span className="text-xs font-bold text-sand-500 block truncate">
                          {postWorkoutStretchVideo.titulo}
                        </span>
                      </div>
                      <div className="w-8 h-8 rounded-xl bg-roseGold-400 text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-roseGold-50 border border-sand-100 flex items-center justify-center text-base shadow-2xs">
                    <span>{getMuscleIcon(recommendedGymWorkout)}</span>
                  </div>
                  <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${
                    hasTrainedToday
                      ? 'bg-cream-200 text-sand-500'
                      : 'bg-roseGold-100 text-roseGold-600'
                  }`}>
                    {hasTrainedToday
                      ? `Próxima Sessão (Amanhã) • ${recommendedGymWorkout.tag}`
                      : `Recomendado • ${recommendedGymWorkout.tag}`}
                  </span>
                </div>
                <span className="text-xs text-sand-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {recommendedGymWorkout.duracaoEstimada}
                </span>
              </div>

              <h3 className="text-base font-bold text-sand-500">
                {recommendedGymWorkout.titulo}
              </h3>

              <p className="text-xs text-sand-400">
                {recommendedGymWorkout.foco}. Todas as tuas cargas progressivas guardadas.
              </p>

              <div className="pt-1 flex flex-wrap gap-1.5 text-xs text-sand-400">
                {recommendedGymWorkout.exercicios.slice(0, 3).map((ex, i) => (
                  <span key={i} className="bg-cream-100 px-2 py-0.5 rounded-lg">
                    {ex.nome.split(' (')[0]}
                  </span>
                ))}
              </div>

              <div className="pt-2">
                <button
                  onClick={() => onStartWorkout(recommendedGymWorkout)}
                  className={`w-full py-3 rounded-2xl text-white text-xs font-bold transition shadow-md flex items-center justify-center gap-2 active:scale-95 ${
                    hasTrainedToday
                      ? 'bg-sand-500 hover:bg-sand-600 shadow-sand-200'
                      : 'bg-roseGold-400 hover:bg-roseGold-500 shadow-roseGold-200'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  {hasTrainedToday
                    ? `Ver Rotina da Próxima Sessão (${recommendedGymWorkout.tag})`
                    : `Iniciar ${recommendedGymWorkout.tag} no Ginásio`}
                </button>
              </div>
            </div>
          )}

          <button
            onClick={() => setTab('workouts')}
            className="w-full py-2.5 rounded-2xl bg-cream-200 hover:bg-cream-300 text-sand-500 text-xs font-bold transition flex items-center justify-center gap-1.5"
          >
            Ver Todas as Rotinas de Ginásio <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* AI Coach Suggestion Banner */}
      <div
        onClick={() => setShowTipModal(true)}
        className="cursor-pointer bg-gradient-to-r from-roseGold-50 to-cream-200 border border-roseGold-200/60 rounded-3xl p-4 shadow-soft flex items-center gap-4 transition hover:border-roseGold-300 active:scale-[0.99]"
      >
        <div className="w-11 h-11 rounded-2xl bg-white flex items-center justify-center text-roseGold-500 shadow-sm shrink-0">
          <Sparkles className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <div className="text-xs font-bold uppercase tracking-wider text-roseGold-500">
            Dica do AI Coach
          </div>
          <p className="text-xs text-sand-500 font-medium line-clamp-2 mt-0.5">
            "{currentAiTip}"
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-sand-400 shrink-0" />
      </div>

      {/* Popup / Modal Maximizado da Dica do AI Coach */}
      {showTipModal && (
        <div
          className="fixed inset-0 z-50 bg-sand-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setShowTipModal(false)}
        >
          <div
            className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-roseGold-100 relative space-y-4 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-roseGold-100 to-roseGold-50 flex items-center justify-center text-roseGold-500 shadow-sm">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-roseGold-500 block">
                    Coach AI • Rise
                  </span>
                  <h3 className="text-base font-extrabold text-sand-500">
                    Dica do AI Coach
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setShowTipModal(false)}
                className="w-8 h-8 rounded-full bg-sand-100 text-sand-500 hover:bg-sand-200 flex items-center justify-center transition-colors"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Conteúdo integral da dica maximizado */}
            <div className="bg-gradient-to-br from-roseGold-50/60 via-cream-100/60 to-white rounded-2xl p-4 border border-roseGold-100/80">
              <p className="text-sm text-sand-600 leading-relaxed font-medium">
                "{currentAiTip}"
              </p>
            </div>

            {/* Ações */}
            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={() => setShowTipModal(false)}
                className="flex-1 py-3 px-4 rounded-2xl bg-cream-100 hover:bg-cream-200 text-sand-600 text-xs font-bold transition-all text-center"
              >
                Fechar
              </button>
              <button
                onClick={() => {
                  setShowTipModal(false);
                  setTab('coach');
                }}
                className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-roseGold-400 to-roseGold-500 hover:from-roseGold-500 hover:to-roseGold-600 text-white text-xs font-bold shadow-md shadow-roseGold-200/50 transition-all text-center flex items-center justify-center gap-1.5"
              >
                Falar com o Coach
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Calendário Mensal */}
      {isMonthModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-sand-600/60 backdrop-blur-sm animate-fade-in overflow-y-auto"
          onClick={() => setIsMonthModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl p-4 sm:p-5 max-w-sm w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-sand-200 space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header do Calendário Mensal */}
            <div className="flex items-center justify-between border-b border-sand-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-roseGold-100 text-roseGold-600 flex items-center justify-center">
                  <CalendarIcon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-extrabold text-sand-500 capitalize">
                  {monthCursor.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })}
                </h3>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))}
                  className="p-1.5 rounded-xl bg-cream-100 hover:bg-cream-200 text-sand-500 transition"
                  title="Mês anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))}
                  className="p-1.5 rounded-xl bg-cream-100 hover:bg-cream-200 text-sand-500 transition"
                  title="Mês seguinte"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsMonthModalOpen(false)}
                  className="p-1.5 rounded-xl text-sand-400 hover:text-sand-600 hover:bg-cream-100 ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Dias da semana */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((wd) => (
                <span key={wd} className="text-[10px] font-bold uppercase text-sand-400 py-1">
                  {wd}
                </span>
              ))}

              {monthGridDays.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} className="h-10" />;

                const isSel =
                  cell.date.getDate() === monthSelectedDate.getDate() &&
                  cell.date.getMonth() === monthSelectedDate.getMonth() &&
                  cell.date.getFullYear() === monthSelectedDate.getFullYear();

                return (
                  <button
                    key={cell.dayNum}
                    type="button"
                    onClick={() => setMonthSelectedDate(cell.date)}
                    className={`h-10 rounded-xl flex flex-col items-center justify-center text-xs font-bold transition relative ${
                      isSel
                        ? 'bg-roseGold-400 text-white shadow-sm'
                        : cell.isToday
                        ? 'bg-roseGold-50 text-roseGold-600 border border-roseGold-300'
                        : 'bg-cream-50/70 text-sand-500 hover:bg-cream-200'
                    }`}
                  >
                    <span className="font-mono leading-none">{cell.dayNum}</span>
                    {cell.hasWorkout && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-1 ${
                          isSel ? 'bg-white' : 'bg-emerald-500'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Treinos do Dia Selecionado no Mês */}
            <div className="pt-2 border-t border-sand-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-sand-400">
                  {monthSelectedDate.toLocaleDateString('pt-PT', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'short',
                  })}
                </span>
                <span className="text-[11px] font-bold text-roseGold-600">
                  {monthSelectedDayWorkouts.length} treino(s)
                </span>
              </div>

              {monthSelectedDayWorkouts.length > 0 ? (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {monthSelectedDayWorkouts.map((w, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2.5 rounded-2xl bg-cream-50 border border-sand-200 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-sand-500 block truncate">
                            {w.treinoTitulo || 'Treino Concluído'}
                          </span>
                          <span className="text-[11px] text-sand-400">
                            {w.tipo || 'Ginásio'} • {w.duracaoMinutos || 30} min
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-sand-400 text-center py-2 bg-cream-50/70 rounded-2xl border border-dashed border-sand-200">
                  Sem treinos registados neste dia.
                </p>
              )}

              <button
                type="button"
                onClick={() => {
                  const target = new Date(monthSelectedDate);
                  setIsMonthModalOpen(false);
                  handleOpenAddModal(target);
                }}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-roseGold-400 to-roseGold-500 text-white text-xs font-bold shadow-md shadow-roseGold-200/50 flex items-center justify-center gap-1.5 transition active:scale-95"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>Registar Treino neste Dia</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para Adicionar / Registar Treino ou Atividade */}
      <AddActivityModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        initialDate={modalTargetDate}
        workouts={workouts}
        profile={profile}
        onSaveActivity={onLogActivity}
      />
    </div>
  );
}
