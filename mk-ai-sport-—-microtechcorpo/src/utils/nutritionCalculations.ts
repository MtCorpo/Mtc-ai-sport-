import type { DietConfigOptions, MealEntry } from '../types';

export interface DietGoalPreset {
  id: NonNullable<DietConfigOptions['goalMode']>;
  label: string;
  desc: string;
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
  bonusKcal: number;
  restDelta: number;
}

export const GOAL_PRESETS: DietGoalPreset[] = [
  {
    id: 'redukcja',
    label: 'Redukcja tkanki tłuszczowej',
    desc: 'Wyższe białko chroniące mięśnie, umiarkowane węglowodany wokół treningu.',
    proteinPct: 34,
    carbsPct: 38,
    fatPct: 28,
    bonusKcal: 150,
    restDelta: 250,
  },
  {
    id: 'masa',
    label: 'Budowa masy mięśniowej',
    desc: 'Nadwyżka kaloryczna i wysoka podaż węglowodanów regenerujących glikogen.',
    proteinPct: 26,
    carbsPct: 52,
    fatPct: 22,
    bonusKcal: 350,
    restDelta: 50,
  },
  {
    id: 'sila',
    label: 'Siła i moc sportowa',
    desc: 'Zbilansowane makro dla ciężkich sesji siłowych i regeneracji układu nerwowego.',
    proteinPct: 30,
    carbsPct: 45,
    fatPct: 25,
    bonusKcal: 250,
    restDelta: 100,
  },
  {
    id: 'wytrzymalosc',
    label: 'Wytrzymałość / Bieganie',
    desc: 'Wysokie węglowodany do biegów długodystansowych i treningów plenerowych.',
    proteinPct: 22,
    carbsPct: 58,
    fatPct: 20,
    bonusKcal: 400,
    restDelta: 150,
  },
  {
    id: 'rekompozycja',
    label: 'Rekompozycja i forma',
    desc: 'Równomierny rozkład pod poprawę sylwetki, energii i zdrowia.',
    proteinPct: 30,
    carbsPct: 44,
    fatPct: 26,
    bonusKcal: 200,
    restDelta: 150,
  },
];

export const SLOTS_BY_COUNT: Record<number, string[]> = {
  3: ['Śniadanie', 'Obiad', 'Kolacja'],
  4: ['Śniadanie', 'Drugie śniadanie', 'Obiad', 'Kolacja'],
  5: ['Śniadanie', 'Drugie śniadanie', 'Obiad', 'Przekąska', 'Kolacja'],
  6: ['Śniadanie', 'Drugie śniadanie', 'Obiad', 'Przekąska', 'Posiłek potreningowy', 'Kolacja'],
};

export interface MacroBreakdown {
  fatPct: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  proteinPerKg: string;
  weightKg: number;
}

export function calculateMacroBreakdown(
  caloriesTarget: number,
  proteinPct: number,
  carbsPct: number,
  rawWeightKg?: number
): MacroBreakdown {
  const fatPct = Math.max(15, 100 - proteinPct - carbsPct);
  const weightKg = rawWeightKg && rawWeightKg > 0 ? rawWeightKg : 75;
  const proteinG = Math.round(((caloriesTarget * proteinPct) / 100) / 4);
  const carbsG = Math.round(((caloriesTarget * carbsPct) / 100) / 4);
  const fatG = Math.round(((caloriesTarget * fatPct) / 100) / 9);
  const proteinPerKg = (proteinG / weightKg).toFixed(1);

  return {
    fatPct,
    proteinG,
    carbsG,
    fatG,
    proteinPerKg,
    weightKg,
  };
}

export function calculateDayCalorieTargets(
  baseCaloriesTarget: number,
  trainingBonus: number,
  restDelta: number
): { trainingDayKcal: number; restDayKcal: number } {
  return {
    trainingDayKcal: baseCaloriesTarget + trainingBonus,
    restDayKcal: Math.max(1200, baseCaloriesTarget - restDelta),
  };
}

export function clampCalorieTarget(kcal: number): number {
  return Math.min(7500, Math.max(1200, Math.round(kcal)));
}

export function getMealSlotsForCount(mealsPerDay: number): string[] {
  const clamped = Math.min(6, Math.max(3, Math.round(mealsPerDay)));
  return SLOTS_BY_COUNT[clamped] || SLOTS_BY_COUNT[5];
}

export function sumMealDayMacros(meals: MealEntry[]): {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
} {
  return meals.reduce(
    (acc, meal) => ({
      calories: acc.calories + (Number(meal.calories) || 0),
      proteinG: acc.proteinG + (Number(meal.proteinG) || 0),
      carbsG: acc.carbsG + (Number(meal.carbsG) || 0),
      fatG: acc.fatG + (Number(meal.fatG) || 0),
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 }
  );
}

export function parseDietExclusionsList(raw: string, maxItems = 20): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, maxItems);
}
