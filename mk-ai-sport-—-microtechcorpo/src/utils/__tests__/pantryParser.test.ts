import { describe, expect, it } from 'vitest';
import type { PantryScanItem } from '../../services/api';
import type { MealPlanDay, PantryItem } from '../../types';
import {
  PANTRY_AUTO_CONFIRM_CONFIDENCE,
  calculateMissingShoppingItems,
  normalizeScannedPantryItem,
  partitionPantryScanItems,
} from '../pantryParser';

describe('pantryParser', () => {
  describe('partitionPantryScanItems', () => {
    it('auto-confirms only items with confidence >= 0.82 and needsConfirmation=false', () => {
      const scanResults: PantryScanItem[] = [
        {
          name: 'Jaja kurze',
          quantity: 10,
          unit: 'szt',
          category: 'Nabiał i jaja',
          confidence: 0.95,
          needsConfirmation: false,
        },
        {
          name: 'Skyr naturalny',
          quantity: 2,
          unit: 'szt',
          category: 'Nabiał i jaja',
          confidence: PANTRY_AUTO_CONFIRM_CONFIDENCE, // exact threshold boundary
          needsConfirmation: false,
        },
        {
          name: 'Płatki owsiane',
          quantity: 500,
          unit: 'g',
          category: 'Zboża',
          confidence: 0.819, // just below threshold
          needsConfirmation: false,
        },
        {
          name: 'Masło orzechowe',
          quantity: 1,
          unit: 'szt',
          category: 'Tłuszcze',
          confidence: 0.96, // high confidence, but AI flagged needsConfirmation=true
          needsConfirmation: true,
          clarificationQuestion: 'Czy to masło 100% bez soli i cukru?',
        },
      ];

      const { highConfidence, needsReview } = partitionPantryScanItems(scanResults);

      expect(highConfidence.map((i) => i.name)).toEqual(['Jaja kurze', 'Skyr naturalny']);
      expect(needsReview.map((i) => i.name)).toEqual(['Płatki owsiane', 'Masło orzechowe']);
    });

    it('handles empty scan lists cleanly', () => {
      expect(partitionPantryScanItems([])).toEqual({
        highConfidence: [],
        needsReview: [],
      });
    });
  });

  describe('normalizeScannedPantryItem', () => {
    it('fills fallback quantity, unit, category and preserves ai_photo source', () => {
      const normalized = normalizeScannedPantryItem(
        {
          name: 'Banan',
          quantity: 0,
          unit: '',
          category: '',
          confidence: 0.9,
          needsConfirmation: false,
        },
        'confirmed'
      );

      expect(normalized).toEqual({
        name: 'Banan',
        quantity: 1,
        unit: 'szt',
        category: 'Inne',
        status: 'confirmed',
        confidence: 0.9,
        source: 'ai_photo',
      });
    });
  });

  describe('calculateMissingShoppingItems', () => {
    const sampleMealPlans: MealPlanDay[] = [
      {
        id: 'day_0',
        userId: 'u_1',
        dayIndex: 0,
        dayName: 'Poniedziałek',
        targetCalories: 2400,
        meals: [
          {
            id: 'm1',
            slot: 'Śniadanie',
            title: 'Owsianka',
            calories: 500,
            proteinG: 30,
            carbsG: 65,
            fatG: 12,
            prepTimeMin: 10,
            instructions: 'Ugotuj.',
            ingredients: [
              { name: ' Płatki owsiane ', quantity: 80, unit: 'g', category: 'Zboża' },
              { name: 'Banan', quantity: 1, unit: 'szt', category: 'Owoce' },
              { name: 'Mleko 2%', quantity: 250, unit: 'ml', category: 'Nabiał' },
            ],
          },
          {
            id: 'm2',
            slot: 'Obiad',
            title: 'Kurczak z ryżem',
            calories: 700,
            proteinG: 50,
            carbsG: 80,
            fatG: 15,
            prepTimeMin: 25,
            instructions: 'Usmaż.',
            ingredients: [
              { name: 'płatki owsiane', quantity: 40, unit: 'G', category: 'Zboża' }, // aggregates case-insensitively to 120g
              { name: 'Pierś z kurczaka', quantity: 200, unit: 'g', category: 'Mięso' },
            ],
          },
        ],
      },
    ];

    it('aggregates ingredients across meals and subtracts only confirmed pantry items', () => {
      const pantry: PantryItem[] = [
        {
          id: 'p1',
          userId: 'u_1',
          name: 'Płatki Owsiane',
          quantity: 50,
          unit: 'g',
          category: 'Zboża',
          status: 'confirmed',
          source: 'manual',
        },
        {
          id: 'p2',
          userId: 'u_1',
          name: 'Banan',
          quantity: 3,
          unit: 'szt',
          category: 'Owoce',
          status: 'confirmed',
          source: 'ai_photo',
        },
        {
          id: 'p3',
          userId: 'u_1',
          name: 'Pierś z kurczaka',
          quantity: 500,
          unit: 'g',
          category: 'Mięso',
          status: 'needs_confirmation', // unconfirmed inventory must NEVER reduce shopping list
          source: 'ai_photo',
        },
      ];

      const missing = calculateMissingShoppingItems(sampleMealPlans, pantry);

      // Płatki owsiane: 80 + 40 - 50 = 70 g
      // Banan: 1 - 3 = -2 -> omitted
      // Mleko 2%: 250 ml -> 250 ml
      // Pierś z kurczaka: needs_confirmation ignored -> 200 g
      expect(missing).toEqual([
        {
          name: 'Płatki owsiane',
          quantityNeeded: 70,
          unit: 'g',
          category: 'Zboża',
          checked: false,
          fromMealPlan: true,
        },
        {
          name: 'Mleko 2%',
          quantityNeeded: 250,
          unit: 'ml',
          category: 'Nabiał',
          checked: false,
          fromMealPlan: true,
        },
        {
          name: 'Pierś z kurczaka',
          quantityNeeded: 200,
          unit: 'g',
          category: 'Mięso',
          checked: false,
          fromMealPlan: true,
        },
      ]);
    });

    it('rounds fractional differences cleanly to 1 decimal place', () => {
      const plans: MealPlanDay[] = [
        {
          id: 'd1',
          userId: 'u1',
          dayIndex: 0,
          dayName: 'Poniedziałek',
          targetCalories: 2000,
          meals: [
            {
              id: 'm1',
              slot: 'Śniadanie',
              title: 'Koktajl',
              calories: 300,
              proteinG: 20,
              carbsG: 30,
              fatG: 8,
              prepTimeMin: 5,
              instructions: 'Zmiksuj.',
              ingredients: [{ name: 'Mleko', quantity: 0.7, unit: 'l', category: 'Nabiał' }],
            },
          ],
        },
      ];
      const pantry: PantryItem[] = [
        {
          id: 'p1',
          userId: 'u1',
          name: 'Mleko',
          quantity: 0.2,
          unit: 'l',
          category: 'Nabiał',
          status: 'confirmed',
          source: 'manual',
        },
      ];

      const missing = calculateMissingShoppingItems(plans, pantry);
      expect(missing[0].quantityNeeded).toBe(0.5);
    });
  });
});
