import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MealPlanDay, UserProfile, Workout } from '../../types';
import { AiDietConfiguratorPanel } from '../CoachHubModules';
import { NutritionView } from '../NutritionView';

const mockGenerateMealPlan = vi.fn();
const mockGenerateMealAlternative = vi.fn();
const mockSaveMealPlanDays = vi.fn();
const mockUpdateSingleMealDay = vi.fn();
const mockUpsertUserProfile = vi.fn();

vi.mock('../../services/api', () => ({
  api: {
    generateMealPlan: (...args: unknown[]) => mockGenerateMealPlan(...args),
    generateMealAlternative: (...args: unknown[]) => mockGenerateMealAlternative(...args),
  },
}));

vi.mock('../../services/firestoreService', () => ({
  saveMealPlanDays: (...args: unknown[]) => mockSaveMealPlanDays(...args),
  updateSingleMealDay: (...args: unknown[]) => mockUpdateSingleMealDay(...args),
  upsertUserProfile: (...args: unknown[]) => mockUpsertUserProfile(...args),
  addActivityLog: vi.fn(),
  deleteUserDoc: vi.fn(),
  saveEcosystemOrder: vi.fn(),
  saveWorkout: vi.fn(),
}));

const profile: UserProfile = {
  uid: 'u_nutri_1',
  displayName: 'Marek Sport',
  email: 'marek@example.com',
  role: 'user',
  sportLevel: 'zaawansowany',
  primaryGoal: 'Redukcja',
  weightKg: 80,
  dailyCaloriesTarget: 2400,
  mealsPerDay: 4,
  dietPreferences: 'zbilansowana sportowa',
  allergies: ['orzechy'],
};

const workouts: Workout[] = [
  {
    id: 'w1',
    userId: 'u_nutri_1',
    title: 'Bieg tempowy',
    dayOfWeek: 0,
    type: 'biegowy',
    durationMin: 50,
    intensity: 'wysoka',
    status: 'zaplanowany',
    exercises: [],
  },
];

const existingPlans: MealPlanDay[] = [
  {
    id: 'day_0',
    userId: 'u_nutri_1',
    dayIndex: 0,
    dayName: 'Poniedziałek',
    targetCalories: 2600,
    meals: [
      {
        id: 'm_1',
        slot: 'Śniadanie',
        title: 'Omlet białkowy',
        calories: 550,
        proteinG: 40,
        carbsG: 45,
        fatG: 20,
        prepTimeMin: 12,
        ingredients: [{ name: 'Jaja', quantity: 4, unit: 'szt', category: 'Nabiał' }],
        instructions: 'Usmaż na patelni.',
      },
      {
        id: 'm_2',
        slot: 'Obiad',
        title: 'Indyk z kaszą',
        calories: 750,
        proteinG: 55,
        carbsG: 85,
        fatG: 18,
        prepTimeMin: 25,
        ingredients: [{ name: 'Indyk', quantity: 200, unit: 'g', category: 'Mięso' }],
        instructions: 'Upiecz indyka.',
      },
    ],
  },
];

describe('Nutrition & AI Diet Configurator Modules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpsertUserProfile.mockResolvedValue(undefined);
    mockSaveMealPlanDays.mockResolvedValue(undefined);
    mockUpdateSingleMealDay.mockResolvedValue(undefined);
  });

  describe('AiDietConfiguratorPanel', () => {
    it('recalculates macro grams, training/rest calories, and meal slots on preset and meal count changes', async () => {
      const user = userEvent.setup();
      render(
        <AiDietConfiguratorPanel
          profile={profile}
          workouts={workouts}
          mealPlans={existingPlans}
        />
      );

      // Initial state: rekompozycja (30/44/26%) on 2400 kcal, 80 kg -> B 180 g, W 264 g, T 69 g
      expect(screen.getByText('180 g')).toBeInTheDocument();
      expect(screen.getByText('264 g')).toBeInTheDocument();
      expect(screen.getByText('69 g')).toBeInTheDocument();
      expect(screen.getByText('2600 kcal')).toBeInTheDocument(); // 2400 + 200
      expect(screen.getByText('2250 kcal')).toBeInTheDocument(); // 2400 - 150
      expect(screen.getByText('Sloty posiłków (4):')).toBeInTheDocument();

      // Switch preset to "Budowa masy mięśniowej" (26/52/22%, +350/-50)
      await user.click(screen.getByRole('button', { name: /Budowa masy mięśniowej/i }));
      // 2400 * 0.26 / 4 = 156 g protein, 2400 * 0.52 / 4 = 312 g carbs, 2400 * 0.22 / 9 = 59 g fat
      expect(screen.getByText('156 g')).toBeInTheDocument();
      expect(screen.getByText('312 g')).toBeInTheDocument();
      expect(screen.getByText('59 g')).toBeInTheDocument();
      expect(screen.getByText('2750 kcal')).toBeInTheDocument(); // 2400 + 350
      expect(screen.getByText('2350 kcal')).toBeInTheDocument(); // 2400 - 50

      // Change meal count to 6 and verify "Posiłek potreningowy" slot appears
      await user.click(screen.getByRole('button', { name: '6' }));
      expect(screen.getByText('Sloty posiłków (6):')).toBeInTheDocument();
      expect(screen.getByText('Posiłek potreningowy')).toBeInTheDocument();
    });

    it('generates and saves a 7-day meal plan with configured macro & timing options', async () => {
      const user = userEvent.setup();
      mockGenerateMealPlan.mockResolvedValue({
        days: [
          {
            dayIndex: 0,
            dayName: 'Poniedziałek',
            targetCalories: 2550,
            meals: [],
          },
        ],
      });

      render(
        <AiDietConfiguratorPanel
          profile={profile}
          workouts={workouts}
          mealPlans={[]}
        />
      );

      await user.click(screen.getByRole('button', { name: /Redukcja tkanki tłuszczowej/i }));
      await user.click(screen.getByRole('button', { name: 'Wygeneruj 7-dniowy jadłospis AI' }));

      await waitFor(() => {
        expect(mockUpsertUserProfile).toHaveBeenCalledTimes(1);
        expect(mockGenerateMealPlan).toHaveBeenCalledWith(
          expect.objectContaining({
            dailyCaloriesTarget: 2400,
            mealsPerDay: 4,
            allergies: ['orzechy'],
          }),
          workouts,
          expect.objectContaining({
            goalMode: 'redukcja',
            proteinPct: 34,
            carbsPct: 38,
            fatPct: 28,
            trainingDayBonusKcal: 150,
            restDayDeltaKcal: 250,
          })
        );
        expect(mockSaveMealPlanDays).toHaveBeenCalledTimes(1);
      });

      expect(
        await screen.findByText(/Wygenerowano i zapisano 7-dniowy jadłospis AI/i)
      ).toBeInTheDocument();
    });
  });

  describe('NutritionView', () => {
    it('displays accurate daily meal calorie sum and swaps a meal using AI alternative', async () => {
      const user = userEvent.setup();
      mockGenerateMealAlternative.mockResolvedValue({
        slot: 'Śniadanie',
        title: 'Owsianka proteinowa z jagodami',
        calories: 540,
        proteinG: 38,
        carbsG: 60,
        fatG: 14,
        prepTimeMin: 10,
        ingredients: [{ name: 'Płatki owsiane', quantity: 70, unit: 'g', category: 'Zboża' }],
        instructions: 'Ugotuj na mleku.',
      });

      render(
        <NutritionView
          profile={profile}
          workouts={workouts}
          mealPlans={existingPlans}
        />
      );

      // Select Poniedziałek tab explicitly (dayIndex 0)
      await user.click(screen.getByRole('button', { name: 'Poniedziałek' }));

      // 550 + 750 = 1300 kcal
      expect(screen.getByText(/Suma dnia: 1300 kcal \(cel 2600 kcal\)/)).toBeInTheDocument();
      expect(screen.getByText('Omlet białkowy')).toBeInTheDocument();

      const swapButtons = screen.getAllByRole('button', { name: 'Zamień' });
      await user.click(swapButtons[0]);

      await waitFor(() => {
        expect(mockGenerateMealAlternative).toHaveBeenCalledWith({
          slot: 'Śniadanie',
          currentTitle: 'Omlet białkowy',
          targetCalories: 550,
          profile,
        });
        expect(mockUpdateSingleMealDay).toHaveBeenCalledWith(
          'u_nutri_1',
          expect.objectContaining({
            id: 'day_0',
            meals: expect.arrayContaining([
              expect.objectContaining({
                id: 'm_1',
                title: 'Owsianka proteinowa z jagodami',
              }),
            ]),
          })
        );
      });
    });
  });
});
