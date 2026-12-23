import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  Dumbbell,
  Flame,
  Info,
  LocateFixed,
  MapPin,
  Navigation,
  PackageCheck,
  Plus,
  Sandwich,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Trash2,
  Trophy,
  Truck,
  Utensils,
  XCircle,
} from 'lucide-react';
import {
  api,
  type CoachRecommendationsResponse,
  type EcosystemCatalogResponse,
  type MkExpressOutdoorOrderResponse,
  type MkExpressStatusResponse,
} from '../services/api';
import {
  addActivityLog,
  deleteUserDoc,
  saveEcosystemOrder,
  saveMealPlanDays,
  saveWorkout,
  upsertUserProfile,
} from '../services/firestoreService';
import { buildWearableCoachSummary } from '../services/wearableService';
import type {
  ActivityLog,
  CatalogProduct,
  DietConfigOptions,
  EcosystemOrder,
  MealPlanDay,
  OrderItem,
  UserProfile,
  WearableSample,
  Workout,
  WorkoutIntensity,
  WorkoutType,
} from '../types';
import {
  calculateDayCalorieTargets,
  calculateMacroBreakdown,
  clampCalorieTarget,
  getMealSlotsForCount,
  GOAL_PRESETS,
  parseDietExclusionsList,
} from '../utils/nutritionCalculations';
import {
  computeEstimatedVolume,
  computeJournalStats,
  getMondayDayIndex,
  toIsoDate,
} from '../utils/trainerLogic';

const DAY_NAMES = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
const DAY_SHORT = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'];
const MONTH_NAMES = [
  'Styczeń',
  'Luty',
  'Marzec',
  'Kwiecień',
  'Maj',
  'Czerwiec',
  'Lipiec',
  'Sierpień',
  'Wrzesień',
  'Październik',
  'Listopad',
  'Grudzień',
];



/* ============================================================================
   1. DZIENNIK ĆWICZEŃ (Exercise Journal Panel)
   ============================================================================ */
interface ExerciseJournalPanelProps {
  profile: UserProfile;
  workouts: Workout[];
  activityLogs: ActivityLog[];
  onAskCoachAboutLog: (prompt: string) => void;
}

export const ExerciseJournalPanel: React.FC<ExerciseJournalPanelProps> = ({
  profile,
  workouts,
  activityLogs,
  onAskCoachAboutLog,
}) => {
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string>('');
  const [exerciseName, setExerciseName] = useState('Przysiad goblet z hantlem');
  const [muscleGroup, setMuscleGroup] = useState('Nogi i pośladki');
  const [sets, setSets] = useState(4);
  const [reps, setReps] = useState(10);
  const [weightKg, setWeightKg] = useState(24);
  const [durationMin, setDurationMin] = useState(15);
  const [rpe, setRpe] = useState(7);
  const [entryDate, setEntryDate] = useState(() => toIsoDate(new Date()));
  const [techNote, setTechNote] = useState('');
  const [filterMuscle, setFilterMuscle] = useState('Wszystkie');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const planExercises = useMemo(() => {
    const list: Array<{ workoutId: string; workoutTitle: string; exId: string; name: string; sets: number; reps: string; weightKg?: number }> = [];
    for (const w of workouts) {
      for (const ex of w.exercises) {
        list.push({
          workoutId: w.id,
          workoutTitle: w.title,
          exId: ex.id,
          name: ex.name,
          sets: ex.sets,
          reps: ex.reps,
          weightKg: ex.weightKg,
        });
      }
    }
    return list;
  }, [workouts]);

  const estimatedVolume = computeEstimatedVolume(sets, reps, weightKg);

  const journalStats = useMemo(() => computeJournalStats(activityLogs), [activityLogs]);

  const filteredLogs = useMemo(() => {
    if (filterMuscle === 'Wszystkie') return activityLogs;
    return activityLogs.filter((l) => (l.notes || '').toLowerCase().includes(filterMuscle.toLowerCase()));
  }, [activityLogs, filterMuscle]);

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exerciseName.trim()) return;
    setSaving(true);
    setSavedNotice(null);
    try {
      const cleanName = exerciseName.trim();
      const volumeStr = weightKg > 0 ? ` · Tonaż: ${estimatedVolume} kg` : '';
      const structuredNote = `Partia: ${muscleGroup} · ${sets} serie × ${reps} powt. @ ${weightKg} kg${volumeStr}${
        techNote.trim() ? ` · ${techNote.trim()}` : ''
      }`;
      const kcal = Math.max(20, Math.round(durationMin * (rpe >= 8 ? 8.5 : 6.2)));
      const isoCompleted = new Date(`${entryDate}T${new Date().toTimeString().slice(0, 8)}`).toISOString();

      await addActivityLog(profile.uid, {
        ...(selectedWorkoutId ? { workoutId: selectedWorkoutId } : {}),
        workoutTitle: `Dziennik: ${cleanName}`.slice(0, 120),
        type: muscleGroup === 'Cardio / Plener' ? 'biegowy' : 'siłowy',
        durationMin: Math.max(1, Math.round(durationMin)),
        caloriesBurned: kcal,
        rpe: Math.min(10, Math.max(1, Math.round(rpe))),
        notes: structuredNote.slice(0, 500),
        completedAt: isoCompleted,
      });

      // Also persist last weightKg inside matched workout exercise
      if (selectedWorkoutId && weightKg > 0) {
        const target = workouts.find((w) => w.id === selectedWorkoutId);
        if (target) {
          const updatedExercises = target.exercises.map((ex) =>
            ex.name.toLowerCase() === cleanName.toLowerCase()
              ? { ...ex, weightKg, muscleGroup, rpe }
              : ex
          );
          await saveWorkout(profile.uid, { ...target, exercises: updatedExercises }, target.id);
        }
      }

      setTechNote('');
      setSavedNotice(`Zapisano w dzienniku: ${cleanName} (${sets}×${reps} @ ${weightKg} kg).`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Tonaż (ostatnie 7 dni)</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F2E5C] mt-1">
            {journalStats.weeklyVolume.toLocaleString('pl-PL')} kg
          </p>
        </div>
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Wpisy z ciężarem</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B162C] mt-1">
            {journalStats.totalEntries}
          </p>
        </div>
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Wszystkie sesje</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B162C] mt-1">
            {activityLogs.length}
          </p>
        </div>
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Średnie RPE</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B162C] mt-1">
            {activityLogs.length > 0
              ? `${(activityLogs.reduce((a, b) => a + b.rpe, 0) / activityLogs.length).toFixed(1)} / 10`
              : '—'}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Form */}
        <form
          onSubmit={handleSaveEntry}
          className="lg:col-span-7 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#0F2E5C]" />
              <h2 className="font-display text-lg font-bold text-[#0B162C]">Nowy wpis w dzienniku ćwiczeń</h2>
            </div>
            <span className="text-xs font-mono tabular-nums font-semibold text-[#091D3A] bg-[#E9EEF5] border border-[#B8C4D4] px-2.5 py-1 rounded-lg">
              Objętość: {estimatedVolume.toLocaleString('pl-PL')} kg
            </span>
          </div>

          {savedNotice && (
            <div className="rounded-xl bg-[#EAF7EE] border border-[#BBF7D0] px-3.5 py-2.5 text-xs font-medium text-[#166534] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          {planExercises.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#435166]">Szybki wybór z Twojego planu treningowego:</span>
              <div className="flex flex-wrap gap-1.5">
                {planExercises.slice(0, 8).map((item) => (
                  <button
                    key={`${item.workoutId}_${item.exId}`}
                    type="button"
                    onClick={() => {
                      setSelectedWorkoutId(item.workoutId);
                      setExerciseName(item.name);
                      setSets(item.sets || 3);
                      const parsedReps = parseInt(item.reps, 10);
                      if (Number.isFinite(parsedReps) && parsedReps > 0) setReps(parsedReps);
                      if (item.weightKg) setWeightKg(item.weightKg);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#F2F4F8] border border-[#C9D1DC] text-[#26344B] hover:border-[#0F2E5C] hover:bg-[#E9EEF5]/60 hover:text-[#091D3A] transition-colors cursor-pointer"
                  >
                    {item.name}
                    {item.weightKg ? ` (${item.weightKg} kg)` : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Nazwa ćwiczenia</span>
              <input
                type="text"
                required
                maxLength={100}
                value={exerciseName}
                onChange={(e) => setExerciseName(e.target.value)}
                placeholder="np. Martwy ciąg rumuński"
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Partia / kategoria</span>
              <select
                value={muscleGroup}
                onChange={(e) => setMuscleGroup(e.target.value)}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              >
                <option value="Nogi i pośladki">Nogi i pośladki</option>
                <option value="Klatka piersiowa">Klatka piersiowa</option>
                <option value="Plecy">Plecy</option>
                <option value="Barki i ramiona">Barki i ramiona</option>
                <option value="Core / Brzuch">Core / Brzuch</option>
                <option value="Całe ciało (FBW)">Całe ciało (FBW)</option>
                <option value="Cardio / Plener">Cardio / Plener</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Serie</span>
              <input
                type="number"
                min={1}
                max={30}
                value={sets}
                onChange={(e) => setSets(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm font-mono tabular-nums text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Powt.</span>
              <input
                type="number"
                min={1}
                max={200}
                value={reps}
                onChange={(e) => setReps(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm font-mono tabular-nums text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Ciężar (kg)</span>
              <input
                type="number"
                min={0}
                max={500}
                step={0.5}
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm font-mono tabular-nums text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Czas (min)</span>
              <input
                type="number"
                min={1}
                max={300}
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm font-mono tabular-nums text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">RPE (1–10)</span>
              <input
                type="number"
                min={1}
                max={10}
                value={rpe}
                onChange={(e) => setRpe(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm font-mono tabular-nums text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Data wykonania</span>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Notatka techniczna / samopoczucie</span>
              <input
                type="text"
                maxLength={240}
                value={techNote}
                onChange={(e) => setTechNote(e.target.value)}
                placeholder="np. pełen zakres ruchu, zapas 2 powtórzeń (RIR 2)"
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() =>
                onAskCoachAboutLog(
                  `Przeanalizuj mój postęp w ćwiczeniu "${exerciseName}" (${sets} serie × ${reps} powt. @ ${weightKg} kg, RPE ${rpe}/10) i zaproponuj progresję na kolejny tydzień.`
                )
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2E5C] hover:text-[#091D3A] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Zapytaj AI Trenera o progresję ciężaru</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Zapisywanie...' : 'Zapisz w dzienniku'}</span>
            </button>
          </div>
        </form>

        {/* PRs Card */}
        <div className="lg:col-span-5 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#0F2E5C]" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">Rekordy siłowe (PR)</h2>
          </div>
          {journalStats.prs.length > 0 ? (
            <div className="divide-y divide-[#D8DFE8] border-t border-[#D8DFE8]">
              {journalStats.prs.map((pr) => (
                <div key={pr.name} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0B162C] truncate">{pr.name}</p>
                    <p className="text-[11px] text-[#5E6C82]">
                      {new Date(pr.date).toLocaleDateString('pl-PL')} · Najlepszy tonaż: {pr.bestVolume} kg
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#EAF7EE] border border-[#BBF7D0] text-xs font-mono tabular-nums font-bold text-[#15803D] shrink-0">
                    {pr.maxKg} kg
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] p-6 text-center space-y-1.5">
              <Dumbbell className="w-6 h-6 text-[#0F2E5C]/70 mx-auto" />
              <p className="text-xs font-medium text-[#26344B]">Brak zapisanych rekordów z ciężarem.</p>
              <p className="text-[11px] text-[#5E6C82]">
                Dodaj pierwszy wpis po lewej stronie, aby AI Trener śledził Twoje rekordy (PR) i tonaż.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Journal Entries History */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-[#0B162C]">
            Ostatnie wpisy w dzienniku ({filteredLogs.length})
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {['Wszystkie', 'Nogi', 'Klatka', 'Plecy', 'Barki', 'Core', 'Cardio'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFilterMuscle(m)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filterMuscle === m
                    ? 'bg-[#0F2E5C] text-white'
                    : 'bg-[#F2F4F8] border border-[#C9D1DC] text-[#435166] hover:border-[#0F2E5C]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length > 0 ? (
          <div className="divide-y divide-[#D8DFE8] border-t border-[#D8DFE8]">
            {filteredLogs.slice(0, 18).map((log) => (
              <div key={log.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold text-[#0B162C] truncate">{log.workoutTitle}</p>
                  <p className="text-xs text-[#5E6C82]">
                    {new Date(log.completedAt).toLocaleDateString('pl-PL')} · {log.notes || log.type || 'trening'}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0 text-xs font-mono tabular-nums">
                  <span className="text-[#26344B]">{log.durationMin} min</span>
                  <span className="text-[#0F2E5C] font-semibold inline-flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    {log.caloriesBurned} kcal
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[#F2F4F8] border border-[#C9D1DC] text-[#435166]">
                    RPE {log.rpe}/10
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteUserDoc(profile.uid, 'activityLogs', log.id)}
                    className="p-1.5 rounded-lg text-[#8B97AA] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                    aria-label="Usuń wpis z dziennika"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#5E6C82] py-4 text-center">Brak wpisów dla wybranego filtra.</p>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   2. KALENDARIUM PLANOWANIA TRENINGÓW (Monthly Training Planning Calendar)
   ============================================================================ */
interface TrainingCalendarPanelProps {
  profile: UserProfile;
  workouts: Workout[];
  activityLogs: ActivityLog[];
  mealPlans: MealPlanDay[];
  onAskCoachPlanDate: (prompt: string) => void;
  onOpenOutdoorWaterOrder: () => void;
}

export const TrainingCalendarPanel: React.FC<TrainingCalendarPanelProps> = ({
  profile,
  workouts,
  activityLogs,
  mealPlans,
  onAskCoachPlanDate,
  onOpenOutdoorWaterOrder,
}) => {
  const today = useMemo(() => new Date(), []);
  const todayIso = toIsoDate(today);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedIso, setSelectedIso] = useState(todayIso);

  // Quick plan workout for exact date
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<WorkoutType>('biegowy');
  const [newDuration, setNewDuration] = useState(45);
  const [newIntensity, setNewIntensity] = useState<WorkoutIntensity>('umiarkowana');
  const [newTime, setNewTime] = useState('17:30');
  const [isOutdoor, setIsOutdoor] = useState(true);
  const [savingPlan, setSavingPlan] = useState(false);

  const calendarCells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const startOffset = getMondayDayIndex(first);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ date: Date | null; iso: string }> = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push({ date: null, iso: `empty_start_${i}` });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dt = new Date(viewYear, viewMonth, d);
      cells.push({ date: dt, iso: toIsoDate(dt) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ date: null, iso: `empty_end_${cells.length}` });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedIso.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }, [selectedIso]);

  const selectedDayOfWeek = getMondayDayIndex(selectedDateObj);

  const getWorkoutsForDate = (iso: string, dow: number) =>
    workouts.filter((w) => (w.scheduledDate ? w.scheduledDate === iso : w.dayOfWeek === dow));

  const getLogsForDate = (iso: string) =>
    activityLogs.filter((l) => l.completedAt.startsWith(iso));

  const selectedWorkouts = getWorkoutsForDate(selectedIso, selectedDayOfWeek);
  const selectedLogs = getLogsForDate(selectedIso);
  const selectedMealPlan = mealPlans.find((mp) => mp.dayIndex === selectedDayOfWeek);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleScheduleForDate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSavingPlan(true);
    try {
      await saveWorkout(profile.uid, {
        title: newTitle.trim(),
        dayOfWeek: selectedDayOfWeek,
        scheduledDate: selectedIso,
        type: newType,
        durationMin: Math.max(5, Number(newDuration) || 45),
        intensity: newIntensity,
        status: 'zaplanowany',
        reminderTime: newTime,
        notes: isOutdoor
          ? 'Trening plenerowy — dostępna ekspresowa dostawa wody MK Express.'
          : 'Trening stacjonarny / klubowy.',
        exercises: [
          {
            id: `ex_${Date.now()}_1`,
            name: isOutdoor ? 'Rozgrzewka dynamiczna w terenie' : 'Rozgrzewka stawowa',
            sets: 1,
            reps: '10 min',
            restSec: 30,
          },
          {
            id: `ex_${Date.now()}_2`,
            name: newTitle.trim(),
            sets: newType === 'siłowy' ? 4 : 1,
            reps: newType === 'siłowy' ? '10' : `${Math.max(10, newDuration - 10)} min`,
            restSec: 60,
          },
        ],
      });
      setNewTitle('');
    } finally {
      setSavingPlan(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5">
      {/* Monthly Grid */}
      <div className="lg:col-span-8 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-5 h-5 text-[#0F2E5C]" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-2 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-[#26344B] hover:border-[#0F2E5C] cursor-pointer"
              aria-label="Poprzedni miesiąc"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setViewYear(today.getFullYear());
                setViewMonth(today.getMonth());
                setSelectedIso(todayIso);
              }}
              className="px-3 py-1.5 rounded-xl border border-[#C9D1DC] bg-white text-xs font-semibold text-[#091D3A] hover:border-[#0F2E5C] cursor-pointer"
            >
              Dziś
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-2 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-[#26344B] hover:border-[#0F2E5C] cursor-pointer"
              aria-label="Następny miesiąc"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-[#5E6C82]">
          {DAY_SHORT.map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2">
          {calendarCells.map((cell) => {
            if (!cell.date) {
              return <div key={cell.iso} className="min-h-[82px] rounded-xl bg-[#F8F9FB]/60" />;
            }
            const dow = getMondayDayIndex(cell.date);
            const dayW = getWorkoutsForDate(cell.iso, dow);
            const dayL = getLogsForDate(cell.iso);
            const isSelected = cell.iso === selectedIso;
            const isToday = cell.iso === todayIso;
            const hasExact = dayW.some((w) => w.scheduledDate === cell.iso);

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setSelectedIso(cell.iso)}
                className={`min-h-[82px] p-2 rounded-xl border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#E9EEF5] border-2 border-[#0F2E5C]'
                    : isToday
                      ? 'bg-[#F0F4FA] border-[#0F2E5C]/60'
                      : 'bg-[#F2F4F8] border-[#C9D1DC] hover:border-[#0F2E5C]'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`text-xs font-mono tabular-nums font-bold ${
                      isToday ? 'text-[#0F2E5C]' : 'text-[#0B162C]'
                    }`}
                  >
                    {cell.date.getDate()}
                  </span>
                  {dayL.length > 0 && (
                    <span
                      title={`Ukończone wpisy: ${dayL.length}`}
                      className="w-2 h-2 rounded-full bg-[#15803D]"
                    />
                  )}
                </div>

                {dayW.length > 0 ? (
                  <div className="space-y-0.5 w-full">
                    <span
                      className={`block text-[10px] font-semibold truncate px-1.5 py-0.5 rounded ${
                        hasExact
                          ? 'bg-[#0F2E5C] text-white'
                          : 'bg-white border border-[#B8C4D4] text-[#091D3A]'
                      }`}
                    >
                      {dayW[0].title}
                    </span>
                    {dayW.length > 1 && (
                      <span className="block text-[9px] text-[#5E6C82] font-medium">
                        +{dayW.length - 1} więcej
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-[10px] text-[#8B97AA]">Regeneracja</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#D8DFE8] text-[11px] text-[#5E6C82]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#0F2E5C]" /> Trening na konkretną datę
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-white border border-[#B8C4D4]" /> Cykl tygodniowy
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#15803D]" /> Wykonany wpis w dzienniku
          </span>
        </div>
      </div>

      {/* Selected Day Planner */}
      <div className="lg:col-span-4 space-y-5">
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <div>
            <p className="text-xs font-semibold text-[#0F2E5C]">{DAY_NAMES[selectedDayOfWeek]}</p>
            <h3 className="font-display text-lg font-bold text-[#0B162C]">
              {selectedDateObj.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })}
            </h3>
          </div>

          {/* Diet sync chip */}
          <div className="rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] p-3 text-xs space-y-1">
            <p className="font-semibold text-[#0B162C] flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5 text-[#0F2E5C]" />
              Koordynacja dietetyczna dnia
            </p>
            {selectedMealPlan ? (
              <p className="text-[#435166] font-mono tabular-nums">
                {selectedMealPlan.meals.length} posiłków · {selectedMealPlan.targetCalories} kcal (cel AI)
              </p>
            ) : (
              <p className="text-[#5E6C82]">
                Cel bazowy: {profile.dailyCaloriesTarget} kcal ·{' '}
                {selectedWorkouts.length > 0 ? 'dzień treningowy (+węglowodany)' : 'dzień regeneracji'}
              </p>
            )}
          </div>

          {/* Workouts */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#26344B]">
              Zaplanowane treningi ({selectedWorkouts.length})
            </p>
            {selectedWorkouts.length > 0 ? (
              selectedWorkouts.map((w) => (
                <div
                  key={w.id}
                  className="p-3 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0B162C] truncate">{w.title}</p>
                    <p className="text-[11px] text-[#5E6C82] font-mono tabular-nums">
                      {w.type} · {w.durationMin} min · {w.intensity}
                      {w.reminderTime ? ` · ${w.reminderTime}` : ''}
                    </p>
                    {w.notes?.toLowerCase().includes('plener') && (
                      <button
                        type="button"
                        onClick={onOpenOutdoorWaterOrder}
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F2E5C] hover:underline cursor-pointer"
                      >
                        <Droplets className="w-3 h-3" />
                        Zamów wodę na ten trening (MK Express)
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteUserDoc(profile.uid, 'workouts', w.id)}
                    className="p-1 text-[#8B97AA] hover:text-[#DC2626] cursor-pointer"
                    aria-label="Usuń trening"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            ) : (
              <p className="text-xs text-[#5E6C82]">Brak zaplanowanych sesji — dzień regeneracji.</p>
            )}
          </div>

          {selectedLogs.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#D8DFE8]">
              <p className="text-xs font-semibold text-[#15803D]">
                Wykonano tego dnia ({selectedLogs.length})
              </p>
              {selectedLogs.map((l) => (
                <div
                  key={l.id}
                  className="px-3 py-2 rounded-lg bg-[#EAF7EE] border border-[#BBF7D0] text-[11px] text-[#166534] flex items-center justify-between gap-2"
                >
                  <span className="truncate font-medium">{l.workoutTitle}</span>
                  <span className="font-mono shrink-0">{l.durationMin} min</span>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              onAskCoachPlanDate(
                `Zaplanuj indywidualny trening na ${selectedIso} (${DAY_NAMES[selectedDayOfWeek]}) dopasowany do mojego celu "${profile.primaryGoal}" oraz zaproponuj nawodnienie i przekąskę proteinową z MK Express.`
              )
            }
            className="w-full py-2 px-3 rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] text-[#091D3A] text-xs font-semibold hover:bg-[#0F2E5C] hover:text-white transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Poproś AI Trenera o plan na ten dzień</span>
          </button>
        </div>

        {/* Add Workout to Exact Date */}
        <form
          onSubmit={handleScheduleForDate}
          className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
        >
          <h3 className="font-display text-sm font-bold text-[#0B162C]">
            Zaplanuj trening na {selectedIso}
          </h3>
          <input
            type="text"
            required
            maxLength={120}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="np. Bieg 8 km w parku / FBW"
            className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as WorkoutType)}
              className="rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-2.5 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            >
              <option value="biegowy">Biegowy</option>
              <option value="siłowy">Siłowy</option>
              <option value="interwały">Interwały</option>
              <option value="mobilność">Mobilność</option>
              <option value="regeneracja">Regeneracja</option>
              <option value="zawody">Zawody</option>
            </select>
            <select
              value={newIntensity}
              onChange={(e) => setNewIntensity(e.target.value as WorkoutIntensity)}
              className="rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-2.5 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            >
              <option value="niska">Niska</option>
              <option value="umiarkowana">Umiarkowana</option>
              <option value="wysoka">Wysoka</option>
              <option value="maksymalna">Maksymalna</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={5}
              max={480}
              value={newDuration}
              onChange={(e) => setNewDuration(Number(e.target.value))}
              className="rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-2.5 py-2 text-xs font-mono text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              placeholder="Minuty"
            />
            <input
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              className="rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-2.5 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[#26344B] cursor-pointer">
            <input
              type="checkbox"
              checked={isOutdoor}
              onChange={(e) => setIsOutdoor(e.target.checked)}
              className="rounded accent-[#0F2E5C]"
            />
            <span>Trening plenerowy (szybka dostawa wody MK Express)</span>
          </label>
          <button
            type="submit"
            disabled={savingPlan}
            className="w-full py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] disabled:opacity-50 cursor-pointer"
          >
            {savingPlan ? 'Planowanie...' : 'Dodaj do kalendarium'}
          </button>
        </form>
      </div>
    </div>
  );
};

/* ============================================================================
   3. SYSTEM DIETETYCZNY I KONFIGURATOR POSIŁKÓW AI
   ============================================================================ */


interface AiDietConfiguratorPanelProps {
  profile: UserProfile;
  workouts: Workout[];
  mealPlans: MealPlanDay[];
  onOpenFullNutrition?: () => void;
}

export const AiDietConfiguratorPanel: React.FC<AiDietConfiguratorPanelProps> = ({
  profile,
  workouts,
  mealPlans,
  onOpenFullNutrition,
}) => {
  const [goalMode, setGoalMode] = useState<NonNullable<DietConfigOptions['goalMode']>>('rekompozycja');
  const [trainingTime, setTrainingTime] = useState<NonNullable<DietConfigOptions['trainingTime']>>('wieczor');
  const [caloriesTarget, setCaloriesTarget] = useState(profile.dailyCaloriesTarget || 2400);
  const [mealsPerDay, setMealsPerDay] = useState(Math.min(6, Math.max(3, profile.mealsPerDay || 5)));
  const [proteinPct, setProteinPct] = useState(30);
  const [carbsPct, setCarbsPct] = useState(44);
  const [trainingBonus, setTrainingBonus] = useState(200);
  const [restDelta, setRestDelta] = useState(150);
  const [dietStyle, setDietStyle] = useState(profile.dietPreferences || 'zbilansowana sportowa');
  const [allergiesText, setAllergiesText] = useState((profile.allergies || []).join(', '));
  const [exclusionsText, setExclusionsText] = useState((profile.exclusions || []).join(', '));
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { fatPct, proteinG, carbsG, fatG, proteinPerKg } = calculateMacroBreakdown(
    caloriesTarget,
    proteinPct,
    carbsPct,
    profile.weightKg
  );
  const { trainingDayKcal, restDayKcal } = calculateDayCalorieTargets(
    caloriesTarget,
    trainingBonus,
    restDelta
  );

  const applyPreset = (preset: (typeof GOAL_PRESETS)[number]) => {
    setGoalMode(preset.id);
    setProteinPct(preset.proteinPct);
    setCarbsPct(preset.carbsPct);
    setTrainingBonus(preset.bonusKcal);
    setRestDelta(preset.restDelta);
  };

  const persistProfilePrefs = async () => {
    const allergies = parseDietExclusionsList(allergiesText, 20);
    const exclusions = parseDietExclusionsList(exclusionsText, 30);
    const clampedKcal = clampCalorieTarget(caloriesTarget);
    await upsertUserProfile(
      profile.uid,
      profile.email,
      {
        dailyCaloriesTarget: clampedKcal,
        mealsPerDay,
        dietPreferences: dietStyle.trim() || 'zbilansowana sportowa',
        allergies,
        exclusions,
      },
      false
    );
    return { allergies, exclusions };
  };

  const handleSaveConfigOnly = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await persistProfilePrefs();
      setNotice('Zapisano parametry dietetyczne w Twoim profilu.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać parametrów.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateConfiguredPlan = async () => {
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const { allergies, exclusions } = await persistProfilePrefs();
      const updatedProfile: UserProfile = {
        ...profile,
        dailyCaloriesTarget: clampCalorieTarget(caloriesTarget),
        mealsPerDay,
        dietPreferences: dietStyle.trim() || 'zbilansowana sportowa',
        allergies,
        exclusions,
      };
      const res = await api.generateMealPlan(updatedProfile, workouts, {
        goalMode,
        trainingTime,
        proteinPct,
        carbsPct,
        fatPct,
        trainingDayBonusKcal: trainingBonus,
        restDayDeltaKcal: restDelta,
      });
      const formatted = (res.days || []).map((d, idx) => ({
        dayIndex: typeof d.dayIndex === 'number' ? d.dayIndex : idx,
        dayName: d.dayName || DAY_NAMES[idx] || `Dzień ${idx + 1}`,
        targetCalories: Math.min(8000, Math.max(1000, Math.round(d.targetCalories || caloriesTarget))),
        meals: (d.meals || []).map((m, mIdx) => ({
          ...m,
          id: m.id || `meal_${idx}_${mIdx}_${Date.now()}`,
        })),
      }));
      await saveMealPlanDays(profile.uid, formatted);
      setNotice(`Wygenerowano i zapisano 7-dniowy jadłospis AI (${mealsPerDay} posiłków dziennie, makro ${proteinPct}/${carbsPct}/${fatPct}%).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd generowania jadłospisu AI.');
    } finally {
      setGenerating(false);
    }
  };

  const todayDow = getMondayDayIndex(new Date());
  const todayPlan = mealPlans.find((d) => d.dayIndex === todayDow) || mealPlans[0];

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#EAF7EE] px-4 py-3 text-xs font-medium text-[#166534] flex flex-wrap items-center justify-between gap-2">
          <span>{notice}</span>
          {onOpenFullNutrition && (
            <button
              type="button"
              onClick={onOpenFullNutrition}
              className="font-bold text-[#091D3A] underline cursor-pointer"
            >
              Otwórz pełny plan 7-dniowy →
            </button>
          )}
        </div>
      )}

      {/* Goal presets */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Utensils className="w-5 h-5 text-[#0F2E5C]" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">
              Konfigurator systemu dietetycznego AI
            </h2>
          </div>
          <span className="text-xs text-[#5E6C82]">
            Zsynchronizowany z {workouts.length} treningami w Twoim kalendarium
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {GOAL_PRESETS.map((p) => {
            const active = goalMode === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E9EEF5] border-[#0F2E5C] text-[#091D3A]'
                    : 'bg-[#F2F4F8] border-[#C9D1DC] text-[#26344B] hover:border-[#0F2E5C]'
                }`}
              >
                <p className="text-xs font-bold">{p.label}</p>
                <p className="text-[11px] font-mono tabular-nums mt-1 text-[#0F2E5C]">
                  B {p.proteinPct}% · W {p.carbsPct}% · T {p.fatPct}%
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid lg:grid-cols-12 gap-5 pt-2">
          <div className="lg:col-span-7 space-y-4">
            <div className="grid sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#435166]">Kalorie bazowe (kcal)</span>
                <input
                  type="number"
                  min={1200}
                  max={7000}
                  step={50}
                  value={caloriesTarget}
                  onChange={(e) => setCaloriesTarget(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm font-mono tabular-nums text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#435166]">Dzień treningowy (+kcal)</span>
                <input
                  type="number"
                  min={0}
                  max={900}
                  step={50}
                  value={trainingBonus}
                  onChange={(e) => setTrainingBonus(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm font-mono tabular-nums text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#435166]">Dzień regeneracji (−kcal)</span>
                <input
                  type="number"
                  min={0}
                  max={600}
                  step={50}
                  value={restDelta}
                  onChange={(e) => setRestDelta(Number(e.target.value))}
                  className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm font-mono tabular-nums text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                />
              </label>
            </div>

            {/* Sliders for macros */}
            <div className="rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[#0B162C]">
                <span>Rozkład makroskładników AI</span>
                <span className="font-mono text-[#091D3A]">
                  B {proteinPct}% / W {carbsPct}% / T {fatPct}%
                </span>
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-[#435166]">
                  <span>Białko ({proteinG} g · {proteinPerKg} g/kg mc)</span>
                  <span className="font-mono font-semibold text-[#0F2E5C]">{proteinPct}%</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={45}
                  value={proteinPct}
                  onChange={(e) => {
                    const nextP = Number(e.target.value);
                    setProteinPct(nextP);
                    if (nextP + carbsPct > 85) {
                      setCarbsPct(Math.max(15, 85 - nextP));
                    }
                  }}
                  className="w-full accent-[#0F2E5C]"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-[#435166]">
                  <span>Węglowodany ({carbsG} g)</span>
                  <span className="font-mono font-semibold text-[#0F2E5C]">{carbsPct}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={65}
                  value={carbsPct}
                  onChange={(e) => {
                    const nextC = Number(e.target.value);
                    setCarbsPct(Math.min(nextC, 85 - proteinPct));
                  }}
                  className="w-full accent-[#0F2E5C]"
                />
              </label>
              <div className="flex h-2.5 rounded-full overflow-hidden border border-[#B9C3D1]">
                <div className="bg-[#0F2E5C]" style={{ width: `${proteinPct}%` }} />
                <div className="bg-[#2A528A]" style={{ width: `${carbsPct}%` }} />
                <div className="bg-[#8B97AA]" style={{ width: `${fatPct}%` }} />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[#435166]">Liczba posiłków dziennie</span>
                <div className="grid grid-cols-4 gap-2">
                  {[3, 4, 5, 6].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setMealsPerDay(cnt)}
                      className={`py-2 rounded-xl text-xs font-bold font-mono border cursor-pointer transition-colors ${
                        mealsPerDay === cnt
                          ? 'bg-[#0F2E5C] text-white border-[#0F2E5C]'
                          : 'bg-[#F2F4F8] text-[#26344B] border-[#C9D1DC] hover:border-[#0F2E5C]'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[#435166]">Typowa pora treningu</span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'rano', label: 'Rano' },
                      { id: 'poludnie', label: 'Południe' },
                      { id: 'wieczor', label: 'Wieczór' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTrainingTime(t.id)}
                      className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                        trainingTime === t.id
                          ? 'bg-[#0F2E5C] text-white border-[#0F2E5C]'
                          : 'bg-[#F2F4F8] text-[#26344B] border-[#C9D1DC] hover:border-[#0F2E5C]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#435166]">Styl żywienia</span>
                <select
                  value={dietStyle}
                  onChange={(e) => setDietStyle(e.target.value)}
                  className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                >
                  <option value="zbilansowana sportowa">Zbilansowana sportowa</option>
                  <option value="wysokobiałkowa">Wysokobiałkowa</option>
                  <option value="wegetariańska sportowa">Wegetariańska sportowa</option>
                  <option value="śródziemnomorska">Śródziemnomorska</option>
                  <option value="low-carb sport">Low-carb sport</option>
                  <option value="bezglutenowa sportowa">Bezglutenowa sportowa</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#435166]">Alergie (wykluczenie AI)</span>
                <input
                  type="text"
                  value={allergiesText}
                  onChange={(e) => setAllergiesText(e.target.value)}
                  placeholder="np. orzechy, laktoza"
                  className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#435166]">Wykluczone produkty</span>
                <input
                  type="text"
                  value={exclusionsText}
                  onChange={(e) => setExclusionsText(e.target.value)}
                  placeholder="np. owoce morza, cebula"
                  className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                />
              </label>
            </div>
          </div>

          {/* Live Summary & Slots Preview */}
          <div className="lg:col-span-5 rounded-2xl bg-[#F2F4F8] border border-[#C9D1DC] p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[#0F2E5C]">
                Podgląd dziennego celu AI
              </p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-white border border-[#C9D1DC] p-2.5">
                  <p className="text-[11px] text-[#5E6C82]">Białko</p>
                  <p className="text-base font-bold font-mono text-[#091D3A]">{proteinG} g</p>
                </div>
                <div className="rounded-xl bg-white border border-[#C9D1DC] p-2.5">
                  <p className="text-[11px] text-[#5E6C82]">Węgle</p>
                  <p className="text-base font-bold font-mono text-[#0B162C]">{carbsG} g</p>
                </div>
                <div className="rounded-xl bg-white border border-[#C9D1DC] p-2.5">
                  <p className="text-[11px] text-[#5E6C82]">Tłuszcze</p>
                  <p className="text-base font-bold font-mono text-[#0B162C]">{fatG} g</p>
                </div>
              </div>

              <div className="text-xs text-[#26344B] space-y-1 pt-1">
                <p>
                  Dzień treningowy:{' '}
                  <strong className="font-mono text-[#091D3A]">{trainingDayKcal} kcal</strong>
                </p>
                <p>
                  Dzień regeneracji:{' '}
                  <strong className="font-mono text-[#0B162C]">{restDayKcal} kcal</strong>
                </p>
              </div>

              <div className="pt-2 border-t border-[#D8DFE8] space-y-1.5">
                <p className="text-xs font-semibold text-[#0B162C]">Sloty posiłków ({mealsPerDay}):</p>
                <div className="flex flex-wrap gap-1.5">
                  {getMealSlotsForCount(mealsPerDay).map((slot) => (
                    <span
                      key={slot}
                      className="px-2.5 py-1 rounded-lg bg-white border border-[#C9D1DC] text-[11px] font-medium text-[#26344B]"
                    >
                      {slot}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerateConfiguredPlan}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <Sparkles className="w-4 h-4" />
                <span>{generating ? 'Generowanie jadłospisu (7 dni)...' : 'Wygeneruj 7-dniowy jadłospis AI'}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveConfigOnly}
                className="w-full py-2 px-4 rounded-xl bg-white border border-[#C9D1DC] text-[#26344B] font-semibold text-xs hover:border-[#0F2E5C] hover:text-[#091D3A] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Zapisywanie...' : 'Zapisz samą konfigurację w profilu'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Today's active plan preview */}
      {todayPlan && (
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#0B162C]">
              Aktualny jadłospis na dziś ({todayPlan.dayName})
            </h3>
            {onOpenFullNutrition && (
              <button
                type="button"
                onClick={onOpenFullNutrition}
                className="text-xs font-semibold text-[#0F2E5C] hover:underline cursor-pointer"
              >
                Zobacz przepisy i wszystkie 7 dni →
              </button>
            )}
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {todayPlan.meals.map((m) => (
              <div key={m.id} className="p-3.5 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#0F2E5C]">{m.slot}</span>
                  <span className="text-[#5E6C82] inline-flex items-center gap-1 font-mono">
                    <Clock className="w-3 h-3" /> {m.prepTimeMin}m
                  </span>
                </div>
                <p className="text-xs font-bold text-[#0B162C] leading-snug">{m.title}</p>
                <p className="text-[11px] font-mono tabular-nums text-[#435166]">
                  {m.calories} kcal · B {m.proteinG}g · W {m.carbsG}g · T {m.fatG}g
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   4. MK EXPRESS API & ZAMAWIANIE WODY W PLENERZE + ODŻYWEK / KANAPEK / PRZEKĄSEK
   ============================================================================ */
interface MkExpressCoachOrderPanelProps {
  profile: UserProfile;
  workouts: Workout[];
  activityLogs: ActivityLog[];
  wearableSamples: WearableSample[];
  orders: EcosystemOrder[];
  initialCart?: OrderItem[];
  onConsumeInitialCart?: () => void;
}

export const MkExpressCoachOrderPanel: React.FC<MkExpressCoachOrderPanelProps> = ({
  profile,
  workouts,
  activityLogs,
  wearableSamples,
  orders,
  initialCart,
  onConsumeInitialCart,
}) => {
  const [catalog, setCatalog] = useState<EcosystemCatalogResponse | null>(null);
  const [mkStatus, setMkStatus] = useState<MkExpressStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // AI Recommendations state
  const [focusWorkoutId, setFocusWorkoutId] = useState<string>(workouts[0]?.id || '');
  const [isOutdoor, setIsOutdoor] = useState(true);
  const [ambientTempC, setAmbientTempC] = useState(21);
  const [aiRecs, setAiRecs] = useState<CoachRecommendationsResponse | null>(null);
  const [loadingRecs, setLoadingRecs] = useState(false);

  // Cart & Delivery state
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [deliveryMode, setDeliveryMode] = useState<'outdoor_gps' | 'address' | 'pickup_point'>('outdoor_gps');
  const [deliveryAddress, setDeliveryAddress] = useState(
    `${profile.privacySettings?.sosRegionLabel || 'Warszawa Centrum'} — trasa plenerowa`
  );
  const [landmark, setLandmark] = useState('');
  const [gpsConsent, setGpsConsent] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastDispatch, setLastDispatch] = useState<MkExpressOutdoorOrderResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const wearableSummary = useMemo(() => buildWearableCoachSummary(wearableSamples), [wearableSamples]);

  useEffect(() => {
    if (initialCart && initialCart.length > 0) {
      setCart((prev) => {
        const merged = [...prev];
        for (const it of initialCart) {
          const found = merged.find((m) => m.productId === it.productId);
          if (found) found.quantity += it.quantity;
          else merged.push({ ...it });
        }
        return merged;
      });
      onConsumeInitialCart?.();
    }
  }, [initialCart, onConsumeInitialCart]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const [cat, status] = await Promise.all([api.getEcosystemCatalog(), api.getMkExpressStatus()]);
        if (active) {
          setCatalog(cat);
          setMkStatus(status);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Błąd ładowania API MK Express.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const mkProducts = useMemo(
    () => (catalog?.products || []).filter((p) => p.provider === 'microkropelka' || p.provider === 'mk_express'),
    [catalog]
  );

  const productMap = useMemo(() => new Map(mkProducts.map((p) => [p.id, p])), [mkProducts]);

  const filteredProducts = useMemo(() => {
    if (categoryFilter === 'all') return mkProducts;
    if (categoryFilter === 'plener') return mkProducts.filter((p) => p.outdoorReady);
    if (categoryFilter === 'woda') return mkProducts.filter((p) => p.subCategory === 'woda_plener' || p.subCategory === 'izotonik');
    if (categoryFilter === 'bialko') return mkProducts.filter((p) => p.subCategory === 'bialko' || p.subCategory === 'odzywka');
    if (categoryFilter === 'kanapka') return mkProducts.filter((p) => p.subCategory === 'kanapka');
    if (categoryFilter === 'przekaska') return mkProducts.filter((p) => p.subCategory === 'przekaska' || p.subCategory === 'zestaw');
    return mkProducts;
  }, [mkProducts, categoryFilter]);

  const addProduct = (product: CatalogProduct, qty = 1) => {
    setLastDispatch(null);
    setCart((prev) => {
      const ex = prev.find((i) => i.productId === product.id);
      if (ex) {
        return prev.map((i) => (i.productId === product.id ? { ...i, quantity: Math.min(30, i.quantity + qty) } : i));
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          quantity: qty,
          unitPricePln: product.pricePln,
          category: product.category,
        },
      ];
    });
  };

  const handleFetchAiRecs = async () => {
    setLoadingRecs(true);
    setError(null);
    try {
      const fw = workouts.find((w) => w.id === focusWorkoutId) || workouts[0] || null;
      const recentAvgRpe =
        activityLogs.length > 0
          ? Number((activityLogs.slice(0, 5).reduce((a, b) => a + b.rpe, 0) / Math.min(5, activityLogs.length)).toFixed(1))
          : null;
      const res = await api.getCoachRecommendations({
        profile,
        focusWorkout: fw
          ? { title: fw.title, type: fw.type, durationMin: fw.durationMin, intensity: fw.intensity }
          : null,
        isOutdoor,
        ambientTempC,
        recentAvgRpe,
        wearableSummary,
      });
      setAiRecs(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się wygenerować zaleceń AI.');
    } finally {
      setLoadingRecs(false);
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setError('Przeglądarka nie obsługuje geolokalizacji GPS.');
      return;
    }
    setLocatingGps(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setGpsCoords({ lat, lng });
        setGpsConsent(true);
        setDeliveryMode('outdoor_gps');
        setDeliveryAddress(`Punkt GPS plener: ${lat}, ${lng}`);
        setLocatingGps(false);
      },
      () => {
        setError('Nie udało się pobrać pozycji GPS — wpisz nazwę parku, alei lub adres ręcznie.');
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleDispatchOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setSubmitting(true);
    setError(null);
    setLastDispatch(null);
    try {
      const region = profile.privacySettings?.sosRegionLabel || 'Warszawa Centrum';
      const fullAddressLabel = `${deliveryAddress.trim()}${landmark.trim() ? ` (${landmark.trim()})` : ''}`.slice(0, 200);
      const res = await api.submitMkExpressOutdoorOrder({
        items: cart,
        deliveryMode,
        deliveryAddress: deliveryAddress.trim(),
        landmark: landmark.trim() || undefined,
        region,
        gpsConsent: deliveryMode === 'outdoor_gps' && gpsConsent,
        gps: deliveryMode === 'outdoor_gps' && gpsConsent ? gpsCoords : null,
        workoutContext: isOutdoor ? 'plener' : aiRecs ? 'zalecenie_ai' : 'silownia',
      });

      await saveEcosystemOrder(
        profile.uid,
        {
          provider: 'mk_express',
          items: cart,
          totalPln: res.totalPln,
          deliveryAddress: `[${res.dispatchId}] ${fullAddressLabel}`.slice(0, 200),
          status: res.status,
          mode: res.mode,
        },
        region
      );
      setLastDispatch(res);
      setCart([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd wysyłania zamówienia MK Express.');
    } finally {
      setSubmitting(false);
    }
  };

  const cartTotal = cart.reduce((acc, i) => acc + i.quantity * i.unitPricePln, 0);

  return (
    <div className="space-y-5">
      {/* MK Express API Status Strip */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] flex items-center justify-center text-[#0F2E5C] shrink-0">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-[#0B162C]">
                Połączenie API: {mkStatus?.label || 'MK Express Courier API'}
              </p>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                  mkStatus?.mode === 'live'
                    ? 'bg-[#EAF7EE] border-[#BBF7D0] text-[#15803D]'
                    : 'bg-[#E9EEF5] border-[#B8C4D4] text-[#091D3A]'
                }`}
              >
                {mkStatus?.mode === 'live' ? 'Aktywne API (LIVE)' : 'Tryb demonstracyjny API'}
              </span>
            </div>
            <p className="text-xs text-[#5E6C82] mt-0.5">
              Obsługa dostaw wody w plener (GPS), odżywek, białek, kanapek i przekąsek proteinowych · Endpoint{' '}
              <span className="font-mono text-[#26344B]">/api/mk-express/outdoor-order</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-[#091D3A] font-medium">
          <ShieldCheck className="w-4 h-4 text-[#0F2E5C]" />
          <span>Zero danych medycznych w payloadzie</span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      {lastDispatch && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-[#EAF7EE] p-4 space-y-2 text-xs text-[#166534]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold flex items-center gap-1.5 text-sm">
              <CheckCircle2 className="w-4 h-4" />
              {lastDispatch.message}
            </p>
            <span className="font-mono font-bold px-2.5 py-0.5 rounded-lg bg-white border border-[#BBF7D0]">
              ETA ~{lastDispatch.estimatedMinutes} min · {lastDispatch.totalPln.toFixed(2)} zł
            </span>
          </div>
          <p className="text-[11px] text-[#15803D] font-mono">
            API Payload: provider={lastDispatch.forwardedPayloadPreview.provider} · tryb=
            {lastDispatch.forwardedPayloadPreview.deliveryMode} · szt=
            {lastDispatch.forwardedPayloadPreview.itemCount} · gps=
            {lastDispatch.forwardedPayloadPreview.gpsAttached ? 'TAK' : 'NIE'} · daneZdrowotne=NIE
          </p>
        </div>
      )}

      {/* AI Coach Personalized Recommendations Box */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B162C] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#0F2E5C]" />
              Zalecenia AI Trenera — woda, białko, kanapki i przekąski
            </h2>
            <p className="text-xs text-[#5E6C82]">
              AI dobiera nawodnienie i odżywki pod Twój trening, temperaturę w plenerze, cel i alergie.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingRecs || loading}
            onClick={handleFetchAiRecs}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] disabled:opacity-60 cursor-pointer shadow-xs"
          >
            <Sparkles className="w-4 h-4" />
            <span>{loadingRecs ? 'Analizowanie treningu...' : 'Dobierz zestaw przez AI Trenera'}</span>
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 items-end">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#435166]">Trening do dopasowania</span>
            <select
              value={focusWorkoutId}
              onChange={(e) => setFocusWorkoutId(e.target.value)}
              className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            >
              {workouts.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title} ({w.durationMin} min, {w.intensity})
                </option>
              ))}
              {workouts.length === 0 && <option value="">Ogólny dzień treningowy</option>}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#435166]">Temperatura w plenerze (°C)</span>
            <input
              type="number"
              min={-15}
              max={45}
              value={ambientTempC}
              onChange={(e) => setAmbientTempC(Number(e.target.value))}
              className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs font-mono text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-2 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] px-3 py-2 text-xs font-medium text-[#0B162C] cursor-pointer">
            <input
              type="checkbox"
              checked={isOutdoor}
              onChange={(e) => setIsOutdoor(e.target.checked)}
              className="accent-[#0F2E5C]"
            />
            <span>Trening plenerowy (na zewnątrz)</span>
          </label>
        </div>

        {aiRecs && (
          <div className="rounded-2xl bg-[#E9EEF5]/70 border border-[#B8C4D4] p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-2xl">
                <p className="text-xs font-bold text-[#091D3A]">Rekomendacja AI Trenera MK</p>
                <p className="text-xs text-[#0B162C] leading-relaxed">{aiRecs.summary}</p>
                <p className="text-[11px] text-[#26344B]">{aiRecs.postWorkoutWindowNote}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  for (const rec of aiRecs.recommendations) {
                    const p = productMap.get(rec.productId);
                    if (p) addProduct(p, rec.quantity || 1);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer shrink-0"
              >
                Dodaj cały zestaw AI do koszyka
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="bg-white border border-[#B8C4D4] rounded-xl p-2.5">
                <p className="text-[10px] text-[#5E6C82]">Nawodnienie / dzień</p>
                <p className="text-sm font-bold font-mono text-[#091D3A]">{aiRecs.hydrationTargetMl} ml</p>
              </div>
              <div className="bg-white border border-[#B8C4D4] rounded-xl p-2.5">
                <p className="text-[10px] text-[#5E6C82]">Woda w plenerze / h</p>
                <p className="text-sm font-bold font-mono text-[#0F2E5C]">{aiRecs.outdoorWaterMlPerHour} ml</p>
              </div>
              <div className="bg-white border border-[#B8C4D4] rounded-xl p-2.5">
                <p className="text-[10px] text-[#5E6C82]">Cel białka / dzień</p>
                <p className="text-sm font-bold font-mono text-[#0B162C]">{aiRecs.proteinTargetG} g</p>
              </div>
              <div className="bg-white border border-[#B8C4D4] rounded-xl p-2.5">
                <p className="text-[10px] text-[#5E6C82]">Węglowodany / dzień</p>
                <p className="text-sm font-bold font-mono text-[#0B162C]">{aiRecs.carbsTargetG} g</p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {aiRecs.recommendations.map((rec) => {
                const prod = productMap.get(rec.productId);
                if (!prod) return null;
                return (
                  <div
                    key={rec.productId}
                    className="bg-white border border-[#C9D1DC] rounded-xl p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase text-[#0F2E5C]">{rec.timing}</span>
                      <p className="text-xs font-bold text-[#0B162C] truncate">{prod.name}</p>
                      <p className="text-[11px] text-[#5E6C82] line-clamp-2">{rec.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addProduct(prod, rec.quantity || 1)}
                      className="px-3 py-1.5 rounded-lg bg-[#0F2E5C] text-white text-[11px] font-semibold hover:bg-[#0A2144] shrink-0 cursor-pointer"
                    >
                      + {rec.quantity}× ({prod.pricePln.toFixed(0)} zł)
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Catalog + Cart */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'Wszystkie MK Express' },
              { id: 'plener', label: 'Gotowe w plener' },
              { id: 'woda', label: 'Woda i izotoniki' },
              { id: 'bialko', label: 'Proteiny i odżywki' },
              { id: 'kanapka', label: 'Kanapki sportowe' },
              { id: 'przekaska', label: 'Przekąski proteinowe' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCategoryFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  categoryFilter === f.id
                    ? 'bg-[#0F2E5C] text-white border-[#0F2E5C]'
                    : 'bg-white text-[#26344B] border-[#C9D1DC] hover:border-[#0F2E5C]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-8 text-xs text-[#5E6C82]">
              Ładowanie katalogu MK Express...
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  className="bg-white border border-[#C9D1DC] rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)] hover:border-[#B8C4D4] transition-colors"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#0F2E5C] inline-flex items-center gap-1">
                        {p.category === 'woda' ? <Droplets className="w-3.5 h-3.5" /> : <Sandwich className="w-3.5 h-3.5" />}
                        {p.subCategory === 'woda_plener'
                          ? 'Woda plenerowa'
                          : p.subCategory === 'izotonik'
                            ? 'Izotonik'
                            : p.subCategory === 'bialko'
                              ? 'Białko / Proteina'
                              : p.subCategory === 'odzywka'
                                ? 'Odżywka'
                                : p.subCategory === 'kanapka'
                                  ? 'Kanapka sportowa'
                                  : p.subCategory === 'przekaska'
                                    ? 'Przekąska proteinowa'
                                    : 'Zestaw MK'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#EAF7EE] border border-[#BBF7D0] text-[#15803D] font-semibold">
                        {p.deliveryEta.replace(' (Kurier MK Express)', '').replace(' (MK Express)', '')}
                      </span>
                    </div>
                    <h3 className="font-display text-sm font-bold text-[#0B162C] leading-snug">{p.name}</h3>
                    <p className="text-xs text-[#5E6C82]">{p.subtitle}</p>
                    {(p.proteinG || p.calories || p.volumeMl) && (
                      <p className="text-[11px] font-mono tabular-nums text-[#26344B]">
                        {p.proteinG ? `Białko: ${p.proteinG}g` : ''}
                        {p.proteinG && p.calories ? ' · ' : ''}
                        {p.calories ? `${p.calories} kcal` : ''}
                        {p.volumeMl ? `${p.proteinG || p.calories ? ' · ' : ''}${p.volumeMl} ml` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#D8DFE8]">
                    <span className="font-mono tabular-nums text-base font-bold text-[#0B162C]">
                      {p.pricePln.toFixed(2)} zł
                    </span>
                    <button
                      type="button"
                      onClick={() => addProduct(p)}
                      className="px-3.5 py-2 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer"
                    >
                      Dodaj do koszyka
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Outdoor / Express Cart */}
        <div className="lg:col-span-4 space-y-4">
          <form
            onSubmit={handleDispatchOrder}
            className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-[#0F2E5C]" />
                <h3 className="font-display text-base font-bold text-[#0B162C]">Zamówienie MK Express</h3>
              </div>
              <span className="text-xs font-mono font-semibold text-[#5E6C82]">{cart.length} poz.</span>
            </div>

            {cart.length > 0 ? (
              <div className="divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8] max-h-52 overflow-y-auto">
                {cart.map((item) => (
                  <div key={item.productId} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#0B162C] truncate">{item.name}</p>
                      <p className="text-[#5E6C82] font-mono tabular-nums">
                        {item.quantity} × {item.unitPricePln.toFixed(2)} zł
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCart((prev) => prev.filter((i) => i.productId !== item.productId))}
                      className="p-1 text-[#8B97AA] hover:text-[#DC2626] cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] p-3 text-xs text-[#5E6C82] space-y-2">
                <p>Koszyk jest pusty. Szybkie dodanie w plener:</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const w = productMap.get('mk-water-outdoor-2pack');
                      if (w) addProduct(w);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#B8C4D4] text-[#091D3A] font-semibold text-[11px] hover:bg-[#E9EEF5] cursor-pointer"
                  >
                    + Woda 2×750 ml
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const s = productMap.get('mkexp-rtd-shake');
                      if (s) addProduct(s);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#B8C4D4] text-[#091D3A] font-semibold text-[11px] hover:bg-[#E9EEF5] cursor-pointer"
                  >
                    + Shake 35g białka
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const k = productMap.get('mkexp-sandwich-chicken');
                      if (k) addProduct(k);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#B8C4D4] text-[#091D3A] font-semibold text-[11px] hover:bg-[#E9EEF5] cursor-pointer"
                  >
                    + Kanapka sportowa
                  </button>
                </div>
              </div>
            )}

            {/* Delivery mode */}
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[#26344B]">Tryb dostawy MK Express</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'outdoor_gps', label: 'Plener GPS' },
                    { id: 'address', label: 'Pod adres' },
                    { id: 'pickup_point', label: 'Punkt MK' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDeliveryMode(m.id)}
                    className={`py-2 px-2 rounded-xl text-[11px] font-semibold border cursor-pointer transition-colors ${
                      deliveryMode === m.id
                        ? 'bg-[#0F2E5C] text-white border-[#0F2E5C]'
                        : 'bg-[#F2F4F8] text-[#26344B] border-[#C9D1DC]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {deliveryMode === 'outdoor_gps' && (
              <div className="space-y-2 rounded-xl bg-[#E9EEF5]/60 border border-[#B8C4D4] p-3">
                <button
                  type="button"
                  disabled={locatingGps}
                  onClick={handleCaptureGps}
                  className="w-full py-2 px-3 rounded-lg bg-white border border-[#0F2E5C]/50 text-[#091D3A] text-xs font-semibold hover:bg-[#E9EEF5] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LocateFixed className="w-3.5 h-3.5 text-[#0F2E5C]" />
                  <span>{locatingGps ? 'Pobieranie GPS...' : 'Pobierz moją lokalizację z trasy (GPS)'}</span>
                </button>
                {gpsCoords && (
                  <label className="flex items-start gap-2 text-[11px] text-[#091D3A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gpsConsent}
                      onChange={(e) => setGpsConsent(e.target.checked)}
                      className="mt-0.5 accent-[#0F2E5C]"
                    />
                    <span>
                      Dołącz współrzędne ({gpsCoords.lat}, {gpsCoords.lng}) wyłącznie do tego zlecenia kurierskiego.
                    </span>
                  </label>
                )}
              </div>
            )}

            {deliveryMode === 'pickup_point' && catalog?.distributionPoints && (
              <select
                onChange={(e) => {
                  if (e.target.value) setDeliveryAddress(e.target.value);
                }}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                defaultValue=""
              >
                <option value="" disabled>
                  Wybierz punkt odbioru MK Express...
                </option>
                {catalog.distributionPoints.map((pt) => (
                  <option key={pt.id} value={`${pt.name}, ${pt.address}`}>
                    {pt.city}: {pt.name}
                  </option>
                ))}
              </select>
            )}

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">
                {deliveryMode === 'outdoor_gps' ? 'Park / trasa / punkt GPS' : 'Adres dostawy'}
              </span>
              <input
                type="text"
                required
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>

            {deliveryMode === 'outdoor_gps' && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#435166]">Punkt orientacyjny dla kuriera</span>
                <input
                  type="text"
                  maxLength={140}
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="np. Wejście od al. Zielenieckiej, żółta koszulka"
                  className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                />
              </label>
            )}

            <div className="flex items-center justify-between text-sm font-bold pt-1">
              <span className="text-[#26344B]">Do zapłaty:</span>
              <span className="font-mono tabular-nums text-[#091D3A]">{cartTotal.toFixed(2)} zł</span>
            </div>

            <button
              type="submit"
              disabled={submitting || cart.length === 0}
              className="w-full py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? 'Wysyłanie do MK Express API...'
                  : mkStatus?.mode === 'live'
                    ? 'Wyślij zamówienie do MK Express API'
                    : 'Zamów przez MK Express (tryb demo API)'}
              </span>
            </button>

            <p className="text-[10px] text-[#5E6C82] flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#0F2E5C] shrink-0 mt-0.5" />
              <span>{mkStatus?.privacyGuarantee || 'Przekazywane są wyłącznie ID produktów, ilości i miejsce dostawy.'}</span>
            </p>
          </form>

          {orders.length > 0 && (
            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-4 space-y-2.5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
              <p className="text-xs font-bold text-[#0B162C] flex items-center gap-1.5">
                <PackageCheck className="w-4 h-4 text-[#0F2E5C]" />
                Ostatnie dostawy ({orders.length})
              </p>
              <div className="divide-y divide-[#D8DFE8]">
                {orders.slice(0, 3).map((ord) => (
                  <div key={ord.id} className="py-2 text-[11px] space-y-0.5">
                    <div className="flex justify-between font-semibold text-[#0B162C]">
                      <span>{ord.provider.toUpperCase()}</span>
                      <span className="font-mono text-[#091D3A]">{ord.totalPln.toFixed(2)} zł</span>
                    </div>
                    <p className="text-[#5E6C82] truncate flex items-center gap-1">
                      <MapPin className="w-3 h-3 shrink-0" />
                      {ord.deliveryAddress}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
