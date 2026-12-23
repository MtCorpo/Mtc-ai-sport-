import React from 'react';
import {
  Activity,
  Bell,
  ChevronRight,
  Dumbbell,
  Flame,
  HeartPulse,
  MessageSquare,
  Play,
  ShieldAlert,
  Target,
  Utensils,
  Watch,
} from 'lucide-react';
import type {
  ActivityLog,
  MealPlanDay,
  NavSection,
  PantryItem,
  ResolvedViewportMode,
  UserProfile,
  WearableDevice,
  WearableSample,
  Workout,
} from '../types';

interface DashboardViewProps {
  profile: UserProfile;
  workouts: Workout[];
  activityLogs: ActivityLog[];
  mealPlans: MealPlanDay[];
  pantryItems: PantryItem[];
  wearableDevices: WearableDevice[];
  wearableSamples: WearableSample[];
  resolvedViewport: ResolvedViewportMode;
  onNavigate: (section: NavSection) => void;
  onStartWorkout: (workout: Workout) => void;
}

const DAY_NAMES = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
const DAY_SHORT = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  workouts,
  activityLogs,
  mealPlans,
  pantryItems,
  wearableDevices,
  wearableSamples,
  resolvedViewport,
  onNavigate,
  onStartWorkout,
}) => {
  const jsDay = new Date().getDay();
  const todayIndex = jsDay === 0 ? 6 : jsDay - 1;

  const todayWorkouts = workouts.filter((w) => w.dayOfWeek === todayIndex);
  const nextWorkout = todayWorkouts[0] || workouts[0] || null;
  const todayMeals = mealPlans.find((m) => m.dayIndex === todayIndex);

  const completedThisWeek = workouts.filter((w) => w.status === 'ukończony').length;
  const totalMinutesLogged = activityLogs.reduce((acc, l) => acc + (l.durationMin || 0), 0);
  const totalCaloriesBurned = activityLogs.reduce((acc, l) => acc + (l.caloriesBurned || 0), 0);
  const unconfirmedPantryCount = pantryItems.filter((p) => p.status === 'needs_confirmation').length;

  const latestSample = wearableSamples[0] || null;
  const connectedCount = wearableDevices.filter((d) => d.status === 'connected').length;

  const weeklyBarData = DAY_SHORT.map((label, idx) => {
    const plannedMin = workouts
      .filter((w) => w.dayOfWeek === idx)
      .reduce((acc, w) => acc + w.durationMin, 0);
    const doneMin = workouts
      .filter((w) => w.dayOfWeek === idx && w.status === 'ukończony')
      .reduce((acc, w) => acc + w.durationMin, 0);
    return { label, plannedMin, doneMin, isToday: idx === todayIndex };
  });
  const maxBarMin = Math.max(60, ...weeklyBarData.map((d) => d.plannedMin));

  const reminders: Array<{ title: string; detail: string; actionSection: NavSection }> = [];
  if (profile.notificationSettings?.workoutReminders && nextWorkout) {
    reminders.push({
      title: `Trening na dziś: ${nextWorkout.title}`,
      detail: nextWorkout.reminderTime ? `Zaplanowano na ${nextWorkout.reminderTime}` : `${nextWorkout.durationMin} min · ${nextWorkout.intensity}`,
      actionSection: 'training',
    });
  }
  if (profile.notificationSettings?.hydrationReminders) {
    reminders.push({
      title: 'Nawodnienie MICROKROPELKA',
      detail: 'Uzupełnij 500 ml elektrolitów przed i po jednostce treningowej.',
      actionSection: 'mk_express',
    });
  }
  if (unconfirmedPantryCount > 0) {
    reminders.push({
      title: `Produkty oczekujące na potwierdzenie (${unconfirmedPantryCount})`,
      detail: 'Sprawdź wyniki skanera spiżarni AI przed wygenerowaniem listy zakupów.',
      actionSection: 'pantry',
    });
  }
  if (!todayMeals) {
    reminders.push({
      title: 'Brak wygenerowanego jadłospisu na bieżący tydzień',
      detail: 'Uruchom generator AI, aby zsynchronizować posiłki z treningiem.',
      actionSection: 'nutrition',
    });
  }

  const isPhone = resolvedViewport === 'smartphone';
  const isTablet = resolvedViewport === 'tablet';

  return (
    <div className="space-y-5">
      {/* Welcome / Ecosystem Banner */}
      <section className={isPhone ? 'space-y-4' : 'grid lg:grid-cols-12 gap-5 items-stretch'}>
        <div className={`${isPhone ? '' : 'lg:col-span-8'} bg-white border border-[#C9D1DC] rounded-2xl p-6 shadow-[0_2px_10px_rgba(11,22,44,0.04)] flex flex-col justify-between gap-6`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold tracking-wide text-[#0F2E5C]">
                {DAY_NAMES[todayIndex]} · Poziom: {profile.sportLevel}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B162C] text-balance">
                Buduj swoją <span className="text-[#1A4480]">formę,</span> {profile.displayName}
              </h1>
              <p className="text-sm text-[#5E6C82]">
                Cel główny: <span className="text-[#0B162C] font-medium">{profile.primaryGoal}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('coach')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-sm hover:bg-[#0A2144] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <MessageSquare className="w-4 h-4" />
                <span>AI Trener</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('sos')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#DC2626] text-white font-semibold text-sm hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>SOS Sportu</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[#D8DFE8]">
            <div className="rounded-xl bg-[#F2F4F8] border border-[#D8DFE8] px-3.5 py-2.5">
              <p className="text-xs text-[#5E6C82]">Ukończone w planie</p>
              <p className="text-xl font-bold text-[#0B162C] font-mono tabular-nums mt-0.5">
                {completedThisWeek} / {workouts.length}
              </p>
            </div>
            <div className="rounded-xl bg-[#F2F4F8] border border-[#D8DFE8] px-3.5 py-2.5">
              <p className="text-xs text-[#5E6C82]">Czas aktywności</p>
              <p className="text-xl font-bold text-[#0B162C] font-mono tabular-nums mt-0.5">
                {totalMinutesLogged} min
              </p>
            </div>
            <div className="rounded-xl bg-[#F2F4F8] border border-[#D8DFE8] px-3.5 py-2.5">
              <p className="text-xs text-[#5E6C82]">Spalone kalorie</p>
              <p className="text-xl font-bold text-[#0B162C] font-mono tabular-nums mt-0.5">
                {totalCaloriesBurned} kcal
              </p>
            </div>
            <div className="rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] px-3.5 py-2.5">
              <p className="text-xs text-[#091D3A] font-medium">Budżet żywieniowy</p>
              <p className="text-xl font-bold text-[#0F2E5C] font-mono tabular-nums mt-0.5">
                {profile.dailyCaloriesTarget} kcal
              </p>
            </div>
          </div>
        </div>

        {/* Right AI Trener Featured Media Card (echoes MTC consultation video card frame) */}
        <div className={`${isPhone ? '' : 'lg:col-span-4'} bg-white border border-[#C9D1DC] rounded-2xl p-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)] flex flex-col`}>
          <div className="relative rounded-xl overflow-hidden bg-[#08172E] flex-1 min-h-[210px] flex items-end p-4">
            <img
              src="/src./assets/images/coach_avatar_portrait_1795883532523.jpg"
              alt="Trener AI MK AI SPORT"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#08172E]/95 via-[#08172E]/45 to-transparent" />
            <div className="relative z-10 space-y-2 w-full">
              <p className="text-xs font-semibold text-[#D2DBE7]">Asystent głosowy i treningowy</p>
              <p className="text-sm font-medium text-white leading-snug">
                Rozpocznij rozmowę tekstową lub głosową podczas ćwiczeń.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('coach')}
                className="w-full py-2 px-3 rounded-lg bg-gradient-to-b from-white to-[#E2E8F0] border border-white/80 text-xs font-semibold text-[#0B1F3A] hover:from-white hover:to-[#CBD5E1] transition-colors cursor-pointer shadow-xs"
              >
                Otwórz AI Trenera
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Wearable Status & Latest Telemetry Strip */}
      <section className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] flex items-center justify-center text-[#0F2E5C] shrink-0">
            <Watch className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#0F2E5C]">Smart Wearable Connect</p>
            <p className="text-sm font-semibold text-[#0B162C]">
              {wearableDevices.length > 0
                ? `${wearableDevices.length} skonfigurowane urządzenia (${connectedCount} połączone)`
                : 'Brak podłączonych urządzeń wearable'}
            </p>
            {latestSample && (
              <p className="text-xs text-[#5E6C82] font-mono tabular-nums mt-0.5">
                Ostatni odczyt ({latestSample.deviceName}):{' '}
                {latestSample.heartRateBpm ? `HR ${latestSample.heartRateBpm} BPM · ` : ''}
                {latestSample.steps ? `${latestSample.steps} kroków · ` : ''}
                {latestSample.recoveryScore !== undefined ? `Regeneracja ${latestSample.recoveryScore}%` : ''}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('devices')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#B9C3D1] bg-white text-xs font-semibold text-[#0B162C] hover:bg-[#E9EEF5] hover:border-[#0F2E5C] hover:text-[#091D3A] transition-colors cursor-pointer"
        >
          <HeartPulse className="w-4 h-4 text-[#0F2E5C]" />
          <span>Zarządzaj urządzeniami</span>
        </button>
      </section>

      {/* Main Content Grid: Today's Training + Weekly Progress Chart */}
      <section className={isPhone ? 'space-y-5' : isTablet ? 'grid grid-cols-2 gap-5' : 'grid lg:grid-cols-12 gap-5'}>
        <div className={`${isPhone || isTablet ? '' : 'lg:col-span-6'} bg-white border border-[#C9D1DC] rounded-2xl p-6 shadow-[0_2px_10px_rgba(11,22,44,0.04)] space-y-4`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Dumbbell className="w-5 h-5 text-[#0F2E5C]" />
              <h2 className="font-display text-lg font-bold text-[#0B162C]">Dzienny plan treningowy</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('training')}
              className="text-xs font-semibold text-[#5E6C82] hover:text-[#0F2E5C] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Pełny plan</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {nextWorkout ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-[#0B162C]">{nextWorkout.title}</h3>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      nextWorkout.status === 'ukończony'
                        ? 'text-[#15803D]'
                        : nextWorkout.status === 'w_trakcie'
                          ? 'text-[#0F2E5C]'
                          : 'text-[#435166]'
                    }`}
                  >
                    {nextWorkout.status === 'ukończony' ? 'Ukończony' : nextWorkout.status === 'w_trakcie' ? 'W trakcie' : 'Zaplanowany'}
                  </span>
                </div>
                <p className="text-xs text-[#5E6C82]">
                  {DAY_NAMES[nextWorkout.dayOfWeek]} · {nextWorkout.type} · {nextWorkout.durationMin} min · Intensywność: {nextWorkout.intensity}
                </p>
              </div>

              <div className="divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8]">
                {nextWorkout.exercises.slice(0, 4).map((ex) => (
                  <div key={ex.id} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="text-[#17253D] font-medium truncate pr-3">{ex.name}</span>
                    <span className="font-mono tabular-nums text-xs text-[#5E6C82] shrink-0">
                      {ex.sets} × {ex.reps}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onStartWorkout(nextWorkout)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-sm hover:bg-[#0A2144] transition-colors cursor-pointer shadow-xs"
                >
                  <Play className="w-4 h-4" />
                  <span>Rozpocznij trening</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('training')}
                  className="px-4 py-2.5 rounded-xl border border-[#B9C3D1] bg-white text-[#0B162C] text-sm font-medium hover:bg-[#F2F4F8] transition-colors cursor-pointer"
                >
                  Edytuj ćwiczenia
                </button>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-[#5E6C82]">Nie masz jeszcze zaplanowanych jednostek treningowych.</p>
              <button
                type="button"
                onClick={() => onNavigate('training')}
                className="px-4 py-2 rounded-xl bg-[#0F2E5C] text-white text-sm font-semibold hover:bg-[#0A2144] cursor-pointer"
              >
                Dodaj pierwszy trening
              </button>
            </div>
          )}
        </div>

        {/* Weekly Progress Chart */}
        <div className={`${isPhone || isTablet ? '' : 'lg:col-span-6'} bg-white border border-[#C9D1DC] rounded-2xl p-6 shadow-[0_2px_10px_rgba(11,22,44,0.04)] flex flex-col justify-between space-y-5`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Activity className="w-5 h-5 text-[#0F2E5C]" />
              <h2 className="font-display text-lg font-bold text-[#0B162C]">Postęp tygodniowy</h2>
            </div>
            <span className="text-xs text-[#5E6C82] font-mono tabular-nums">
              Plan vs wykonanie (min)
            </span>
          </div>

          <div className="grid grid-cols-7 gap-3 items-end h-44 pt-4">
            {weeklyBarData.map((bar) => {
              const plannedPct = Math.round((bar.plannedMin / maxBarMin) * 100);
              const donePct = Math.round((bar.doneMin / maxBarMin) * 100);
              return (
                <div key={bar.label} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[11px] font-mono tabular-nums text-[#5E6C82]">
                    {bar.plannedMin > 0 ? `${bar.plannedMin}m` : '—'}
                  </span>
                  <div className="w-full max-w-[36px] h-28 bg-[#E9EDF3] rounded-lg relative overflow-hidden border border-[#C9D1DC]">
                    {plannedPct > 0 && (
                      <div
                        className="absolute bottom-0 left-0 right-0 bg-[#B9C3D1] transition-all"
                        style={{ height: `${plannedPct}%` }}
                      />
                    )}
                    {donePct > 0 && (
                      <div
                        className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-[#091D3A] to-[#2A528A] transition-all"
                        style={{ height: `${donePct}%` }}
                      />
                    )}
                  </div>
                  <span className={`text-xs font-semibold ${bar.isToday ? 'text-[#0F2E5C]' : 'text-[#5E6C82]'}`}>
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-xs text-[#5E6C82] pt-2 border-t border-[#D8DFE8]">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#B9C3D1]" />
                Zaplanowane
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0F2E5C]" />
                Ukończone
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-[#0F2E5C] font-semibold hover:text-[#091D3A] transition-colors cursor-pointer"
            >
              Historia aktywności →
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Row: Today's Meal Plan + Reminders & Recent Activity */}
      <section className={isPhone ? 'space-y-5' : isTablet ? 'grid grid-cols-2 gap-5' : 'grid lg:grid-cols-12 gap-5'}>
        <div className={`${isPhone || isTablet ? '' : 'lg:col-span-6'} bg-white border border-[#C9D1DC] rounded-2xl p-6 shadow-[0_2px_10px_rgba(11,22,44,0.04)] space-y-4`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Utensils className="w-5 h-5 text-[#0F2E5C]" />
              <h2 className="font-display text-lg font-bold text-[#0B162C]">Plan posiłków na dziś</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('nutrition')}
              className="text-xs font-semibold text-[#5E6C82] hover:text-[#0F2E5C] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Jadłospis 7 dni</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {todayMeals ? (
            <div className="divide-y divide-[#D8DFE8]">
              {todayMeals.meals.map((meal) => (
                <div key={meal.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-[#0F2E5C] font-semibold">{meal.slot}</p>
                    <p className="text-sm text-[#0B162C] font-medium truncate">{meal.title}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono tabular-nums font-semibold text-[#0B162C]">{meal.calories} kcal</p>
                    <p className="text-[11px] font-mono tabular-nums text-[#5E6C82]">
                      B:{meal.proteinG} W:{meal.carbsG} T:{meal.fatG}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-5 py-3">
              <img
                src="/src./assets/images/meal_bowl_premium_1795883532318.jpg"
                alt="Sportowy posiłek regeneracyjny"
                referrerPolicy="no-referrer"
                className="w-full sm:w-40 h-28 object-cover rounded-xl border border-[#C9D1DC] shrink-0"
              />
              <div className="space-y-3">
                <p className="text-sm text-[#435166]">
                  Wygeneruj spersonalizowany 7-dniowy plan żywieniowy AI uwzględniający Twoje treningi, alergie i preferencje.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('nutrition')}
                  className="px-4 py-2 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] transition-colors cursor-pointer"
                >
                  Wygeneruj jadłospis AI
                </button>
              </div>
            </div>
          )}
        </div>

        <div className={`${isPhone || isTablet ? '' : 'lg:col-span-6'} bg-white border border-[#C9D1DC] rounded-2xl p-6 shadow-[0_2px_10px_rgba(11,22,44,0.04)] space-y-5`}>
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <Bell className="w-5 h-5 text-[#0F2E5C]" />
              <h2 className="font-display text-lg font-bold text-[#0B162C]">Przypomnienia i cele</h2>
            </div>
            <div className="divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8]">
              {reminders.map((rem, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onNavigate(rem.actionSection)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F2F4F8] px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#0B162C]">{rem.title}</p>
                    <p className="text-xs text-[#5E6C82]">{rem.detail}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#8B97AA] shrink-0" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#26344B]">
                <Target className="w-4 h-4 text-[#0F2E5C]" />
                Ostatnia aktywność
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-[#5E6C82]">
                <Flame className="w-3.5 h-3.5 text-[#0F2E5C]" />
                {activityLogs.length} zapisanych sesji
              </span>
            </div>
            {activityLogs.length > 0 ? (
              <div className="text-xs text-[#0B162C] bg-[#F2F4F8] border border-[#C9D1DC] rounded-xl p-3 flex items-center justify-between">
                <span className="font-medium truncate pr-3">{activityLogs[0].workoutTitle}</span>
                <span className="font-mono tabular-nums text-[#5E6C82] shrink-0">
                  {activityLogs[0].durationMin} min · RPE {activityLogs[0].rpe}/10
                </span>
              </div>
            ) : (
              <p className="text-xs text-[#5E6C82]">Brak ukończonych sesji w historii — uruchom pierwszy trening.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
