import { describe, expect, it } from 'vitest';
import type { ActivityLog } from '../../types';
import {
  computeEstimatedVolume,
  computeJournalStats,
  getMondayDayIndex,
  mapSuggestedWorkoutToPayload,
  parseJournalVolume,
  toIsoDate,
} from '../trainerLogic';

describe('trainerLogic', () => {
  describe('date helpers', () => {
    it('formats local date as YYYY-MM-DD', () => {
      expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
      expect(toIsoDate(new Date(2026, 11, 24))).toBe('2026-12-24');
    });

    it('maps JS Sunday (0) to Monday-first index 6 and Monday (1) to 0', () => {
      // 2026-12-07 is Monday
      expect(getMondayDayIndex(new Date(2026, 11, 7))).toBe(0);
      // 2026-12-13 is Sunday
      expect(getMondayDayIndex(new Date(2026, 11, 13))).toBe(6);
      // 2026-12-09 is Wednesday
      expect(getMondayDayIndex(new Date(2026, 11, 9))).toBe(2);
    });
  });

  describe('parseJournalVolume', () => {
    it('parses structured Polish journal entry notes accurately', () => {
      const parsed = parseJournalVolume(
        'Partia: Nogi i pośladki · 4 serie × 10 powt. @ 24 kg · Tonaż: 960 kg · RIR 2'
      );
      expect(parsed).toEqual({
        sets: 4,
        reps: 10,
        weightKg: 24,
        volume: 960,
        muscle: 'Nogi i pośladki',
      });
    });

    it('handles decimal weights with Polish comma separator and lowercase x', () => {
      const parsed = parseJournalVolume('Partia: Plecy · 3 serie x 8 powt. @ 22,5 kg');
      expect(parsed).toEqual({
        sets: 3,
        reps: 8,
        weightKg: 22.5,
        volume: 540,
        muscle: 'Plecy',
      });
    });

    it('returns only muscle group when weight/set pattern is missing', () => {
      const parsed = parseJournalVolume('Partia: Cardio / Plener · Bieg 8 km po lesie');
      expect(parsed).toEqual({ muscle: 'Cardio / Plener' });
    });

    it('returns empty object when note is empty or undefined', () => {
      expect(parseJournalVolume(undefined)).toEqual({});
      expect(parseJournalVolume('')).toEqual({});
    });
  });

  describe('computeEstimatedVolume', () => {
    it('calculates rounded volume and clamps negative values to 0', () => {
      expect(computeEstimatedVolume(4, 10, 24)).toBe(960);
      expect(computeEstimatedVolume(3, 7, 12.5)).toBe(263);
      expect(computeEstimatedVolume(4, 10, -5)).toBe(0);
      expect(computeEstimatedVolume(4, 10, 0)).toBe(0);
    });
  });

  describe('computeJournalStats', () => {
    const now = new Date('2026-12-09T12:00:00.000Z').getTime();

    const makeLog = (overrides: Partial<ActivityLog>): ActivityLog => ({
      id: 'log_1',
      userId: 'u_1',
      workoutTitle: 'Dziennik: Przysiad goblet',
      durationMin: 20,
      caloriesBurned: 160,
      rpe: 8,
      completedAt: '2026-12-08T10:00:00.000Z',
      notes: 'Partia: Nogi · 4 serie × 10 powt. @ 24 kg · Tonaż: 960 kg',
      ...overrides,
    });

    it('sums weekly volume only for logs within the last 7 days and tracks PRs by exercise', () => {
      const logs: ActivityLog[] = [
        makeLog({
          id: 'l1',
          workoutTitle: 'Dziennik: Przysiad goblet',
          completedAt: '2026-12-08T10:00:00.000Z', // 1 day ago -> included in 7d
          notes: 'Partia: Nogi · 4 serie × 10 powt. @ 24 kg', // 960
        }),
        makeLog({
          id: 'l2',
          workoutTitle: 'Dziennik: Przysiad goblet',
          completedAt: '2026-11-20T10:00:00.000Z', // > 7 days ago -> excluded from weeklyVolume, counts toward PR & totalEntries
          notes: 'Partia: Nogi · 3 serie × 8 powt. @ 30 kg', // 720, higher kg PR
        }),
        makeLog({
          id: 'l3',
          workoutTitle: 'Dziennik: Wyciskanie hantli',
          completedAt: '2026-12-06T10:00:00.000Z', // 3 days ago -> included in 7d
          notes: 'Partia: Klatka · 4 serie × 8 powt. @ 20 kg', // 640
        }),
        makeLog({
          id: 'l4',
          workoutTitle: 'Bieg regeneracyjny',
          completedAt: '2026-12-07T10:00:00.000Z',
          notes: 'Partia: Cardio · Bez obciążenia',
        }),
      ];

      const stats = computeJournalStats(logs, now);
      expect(stats.weeklyVolume).toBe(960 + 640);
      expect(stats.totalEntries).toBe(3);
      expect(stats.prs).toHaveLength(2);
      // Sorted descending by maxKg
      expect(stats.prs[0]).toMatchObject({
        name: 'Przysiad goblet',
        maxKg: 30,
        bestVolume: 960,
      });
      expect(stats.prs[1]).toMatchObject({
        name: 'Wyciskanie hantli',
        maxKg: 20,
        bestVolume: 640,
      });
    });

    it('breaks PR ties using bestVolume when maxKg is identical', () => {
      const logs: ActivityLog[] = [
        makeLog({
          id: 'l1',
          workoutTitle: 'Dziennik: Martwy ciąg',
          notes: 'Partia: Plecy · 3 serie × 5 powt. @ 100 kg', // 1500
        }),
        makeLog({
          id: 'l2',
          workoutTitle: 'Dziennik: Martwy ciąg',
          notes: 'Partia: Plecy · 4 serie × 6 powt. @ 100 kg', // 2400
        }),
      ];

      const stats = computeJournalStats(logs, now);
      expect(stats.prs[0].maxKg).toBe(100);
      expect(stats.prs[0].bestVolume).toBe(2400);
    });
  });

  describe('mapSuggestedWorkoutToPayload', () => {
    it('maps valid AI workout suggestion to Monday-indexed workout payload', () => {
      const wednesday = new Date(2026, 11, 9, 14, 30, 0); // Wednesday -> index 2
      const payload = mapSuggestedWorkoutToPayload(
        {
          title: 'Trening siłowy FBW',
          type: 'siłowy',
          durationMin: 50,
          intensity: 'wysoka',
          notes: 'Skup się na tempie ekscentrycznym',
          exercises: [
            { name: 'Przysiad', sets: 4, reps: '8', restSec: 90, weightKg: 60, notes: 'Pełny zakres' },
            { name: 'Plank', sets: 3, reps: '45s', restSec: 45, weightKg: 0 },
          ],
        },
        wednesday
      );

      expect(payload.dayOfWeek).toBe(2);
      expect(payload.type).toBe('siłowy');
      expect(payload.intensity).toBe('wysoka');
      expect(payload.status).toBe('zaplanowany');
      expect(payload.durationMin).toBe(50);
      expect(payload.exercises).toHaveLength(2);
      expect(payload.exercises[0].weightKg).toBe(60);
      expect(payload.exercises[1]).not.toHaveProperty('weightKg');
    });

    it('falls back to safe defaults for unknown workout type or intensity and truncates long titles', () => {
      const sunday = new Date(2026, 11, 13, 10, 0, 0); // Sunday -> index 6
      const payload = mapSuggestedWorkoutToPayload(
        {
          title: 'X'.repeat(150),
          type: 'nieznany_typ',
          durationMin: 0,
          intensity: 'ekstremalna',
          exercises: [],
        },
        sunday
      );

      expect(payload.title).toHaveLength(120);
      expect(payload.dayOfWeek).toBe(6);
      expect(payload.type).toBe('siłowy');
      expect(payload.intensity).toBe('umiarkowana');
      expect(payload.durationMin).toBe(45);
      expect(payload.notes).toBe('Wygenerowano przez AI Trenera MK AI SPORT');
    });
  });
});
