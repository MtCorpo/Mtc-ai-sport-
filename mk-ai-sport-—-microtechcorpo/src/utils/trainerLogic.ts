import type { CoachAiResponse } from '../services/api';
import type { ActivityLog, Workout, WorkoutIntensity, WorkoutType } from '../types';

export interface ParsedJournalVolume {
  sets?: number;
  reps?: number;
  weightKg?: number;
  muscle?: string;
  volume?: number;
}

export interface JournalPersonalRecord {
  name: string;
  maxKg: number;
  bestVolume: number;
  date: string;
}

export interface JournalStatsSummary {
  weeklyVolume: number;
  totalEntries: number;
  prs: JournalPersonalRecord[];
}

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMondayDayIndex(d: Date): number {
  const js = d.getDay();
  return js === 0 ? 6 : js - 1;
}

export function parseJournalVolume(note?: string): ParsedJournalVolume {
  if (!note) return {};
  const match = note.match(/(\d+)\s*serie\s*[×x]\s*(\d+)[^@]*@\s*([\d.,]+)\s*kg/i);
  const muscleMatch = note.match(/Partia:\s*([^·|]+)/i);
  if (!match) {
    return muscleMatch ? { muscle: muscleMatch[1].trim() } : {};
  }
  const sets = Number(match[1]);
  const reps = Number(match[2]);
  const weightKg = Number(match[3].replace(',', '.'));
  const volume = Number.isFinite(sets * reps * weightKg) ? Math.round(sets * reps * weightKg) : undefined;
  return { sets, reps, weightKg, volume, muscle: muscleMatch?.[1]?.trim() };
}

export function computeEstimatedVolume(sets: number, reps: number, weightKg: number): number {
  return Math.max(0, Math.round(sets * reps * (Number(weightKg) || 0)));
}

export function computeJournalStats(
  activityLogs: ActivityLog[],
  nowMs: number = Date.now()
): JournalStatsSummary {
  const weekAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
  let weeklyVolume = 0;
  let totalEntries = 0;
  const prs = new Map<string, JournalPersonalRecord>();

  for (const log of activityLogs) {
    const parsed = parseJournalVolume(log.notes);
    const ts = new Date(log.completedAt).getTime();
    if (parsed.volume && parsed.volume > 0) {
      totalEntries += 1;
      if (Number.isFinite(ts) && ts >= weekAgo) {
        weeklyVolume += parsed.volume;
      }
      const key = log.workoutTitle.replace(/^Dziennik:\s*/i, '').trim().toLowerCase();
      const label = log.workoutTitle.replace(/^Dziennik:\s*/i, '').trim();
      const prev = prs.get(key);
      const kg = parsed.weightKg || 0;
      if (!prev || kg > prev.maxKg || (kg === prev.maxKg && parsed.volume > prev.bestVolume)) {
        prs.set(key, {
          name: label,
          maxKg: Math.max(prev?.maxKg || 0, kg),
          bestVolume: Math.max(prev?.bestVolume || 0, parsed.volume),
          date: log.completedAt,
        });
      }
    }
  }

  return {
    weeklyVolume,
    totalEntries,
    prs: Array.from(prs.values()).sort((a, b) => b.maxKg - a.maxKg).slice(0, 6),
  };
}

const ALLOWED_WORKOUT_TYPES: WorkoutType[] = [
  'siłowy',
  'biegowy',
  'interwały',
  'mobilność',
  'regeneracja',
  'zawody',
];

const ALLOWED_WORKOUT_INTENSITIES: WorkoutIntensity[] = [
  'niska',
  'umiarkowana',
  'wysoka',
  'maksymalna',
];

export function mapSuggestedWorkoutToPayload(
  pendingWorkout: NonNullable<CoachAiResponse['suggestedWorkout']>,
  now: Date = new Date()
): Omit<Workout, 'id' | 'userId' | 'createdAt' | 'updatedAt'> {
  const todayIdx = getMondayDayIndex(now);
  const mappedType = ALLOWED_WORKOUT_TYPES.includes(pendingWorkout.type as WorkoutType)
    ? (pendingWorkout.type as WorkoutType)
    : 'siłowy';
  const mappedIntensity = ALLOWED_WORKOUT_INTENSITIES.includes(pendingWorkout.intensity as WorkoutIntensity)
    ? (pendingWorkout.intensity as WorkoutIntensity)
    : 'umiarkowana';

  const timestamp = now.getTime();
  return {
    title: pendingWorkout.title.slice(0, 120),
    dayOfWeek: todayIdx,
    type: mappedType,
    durationMin: pendingWorkout.durationMin || 45,
    intensity: mappedIntensity,
    status: 'zaplanowany',
    notes: pendingWorkout.notes || 'Wygenerowano przez AI Trenera MK AI SPORT',
    exercises: pendingWorkout.exercises.map((ex, idx) => ({
      id: `ai_ex_${timestamp}_${idx}`,
      name: ex.name,
      sets: ex.sets,
      reps: ex.reps,
      restSec: ex.restSec,
      ...(typeof ex.weightKg === 'number' && ex.weightKg > 0 ? { weightKg: ex.weightKg } : {}),
      notes: ex.notes,
    })),
  };
}
