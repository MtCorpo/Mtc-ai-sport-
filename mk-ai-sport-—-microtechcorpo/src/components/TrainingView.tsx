import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  Check,
  Clock,
  Droplets,
  Dumbbell,
  Edit3,
  Navigation,
  Play,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ExerciseItem,
  OrderItem,
  UserProfile,
  Workout,
  WorkoutIntensity,
  WorkoutType,
} from '../types';
import { api } from '../services/api';
import { addActivityLog, deleteUserDoc, saveEcosystemOrder, saveWorkout } from '../services/firestoreService';

interface TrainingViewProps {
  profile: UserProfile;
  workouts: Workout[];
  activeWorkoutId: string | null;
  activeExerciseIndex: number;
  onSetActiveWorkout: (workoutId: string | null, exerciseIndex?: number) => void;
  onUpdateGoal: (goal: string) => Promise<void>;
}

const DAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];

const OUTDOOR_QUICK_ITEMS: Array<OrderItem & { shortLabel: string; tag: string }> = [
  {
    productId: 'mk-water-outdoor-2pack',
    name: 'MICROKROPELKA Woda Plenerowa Schłodzona 2x750 ml',
    shortLabel: 'Woda 2×750 ml',
    tag: '14,90 zł',
    quantity: 1,
    unitPricePln: 14.9,
    category: 'woda',
  },
  {
    productId: 'mk-isotonic-single-2',
    name: 'Izotonik Sportowy Cytrus-Elektrolity 2x500 ml',
    shortLabel: 'Izotonik 2×500 ml',
    tag: '17,90 zł',
    quantity: 1,
    unitPricePln: 17.9,
    category: 'woda',
  },
  {
    productId: 'mkexp-rtd-shake',
    name: 'Shake Proteinowy RTD Whey 35g Białka (330 ml)',
    shortLabel: 'Shake 35g białka',
    tag: '13,90 zł',
    quantity: 1,
    unitPricePln: 13.9,
    category: 'odzywianie',
  },
  {
    productId: 'mkexp-sandwich-chicken',
    name: 'Kanapka Sportowa z Kurczakiem Grillowanym i Awokado',
    shortLabel: 'Kanapka sportowa',
    tag: '18,90 zł',
    quantity: 1,
    unitPricePln: 18.9,
    category: 'odzywianie',
  },
];

const EXERCISE_ALTERNATIVES: Record<string, string[]> = {
  'Przysiad goblet z hantlem': ['Wykroki chodzone z hantlami', 'Przysiad bułgarski', 'Wypychanie nóg na suwnicy'],
  'Wyciskanie sztangielek na ławce skośnej': ['Pompki klasyczne z obciążeniem', 'Wyciskanie sztangi na ławce płaskiej', 'Rozpiętki z hantlami'],
  'Wiosłowanie hantlem w opadzie': ['Podciąganie na drążku', 'Ściąganie drążka wyciągu górnego', 'Wiosłowanie sztangą'],
  'Deska dynamiczna (Plank)': ['Allahy na wyciągu', 'Hollow Body Hold', 'Unoszenie nóg w zwisie'],
};

export const TrainingView: React.FC<TrainingViewProps> = ({
  profile,
  workouts,
  activeWorkoutId,
  activeExerciseIndex,
  onSetActiveWorkout,
  onUpdateGoal,
}) => {
  const jsDay = new Date().getDay();
  const todayIdx = jsDay === 0 ? 6 : jsDay - 1;

  const [selectedDay, setSelectedDay] = useState<number>(todayIdx);
  const [viewMode, setViewMode] = useState<'daily' | 'weekly' | 'calendar'>('daily');
  const [editingWorkout, setEditingWorkout] = useState<Workout | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(profile.primaryGoal);
  const [savingGoal, setSavingGoal] = useState(false);

  // Live Workout Timer & Result Form
  const [elapsedSec, setElapsedSec] = useState(0);
  const [rpeScore, setRpeScore] = useState(7);
  const [sessionNotes, setSessionNotes] = useState('');
  const [completingSession, setCompletingSession] = useState(false);

  // Outdoor Quick Order (MK Express API) inside Live Workout
  const [showOutdoorBar, setShowOutdoorBar] = useState(false);
  const [outdoorGpsConsent, setOutdoorGpsConsent] = useState(false);
  const [outdoorGps, setOutdoorGps] = useState<{ lat: number; lng: number } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [outdoorLandmark, setOutdoorLandmark] = useState('');
  const [orderingProductId, setOrderingProductId] = useState<string | null>(null);
  const [outdoorOrderStatus, setOutdoorOrderStatus] = useState<string | null>(null);
  const [outdoorOrderError, setOutdoorOrderError] = useState<string | null>(null);

  const activeWorkout = workouts.find((w) => w.id === activeWorkoutId) || null;

  useEffect(() => {
    if (!activeWorkout) {
      setElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeWorkout?.id]);

  // Create / Edit Form State
  const [formTitle, setFormTitle] = useState('');
  const [formDay, setFormDay] = useState(todayIdx);
  const [formType, setFormType] = useState<WorkoutType>('siłowy');
  const [formDuration, setFormDuration] = useState(45);
  const [formIntensity, setFormIntensity] = useState<WorkoutIntensity>('umiarkowana');
  const [formReminder, setFormReminder] = useState('17:30');
  const [formNotes, setFormNotes] = useState('');
  const [formExercises, setFormExercises] = useState<ExerciseItem[]>([]);

  const openCreateForm = (day = selectedDay) => {
    setEditingWorkout(null);
    setFormTitle('Nowa sesja treningowa');
    setFormDay(day);
    setFormType('siłowy');
    setFormDuration(45);
    setFormIntensity('umiarkowana');
    setFormReminder('17:30');
    setFormNotes('');
    setFormExercises([
      { id: `ex_${Date.now()}`, name: 'Przysiad klasyczny', sets: 4, reps: '10', restSec: 90 },
    ]);
    setShowCreateModal(true);
  };

  const openEditForm = (w: Workout) => {
    setEditingWorkout(w);
    setFormTitle(w.title);
    setFormDay(w.dayOfWeek);
    setFormType(w.type);
    setFormDuration(w.durationMin);
    setFormIntensity(w.intensity);
    setFormReminder(w.reminderTime || '');
    setFormNotes(w.notes || '');
    setFormExercises(w.exercises.map((e) => ({ ...e })));
    setShowCreateModal(true);
  };

  const handleSaveWorkoutForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || formExercises.length === 0) return;
    await saveWorkout(
      profile.uid,
      {
        title: formTitle.trim(),
        dayOfWeek: formDay,
        type: formType,
        durationMin: Number(formDuration) || 45,
        intensity: formIntensity,
        status: editingWorkout?.status || 'zaplanowany',
        exercises: formExercises,
        notes: formNotes,
        reminderTime: formReminder,
      },
      editingWorkout?.id
    );
    setShowCreateModal(false);
  };

  const handleSwapExercise = async (workout: Workout, exIdx: number) => {
    const current = workout.exercises[exIdx];
    const pool = EXERCISE_ALTERNATIVES[current.name] || [
      `${current.name} (wersja jednonóż / jednorącz)`,
      'Wariant z gumą oporową',
      'Wariant izometryczny',
    ];
    const nextName = pool[Math.floor(Math.random() * pool.length)];
    const updatedExercises = workout.exercises.map((item, i) =>
      i === exIdx ? { ...item, name: nextName } : item
    );
    await saveWorkout(
      profile.uid,
      {
        ...workout,
        exercises: updatedExercises,
      },
      workout.id
    );
  };

  const handleCaptureOutdoorGps = () => {
    setOutdoorOrderError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setOutdoorOrderError('Przeglądarka nie obsługuje geolokalizacji GPS. Wpisz punkt orientacyjny ręcznie.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOutdoorGps({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setOutdoorGpsConsent(true);
        setLocatingGps(false);
      },
      () => {
        setOutdoorOrderError('Brak zgody na GPS lub słaby sygnał. Wpisz opis miejsca dla kuriera.');
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleQuickOutdoorOrder = async (item: OrderItem) => {
    setOrderingProductId(item.productId);
    setOutdoorOrderError(null);
    setOutdoorOrderStatus(null);
    const region = profile.privacySettings?.sosRegionLabel || 'Warszawa';
    const hasGps = Boolean(outdoorGpsConsent && outdoorGps);
    const addressText = hasGps
      ? `GPS ${outdoorGps!.lat}, ${outdoorGps!.lng} (${region})`
      : outdoorLandmark.trim()
        ? `${region}, ${outdoorLandmark.trim()}`
        : `${region} — punkt treningu plenerowego`;

    try {
      const res = await api.submitMkExpressOutdoorOrder({
        items: [item],
        deliveryMode: hasGps ? 'outdoor_gps' : 'address',
        deliveryAddress: addressText,
        landmark: outdoorLandmark.trim() || undefined,
        region,
        gpsConsent: hasGps,
        gps: hasGps ? outdoorGps : null,
        workoutContext: 'plener',
      });
      const storedAddress = `[${res.dispatchId}] ${addressText}${outdoorLandmark.trim() && hasGps ? ` (${outdoorLandmark.trim()})` : ''}`.slice(0, 198);
      await saveEcosystemOrder(
        profile.uid,
        {
          provider: 'mk_express',
          items: [item],
          totalPln: res.totalPln,
          deliveryAddress: storedAddress,
          status: res.status,
          mode: res.mode,
        },
        region
      );
      setOutdoorOrderStatus(
        `Zlecenie ${res.dispatchId} przyjęte (${res.mode === 'live' ? 'API MK Express' : 'tryb demo'}) · ETA ~${res.estimatedMinutes} min · ${res.totalPln.toFixed(2)} zł.`
      );
    } catch (err) {
      setOutdoorOrderError(err instanceof Error ? err.message : 'Nie udało się wysłać szybkiego zamówienia.');
    } finally {
      setOrderingProductId(null);
    }
  };

  const handleFinishLiveWorkout = async () => {
    if (!activeWorkout) return;
    setCompletingSession(true);
    try {
      const durationMinutes = Math.max(1, Math.round(elapsedSec / 60) || activeWorkout.durationMin);
      const calories = Math.round(durationMinutes * (activeWorkout.intensity === 'wysoka' ? 9.5 : 7.2));
      await saveWorkout(
        profile.uid,
        {
          ...activeWorkout,
          status: 'ukończony',
        },
        activeWorkout.id
      );
      await addActivityLog(profile.uid, {
        workoutId: activeWorkout.id,
        workoutTitle: activeWorkout.title,
        type: activeWorkout.type,
        durationMin: durationMinutes,
        caloriesBurned: calories,
        rpe: rpeScore,
        notes: sessionNotes || activeWorkout.notes || '',
        completedAt: new Date().toISOString(),
      });
      onSetActiveWorkout(null, 0);
      setSessionNotes('');
    } finally {
      setCompletingSession(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const dayWorkouts = workouts.filter((w) => w.dayOfWeek === selectedDay);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B162C]">Mój trening</h1>
          <p className="text-sm text-[#5E6C82]">Edytowalny plan dzienny, tygodniowy, kalendarz oraz zapis wyników.</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-1 rounded-xl bg-white border border-[#C9D1DC] shadow-[0_2px_8px_rgba(11,22,44,0.03)]">
            {(['daily', 'weekly', 'calendar'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === mode
                    ? 'bg-[#0F2E5C] text-white'
                    : 'text-[#435166] hover:text-[#0B162C] hover:bg-[#F2F4F8]'
                }`}
              >
                {mode === 'daily' ? 'Plan dzienny' : mode === 'weekly' ? 'Plan tygodniowy' : 'Kalendarz'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openCreateForm(selectedDay)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-sm hover:bg-[#0A2144] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Nowy trening</span>
          </button>
        </div>
      </div>

      {/* Individual Goal Bar */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex-1 flex items-center gap-3">
          <span className="text-xs font-semibold text-[#0F2E5C] shrink-0">Cel indywidualny:</span>
          <input
            type="text"
            value={goalDraft}
            onChange={(e) => setGoalDraft(e.target.value)}
            maxLength={160}
            className="flex-1 bg-[#F2F4F8] border border-[#B9C3D1] rounded-xl px-3 py-2 text-sm text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#0F2E5C] transition-colors"
          />
        </div>
        <button
          type="button"
          disabled={savingGoal || goalDraft.trim() === profile.primaryGoal}
          onClick={async () => {
            setSavingGoal(true);
            try {
              await onUpdateGoal(goalDraft.trim());
            } finally {
              setSavingGoal(false);
            }
          }}
          className="px-4 py-2 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] text-[#0B162C] text-xs font-semibold hover:border-[#0F2E5C] hover:text-[#091D3A] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {savingGoal ? 'Zapisywanie...' : 'Zaktualizuj cel'}
        </button>
      </div>

      {/* Active Live Workout Panel */}
      {activeWorkout && (
        <div className="bg-white border-2 border-[#0F2E5C] rounded-2xl p-6 space-y-5 shadow-[0_4px_16px_rgba(15,46,92,0.14)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#0F2E5C]">Aktywna sesja treningowa</p>
              <h2 className="font-display text-xl font-bold text-[#0B162C]">{activeWorkout.title}</h2>
            </div>
            <div className="flex items-center gap-4">
              <div className="px-4 py-2 rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] font-mono tabular-nums text-lg font-bold text-[#091D3A]">
                {formatTimer(elapsedSec)}
              </div>
              <button
                type="button"
                onClick={() => onSetActiveWorkout(null, 0)}
                className="px-3 py-2 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-xs font-semibold text-[#26344B] hover:bg-[#D8DFE8] cursor-pointer"
              >
                Przerwij
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {activeWorkout.exercises.map((ex, idx) => {
              const isCurrent = idx === activeExerciseIndex;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => onSetActiveWorkout(activeWorkout.id, idx)}
                  className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-[#E9EEF5] border-[#0F2E5C] text-[#0B162C]'
                      : 'bg-[#F2F4F8] border-[#C9D1DC] text-[#435166] hover:text-[#0B162C] hover:border-[#B8C4D4]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {idx + 1}. {ex.name}
                    </span>
                    <span className="text-xs font-mono tabular-nums font-semibold text-[#0F2E5C]">
                      {ex.sets} × {ex.reps}
                      {ex.weightKg ? ` · ${ex.weightKg} kg` : ''}
                    </span>
                  </div>
                  <p className="text-xs text-[#5E6C82] mt-1">Przerwa: {ex.restSec}s</p>
                </button>
              );
            })}
          </div>

          {/* Inline Outdoor Workout MK Express Quick-Order Bar */}
          <div className="rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0B162C]">
                <Droplets className="w-4 h-4 text-[#0F2E5C]" />
                <span>Trening plenerowy — szybkie zamówienie MK Express</span>
              </div>
              <button
                type="button"
                onClick={() => setShowOutdoorBar((v) => !v)}
                className="text-xs font-semibold text-[#0F2E5C] hover:text-[#091D3A] cursor-pointer"
              >
                {showOutdoorBar ? 'Ukryj' : 'Zamów wodę / proteinę / kanapkę'}
              </button>
            </div>

            {showOutdoorBar && (
              <div className="space-y-3 pt-2 border-t border-[#C9D1DC]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={locatingGps}
                    onClick={handleCaptureOutdoorGps}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#B9C3D1] text-xs font-semibold text-[#091D3A] hover:border-[#0F2E5C] cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#0F2E5C]" />
                    <span>{locatingGps ? 'Pobieranie GPS...' : outdoorGps ? `GPS: ${outdoorGps.lat}, ${outdoorGps.lng}` : 'Pobierz GPS (plener)'}</span>
                  </button>
                  <input
                    type="text"
                    value={outdoorLandmark}
                    onChange={(e) => setOutdoorLandmark(e.target.value)}
                    placeholder="Punkt orientacyjny (np. Park Łazienkowski, brama północna)"
                    maxLength={120}
                    className="flex-1 min-w-[200px] rounded-lg bg-white border border-[#B9C3D1] px-3 py-1.5 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:border-[#0F2E5C] focus:outline-none"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-[11px] text-[#435166] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={outdoorGpsConsent}
                    onChange={(e) => setOutdoorGpsConsent(e.target.checked)}
                    className="accent-[#0F2E5C]"
                  />
                  <span>Zgoda na jednorazowe przekazanie współrzędnych GPS kurierowi MK Express (bez danych zdrowotnych).</span>
                </label>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {OUTDOOR_QUICK_ITEMS.map((item) => (
                    <button
                      key={item.productId}
                      type="button"
                      disabled={orderingProductId !== null}
                      onClick={() =>
                        handleQuickOutdoorOrder({
                          productId: item.productId,
                          name: item.name,
                          quantity: 1,
                          unitPricePln: item.unitPricePln,
                          category: item.category,
                        })
                      }
                      className="p-2.5 rounded-xl bg-white border border-[#C9D1DC] hover:border-[#0F2E5C] hover:bg-[#E9EEF5]/50 text-left transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-[#0B162C] truncate">{item.shortLabel}</p>
                      <p className="text-[11px] font-mono tabular-nums text-[#0F2E5C] mt-0.5">
                        {orderingProductId === item.productId ? 'Wysyłanie...' : `${item.tag} · Zamów 1 szt.`}
                      </p>
                    </button>
                  ))}
                </div>

                {outdoorOrderStatus && (
                  <p className="text-xs font-medium text-[#15803D] bg-[#EAF7EE] border border-[#BBF7D0] rounded-lg px-3 py-2">
                    {outdoorOrderStatus}
                  </p>
                )}
                {outdoorOrderError && (
                  <p className="text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                    {outdoorOrderError}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-3 gap-4 pt-3 border-t border-[#D8DFE8] items-end">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Odczuwalny wysiłek RPE (1–10)</span>
              <input
                type="number"
                min={1}
                max={10}
                value={rpeScore}
                onChange={(e) => setRpeScore(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] font-mono tabular-nums focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Notatka z treningu</span>
              <input
                type="text"
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="np. progres ciężaru +2.5 kg"
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <button
              type="button"
              disabled={completingSession}
              onClick={handleFinishLiveWorkout}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#15803D] text-white font-semibold text-sm hover:bg-[#166534] transition-colors cursor-pointer"
            >
              <Square className="w-4 h-4" />
              <span>{completingSession ? 'Zapisywanie...' : 'Zakończ i zapisz wynik'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Day Selector for Daily View */}
      {viewMode === 'daily' && (
        <div className="space-y-5">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {DAYS.map((day, idx) => {
              const count = workouts.filter((w) => w.dayOfWeek === idx).length;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(idx)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border cursor-pointer ${
                    selectedDay === idx
                      ? 'bg-[#0F2E5C] text-white border-[#0F2E5C]'
                      : 'bg-white text-[#26344B] border-[#C9D1DC] hover:border-[#0F2E5C] hover:text-[#091D3A]'
                  }`}
                >
                  {day} ({count})
                </button>
              );
            })}
          </div>

          {dayWorkouts.length > 0 ? (
            <div className="grid md:grid-cols-2 gap-5">
              {dayWorkouts.map((w) => (
                <div
                  key={w.id}
                  className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#0F2E5C] font-semibold">
                        {w.type} · {w.durationMin} min · {w.intensity}
                      </p>
                      <h3 className="font-display text-lg font-bold text-[#0B162C] mt-0.5">{w.title}</h3>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border shrink-0 ${
                        w.status === 'ukończony'
                          ? 'bg-[#EAF7EE] border-[#BBF7D0] text-[#15803D]'
                          : 'bg-[#F2F4F8] border-[#C9D1DC] text-[#435166]'
                      }`}
                    >
                      {w.status === 'ukończony' ? 'Ukończony' : 'Zaplanowany'}
                    </span>
                  </div>

                  {w.reminderTime && (
                    <p className="text-xs text-[#5E6C82] inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#0F2E5C]" />
                      Przypomnienie o {w.reminderTime}
                    </p>
                  )}

                  <div className="divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8]">
                    {w.exercises.map((ex, idx) => (
                      <div key={ex.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#0B162C] truncate">{ex.name}</p>
                          <p className="text-xs font-mono tabular-nums text-[#5E6C82]">
                            {ex.sets} serie × {ex.reps}
                            {ex.weightKg ? ` · ${ex.weightKg} kg` : ''} · przerwa {ex.restSec}s
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSwapExercise(w, idx)}
                          title="Zamień na inne ćwiczenie"
                          className="p-2 rounded-lg text-[#5E6C82] hover:text-[#0F2E5C] hover:bg-[#E9EEF5] transition-colors shrink-0 cursor-pointer"
                        >
                          <ArrowLeftRight className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {w.notes && <p className="text-xs text-[#5E6C82]">{w.notes}</p>}

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onSetActiveWorkout(w.id, 0)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Start</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(w)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-xs font-semibold text-[#26344B] hover:border-[#0F2E5C] hover:text-[#091D3A] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edytuj</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await saveWorkout(
                          profile.uid,
                          { ...w, status: w.status === 'ukończony' ? 'zaplanowany' : 'ukończony' },
                          w.id
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#C9D1DC] bg-white text-xs font-semibold text-[#26344B] hover:bg-[#F2F4F8] cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 text-[#15803D]" />
                      <span>{w.status === 'ukończony' ? 'Oznacz jako planowany' : 'Oznacz ukończony'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteUserDoc(profile.uid, 'workouts', w.id)}
                      className="p-2 rounded-xl text-[#8B97AA] hover:text-[#DC2626] hover:bg-[#FEF2F2] ml-auto cursor-pointer transition-colors"
                      aria-label="Usuń trening"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-10 text-center space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
              <Dumbbell className="w-8 h-8 text-[#0F2E5C]/70 mx-auto" />
              <p className="text-sm text-[#5E6C82]">
                Dzień wolny lub regeneracja — brak zaplanowanych treningów w {DAYS[selectedDay]}.
              </p>
              <button
                type="button"
                onClick={() => openCreateForm(selectedDay)}
                className="px-4 py-2 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer"
              >
                Zaplanuj trening na {DAYS[selectedDay]}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Weekly Grid View */}
      {viewMode === 'weekly' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {DAYS.map((day, idx) => {
            const list = workouts.filter((w) => w.dayOfWeek === idx);
            return (
              <div
                key={day}
                className="bg-white border border-[#C9D1DC] rounded-2xl p-4 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
              >
                <div className="flex items-center justify-between">
                  <h3 className={`text-sm font-bold ${idx === todayIdx ? 'text-[#0F2E5C]' : 'text-[#0B162C]'}`}>
                    {day}
                  </h3>
                  <button
                    type="button"
                    onClick={() => openCreateForm(idx)}
                    className="p-1.5 rounded-lg text-[#5E6C82] hover:text-[#0F2E5C] hover:bg-[#E9EEF5] cursor-pointer"
                    aria-label={`Dodaj trening ${day}`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {list.length > 0 ? (
                  <div className="space-y-2">
                    {list.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          setSelectedDay(idx);
                          setViewMode('daily');
                        }}
                        className="w-full p-3 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] text-left hover:border-[#0F2E5C] hover:bg-[#E9EEF5]/40 transition-colors cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-[#0B162C] truncate">{w.title}</p>
                        <p className="text-[11px] text-[#5E6C82] font-mono tabular-nums mt-1">
                          {w.type} · {w.durationMin} min · {w.status === 'ukończony' ? 'Ukończony' : 'Plan'}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#8B97AA] py-3">Regeneracja</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Monthly Calendar View */}
      {viewMode === 'calendar' && (
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#0B162C] font-bold">
              <Calendar className="w-5 h-5 text-[#0F2E5C]" />
              <span>Harmonogram miesięczny (cykl tygodniowy)</span>
            </div>
            <span className="text-xs text-[#5E6C82]">Kliknij dzień, aby zarządzać sesjami</span>
          </div>
          <div className="grid grid-cols-7 gap-2 text-center text-xs text-[#5E6C82] font-semibold">
            {['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 28 }, (_, i) => {
              const dayOfWeek = i % 7;
              const dayNum = i + 1;
              const sessions = workouts.filter((w) => w.dayOfWeek === dayOfWeek);
              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => {
                    setSelectedDay(dayOfWeek);
                    setViewMode('daily');
                  }}
                  className={`min-h-[76px] p-2 rounded-xl border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    dayOfWeek === todayIdx && dayNum <= 7
                      ? 'border-[#0F2E5C] bg-[#E9EEF5]'
                      : 'border-[#C9D1DC] bg-[#F2F4F8] hover:border-[#0F2E5C]'
                  }`}
                >
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#26344B]">{dayNum}</span>
                  {sessions.length > 0 ? (
                    <span className="text-[11px] font-medium text-[#091D3A] truncate w-full">
                      {sessions[0].title}
                    </span>
                  ) : (
                    <span className="text-[10px] text-[#8B97AA]">Wolne</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-[#0B162C]/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-5 my-8 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#0B162C]">
                {editingWorkout ? 'Edytuj trening' : 'Nowy trening w planie'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-2 text-[#5E6C82] hover:text-[#0B162C] hover:bg-[#F2F4F8] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWorkoutForm} className="space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#435166]">Nazwa jednostki treningowej</span>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#435166]">Dzień</span>
                  <select
                    value={formDay}
                    onChange={(e) => setFormDay(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-2.5 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                  >
                    {DAYS.map((d, idx) => (
                      <option key={d} value={idx}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#435166]">Typ</span>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as WorkoutType)}
                    className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-2.5 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                  >
                    <option value="siłowy">Siłowy</option>
                    <option value="biegowy">Biegowy</option>
                    <option value="interwały">Interwały</option>
                    <option value="mobilność">Mobilność</option>
                    <option value="regeneracja">Regeneracja</option>
                    <option value="zawody">Zawody</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#435166]">Czas (min)</span>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={formDuration}
                    onChange={(e) => setFormDuration(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-2.5 py-2 text-xs text-[#0B162C] font-mono tabular-nums focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#435166]">Intensywność</span>
                  <select
                    value={formIntensity}
                    onChange={(e) => setFormIntensity(e.target.value as WorkoutIntensity)}
                    className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-2.5 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                  >
                    <option value="niska">Niska</option>
                    <option value="umiarkowana">Umiarkowana</option>
                    <option value="wysoka">Wysoka</option>
                    <option value="maksymalna">Maksymalna</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#26344B]">Ćwiczenia</span>
                  <button
                    type="button"
                    onClick={() =>
                      setFormExercises((prev) => [
                        ...prev,
                        { id: `ex_${Date.now()}_${prev.length}`, name: 'Nowe ćwiczenie', sets: 3, reps: '12', restSec: 60 },
                      ])
                    }
                    className="text-xs font-semibold text-[#0F2E5C] hover:text-[#091D3A] cursor-pointer"
                  >
                    + Dodaj ćwiczenie
                  </button>
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {formExercises.map((ex, idx) => (
                    <div key={ex.id} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={ex.name}
                        onChange={(e) =>
                          setFormExercises((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it))
                          )
                        }
                        className="col-span-5 rounded-lg bg-[#F2F4F8] border border-[#B9C3D1] px-2.5 py-1.5 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                      />
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={ex.sets}
                        onChange={(e) =>
                          setFormExercises((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, sets: Number(e.target.value) } : it))
                          )
                        }
                        className="col-span-2 rounded-lg bg-[#F2F4F8] border border-[#B9C3D1] px-2 py-1.5 text-xs text-[#0B162C] font-mono focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={ex.reps}
                        onChange={(e) =>
                          setFormExercises((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, reps: e.target.value } : it))
                          )
                        }
                        className="col-span-2 rounded-lg bg-[#F2F4F8] border border-[#B9C3D1] px-2 py-1.5 text-xs text-[#0B162C] font-mono focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                      />
                      <input
                        type="number"
                        min={0}
                        max={600}
                        value={ex.restSec}
                        onChange={(e) =>
                          setFormExercises((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, restSec: Number(e.target.value) } : it))
                          )
                        }
                        className="col-span-2 rounded-lg bg-[#F2F4F8] border border-[#B9C3D1] px-2 py-1.5 text-xs text-[#0B162C] font-mono focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setFormExercises((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 p-1.5 text-[#8B97AA] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#435166]">Przypomnienie (godzina)</span>
                  <input
                    type="time"
                    value={formReminder}
                    onChange={(e) => setFormReminder(e.target.value)}
                    className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#435166]">Wskazówki</span>
                  <input
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#C9D1DC] text-xs font-semibold text-[#435166] hover:text-[#0B162C] cursor-pointer"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] cursor-pointer"
                >
                  Zapisz w planie
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
