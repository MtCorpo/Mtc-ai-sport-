import { describe, expect, it } from 'vitest';
import type { MealEntry } from '../../types';
import {
  GOAL_PRESETS,
  calculateDayCalorieTargets,
  calculateMacroBreakdown,
  clampCalorieTarget,
  getMealSlotsForCount,
  parseDietExclusionsList,
  sumMealDayMacros,
} from '../nutritionCalculations';

describe('nutritionCalculations', () => {
  describe('GOAL_PRESETS', () => {
    it('every preset macro distribution sums to exactly 100%', () => {
      for (const preset of GOAL_PRESETS) {
        expect(preset.proteinPct + preset.carbsPct + preset.fatPct).toBe(100);
      }
    });
  });

  describe('calculateMacroBreakdown', () => {
    it('converts macro percentages and calorie targets into grams and g/kg body weight', () => {
      // 2400 kcal, 30% P (720/4 = 180g), 44% C (1056/4 = 264g), 26% F (624/9 = 69.33 -> 69g), 80kg -> 2.3 g/kg
      const res = calculateMacroBreakdown(2400, 30, 44, 80);
      expect(res).toEqual({
        fatPct: 26,
        proteinG: 180,
        carbsG: 264,
        fatG: 69,
        proteinPerKg: '2.3',
        weightKg: 80,
      });
    });

    it('enforces a 15% minimum fat floor and defaults weight to 75 kg when missing or invalid', () => {
      const res = calculateMacroBreakdown(2000, 45, 50, undefined);
      expect(res.fatPct).toBe(15);
      expect(res.weightKg).toBe(75);
      expect(res.proteinG).toBe(225); // 2000 * 0.45 / 4
      expect(res.carbsG).toBe(250); // 2000 * 0.50 / 4
      expect(res.fatG).toBe(33); // Math.round(2000 * 0.15 / 9)
      expect(res.proteinPerKg).toBe('3.0');
    });
  });

  describe('calculateDayCalorieTargets', () => {
    it('adds training bonus and subtracts rest delta while guarding 1200 kcal minimum', () => {
      expect(calculateDayCalorieTargets(2400, 300, 200)).toEqual({
        trainingDayKcal: 2700,
        restDayKcal: 2200,
      });

      expect(calculateDayCalorieTargets(1350, 150, 400)).toEqual({
        trainingDayKcal: 1500,
        restDayKcal: 1200,
      });
    });
  });

  describe('clampCalorieTarget', () => {
    it('clamps calorie targets between 1200 and 7500 kcal and rounds decimals', () => {
      expect(clampCalorieTarget(900)).toBe(1200);
      expect(clampCalorieTarget(9000)).toBe(7500);
      expect(clampCalorieTarget(2449.6)).toBe(2450);
    });
  });

  describe('getMealSlotsForCount', () => {
    it('returns exact meal slot names for 3 to 6 meals and clamps out-of-range values', () => {
      expect(getMealSlotsForCount(3)).toEqual(['Śniadanie', 'Obiad', 'Kolacja']);
      expect(getMealSlotsForCount(6)).toHaveLength(6);
      expect(getMealSlotsForCount(6)).toContain('Posiłek potreningowy');
      expect(getMealSlotsForCount(1)).toEqual(['Śniadanie', 'Obiad', 'Kolacja']);
      expect(getMealSlotsForCount(10)).toHaveLength(6);
    });
  });

  describe('sumMealDayMacros', () => {
    it('sums calories and macros across all meals of the day', () => {
      const meals: MealEntry[] = [
        {
          id: 'm1',
          slot: 'Śniadanie',
          title: 'Jajecznica',
          calories: 520,
          proteinG: 32,
          carbsG: 35,
          fatG: 26,
          prepTimeMin: 12,
          ingredients: [],
          instructions: 'Usmaż',
        },
        {
          id: 'm2',
          slot: 'Obiad',
          title: 'Łosoś z ryżem',
          calories: 780,
          proteinG: 48,
          carbsG: 82,
          fatG: 28,
          prepTimeMin: 25,
          ingredients: [],
          instructions: 'Upiecz',
        },
      ];

      expect(sumMealDayMacros(meals)).toEqual({
        calories: 1300,
        proteinG: 80,
        carbsG: 117,
        fatG: 54,
      });
    });

    it('returns zeros for empty meals array', () => {
      expect(sumMealDayMacros([])).toEqual({
        calories: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
      });
    });
  });

  describe('parseDietExclusionsList', () => {
    it('parses comma-separated allergies/exclusions, trims whitespace, drops empties, and enforces limit', () => {
      expect(parseDietExclusionsList(' orzechy , , laktoza,  gluten ', 20)).toEqual([
        'orzechy',
        'laktoza',
        'gluten',
      ]);
      expect(parseDietExclusionsList('a,b,c,d', 2)).toEqual(['a', 'b']);
    });
  });
});
