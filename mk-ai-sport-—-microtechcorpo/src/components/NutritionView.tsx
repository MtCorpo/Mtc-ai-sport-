import React, { useState } from 'react';
import {
  Clock,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { saveMealPlanDays, updateSingleMealDay, upsertUserProfile } from '../services/firestoreService';
import type { DietConfigOptions, MealEntry, MealPlanDay, UserProfile, Workout } from '../types';
import { parseDietExclusionsList, sumMealDayMacros } from '../utils/nutritionCalculations';

interface NutritionViewProps {
  profile: UserProfile;
  workouts: Workout[];
  mealPlans: MealPlanDay[];
}

const DAY_NAMES = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];

export const NutritionView: React.FC<NutritionViewProps> = ({ profile, workouts, mealPlans }) => {
  const jsDay = new Date().getDay();
  const todayIdx = jsDay === 0 ? 6 : jsDay - 1;

  const [selectedDay, setSelectedDay] = useState<number>(todayIdx);
  const [generating, setGenerating] = useState(false);
  const [swappingMealId, setSwappingMealId] = useState<string | null>(null);
  const [selectedMeal, setSelectedMeal] = useState<{ day: MealPlanDay; meal: MealEntry } | null>(null);
  const [showPrefs, setShowPrefs] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Nutrition Preferences State
  const [prefText, setPrefText] = useState(profile.dietPreferences || '');
  const [caloriesTarget, setCaloriesTarget] = useState(profile.dailyCaloriesTarget);
  const [mealsPerDay, setMealsPerDay] = useState(profile.mealsPerDay || 5);
  const [goalMode, setGoalMode] = useState<NonNullable<DietConfigOptions['goalMode']>>('rekompozycja');
  const [trainingTime, setTrainingTime] = useState<NonNullable<DietConfigOptions['trainingTime']>>('wieczor');
  const [allergiesText, setAllergiesText] = useState((profile.allergies || []).join(', '));
  const [exclusionsText, setExclusionsText] = useState((profile.exclusions || []).join(', '));
  const [savingPrefs, setSavingPrefs] = useState(false);

  const sortedPlans = [...mealPlans].sort((a, b) => a.dayIndex - b.dayIndex);
  const activeDayPlan = sortedPlans.find((d) => d.dayIndex === selectedDay);
  const dayWorkouts = workouts.filter((w) => w.dayOfWeek === selectedDay);

  const handleGenerate7Days = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await api.generateMealPlan(profile, workouts, {
        goalMode,
        trainingTime,
      });
      const formatted = (res.days || []).map((d, idx) => ({
        dayIndex: typeof d.dayIndex === 'number' ? d.dayIndex : idx,
        dayName: d.dayName || DAY_NAMES[idx] || `Dzień ${idx + 1}`,
        targetCalories: d.targetCalories || profile.dailyCaloriesTarget,
        meals: (d.meals || []).map((m, mIdx) => ({
          ...m,
          id: m.id || `meal_${idx}_${mIdx}_${Date.now()}`,
        })),
      }));
      await saveMealPlanDays(profile.uid, formatted);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się wygenerować planu żywieniowego.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSwapMeal = async (day: MealPlanDay, meal: MealEntry) => {
    setSwappingMealId(meal.id);
    setError(null);
    try {
      const alt = await api.generateMealAlternative({
        slot: meal.slot,
        currentTitle: meal.title,
        targetCalories: meal.calories,
        profile,
      });
      const updatedMeals = day.meals.map((m) =>
        m.id === meal.id
          ? {
              ...alt,
              id: meal.id,
              slot: meal.slot,
            }
          : m
      );
      await updateSingleMealDay(profile.uid, { ...day, meals: updatedMeals });
      if (selectedMeal?.meal.id === meal.id) {
        setSelectedMeal({ day: { ...day, meals: updatedMeals }, meal: { ...alt, id: meal.id, slot: meal.slot } });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się wygenerować zamiennika.');
    } finally {
      setSwappingMealId(null);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      await upsertUserProfile(
        profile.uid,
        profile.email,
        {
          dietPreferences: prefText.trim(),
          dailyCaloriesTarget: Number(caloriesTarget) || 2400,
          mealsPerDay: Number(mealsPerDay) || 5,
          allergies: parseDietExclusionsList(allergiesText, 50),
          exclusions: parseDietExclusionsList(exclusionsText, 50),
        },
        false
      );
      setShowPrefs(false);
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B162C]">Plan żywieniowy AI (7 dni)</h1>
          <p className="text-sm text-[#5E6C82]">
            Skoordynowany z treningiem · Cel:{' '}
            <span className="font-mono tabular-nums font-semibold text-[#0B162C]">
              {profile.dailyCaloriesTarget} kcal
            </span>{' '}
            · {profile.mealsPerDay || 5} posiłków · Alergie:{' '}
            {(profile.allergies || []).length > 0 ? profile.allergies?.join(', ') : 'brak'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowPrefs((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#C9D1DC] bg-white text-xs font-semibold text-[#26344B] hover:border-[#0F2E5C] hover:text-[#091D3A] cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#0F2E5C]" />
            <span>Preferencje i alergie</span>
          </button>

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate7Days}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-sm hover:bg-[#0A2144] disabled:opacity-60 transition-colors cursor-pointer shadow-xs"
          >
            <Sparkles className="w-4 h-4" />
            <span>{generating ? 'Generowanie jadłospisu (7 dni)...' : 'Wygeneruj plan 7-dniowy AI'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Preferences Editor */}
      {showPrefs && (
        <form
          onSubmit={handleSavePreferences}
          className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
        >
          <h2 className="font-display text-base font-bold text-[#0B162C]">Parametry diety i wykluczenia</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Kaloryczność bazowa (kcal)</span>
              <input
                type="number"
                min={1200}
                max={6500}
                step={50}
                value={caloriesTarget}
                onChange={(e) => setCaloriesTarget(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] font-mono focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Liczba posiłków</span>
              <input
                type="number"
                min={3}
                max={6}
                value={mealsPerDay}
                onChange={(e) => setMealsPerDay(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] font-mono focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Styl żywienia</span>
              <input
                type="text"
                value={prefText}
                onChange={(e) => setPrefText(e.target.value)}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Tryb celu treningowego (makro AI)</span>
              <select
                value={goalMode}
                onChange={(e) => setGoalMode(e.target.value as NonNullable<DietConfigOptions['goalMode']>)}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              >
                <option value="rekompozycja">Rekompozycja (B 30% / W 45% / T 25%)</option>
                <option value="redukcja">Redukcja tkanki tłuszczowej (wysokie białko)</option>
                <option value="masa">Budowa masy mięśniowej (nadwyżka)</option>
                <option value="sila">Siła i moc sportowa</option>
                <option value="wytrzymalosc">Wytrzymałość / biegi (wyższe węgle)</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Standardowa pora treningu</span>
              <select
                value={trainingTime}
                onChange={(e) => setTrainingTime(e.target.value as NonNullable<DietConfigOptions['trainingTime']>)}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              >
                <option value="rano">Rano (06:00–10:00)</option>
                <option value="poludnie">Południe (11:00–15:00)</option>
                <option value="wieczor">Popołudnie / wieczór (16:00–21:00)</option>
              </select>
            </label>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Alergie (oddziel przecinkiem)</span>
              <input
                type="text"
                value={allergiesText}
                onChange={(e) => setAllergiesText(e.target.value)}
                placeholder="np. orzechy, gluten, laktoza"
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Wykluczone produkty</span>
              <input
                type="text"
                value={exclusionsText}
                onChange={(e) => setExclusionsText(e.target.value)}
                placeholder="np. owoce morza, cebula"
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowPrefs(false)}
              className="px-4 py-2 rounded-xl border border-[#C9D1DC] text-xs font-semibold text-[#435166] hover:text-[#0B162C] cursor-pointer"
            >
              Anuluj
            </button>
            <button
              type="submit"
              disabled={savingPrefs}
              className="px-5 py-2 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] cursor-pointer"
            >
              {savingPrefs ? 'Zapisywanie...' : 'Zapisz parametry'}
            </button>
          </div>
        </form>
      )}

      {/* 7-Day Selector */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {DAY_NAMES.map((day, idx) => (
          <button
            key={day}
            type="button"
            onClick={() => setSelectedDay(idx)}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedDay === idx
                ? 'bg-[#0F2E5C] text-white border-[#0F2E5C]'
                : 'bg-white text-[#26344B] border-[#C9D1DC] hover:border-[#0F2E5C] hover:text-[#091D3A]'
            }`}
          >
            {day}
          </button>
        ))}
      </div>

      {/* Coordination Banner */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <span className="text-[#435166]">
          Koordynacja z treningiem ({DAY_NAMES[selectedDay]}):{' '}
          <strong className="text-[#091D3A]">
            {dayWorkouts.length > 0
              ? dayWorkouts.map((w) => `${w.title} (${w.intensity})`).join(', ')
              : 'Dzień regeneracji'}
          </strong>
        </span>
        {activeDayPlan && (
          <span className="font-mono tabular-nums font-semibold text-[#0B162C]">
            Suma dnia: {sumMealDayMacros(activeDayPlan.meals).calories} kcal (cel{' '}
            {activeDayPlan.targetCalories} kcal)
          </span>
        )}
      </div>

      {/* Meals List */}
      {activeDayPlan ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeDayPlan.meals.map((meal) => (
            <div
              key={meal.id}
              className="bg-white border border-[#C9D1DC] rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0F2E5C]">{meal.slot}</span>
                  <span className="font-mono tabular-nums text-[#5E6C82] inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {meal.prepTimeMin} min
                  </span>
                </div>
                <h3 className="font-display text-base font-bold text-[#0B162C] leading-snug">{meal.title}</h3>
                <p className="text-xs font-mono tabular-nums text-[#435166]">
                  {meal.calories} kcal · B {meal.proteinG}g · W {meal.carbsG}g · T {meal.fatG}g
                </p>
                <div className="pt-2 border-t border-[#D8DFE8] space-y-1">
                  {meal.ingredients.slice(0, 4).map((ing, i) => (
                    <p key={i} className="text-xs text-[#26344B] flex justify-between gap-2">
                      <span className="truncate">{ing.name}</span>
                      <span className="font-mono tabular-nums text-[#5E6C82] shrink-0">
                        {ing.quantity} {ing.unit}
                      </span>
                    </p>
                  ))}
                  {meal.ingredients.length > 4 && (
                    <p className="text-[11px] text-[#5E6C82]">+{meal.ingredients.length - 4} więcej składników</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedMeal({ day: activeDayPlan, meal })}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer"
                >
                  Przepis i składniki
                </button>
                <button
                  type="button"
                  disabled={swappingMealId === meal.id}
                  onClick={() => handleSwapMeal(activeDayPlan, meal)}
                  title="Zamień na alternatywne danie AI"
                  className="inline-flex items-center gap-1.5 py-2 px-3 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-xs font-semibold text-[#091D3A] hover:border-[#0F2E5C] hover:bg-[#E9EEF5] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${swappingMealId === meal.id ? 'animate-spin' : ''}`} />
                  <span>Zamień</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-10 text-center space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <Utensils className="w-8 h-8 text-[#0F2E5C]/70 mx-auto" />
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[#0B162C]">Brak zapisanego jadłospisu</h2>
            <p className="text-sm text-[#5E6C82] max-w-md mx-auto">
              Kliknij „Wygeneruj plan 7-dniowy AI”, aby utworzyć kompletny jadłospis ({profile.mealsPerDay || 5} posiłków dziennie) dopasowany do Twoich treningów i wykluczeń.
            </p>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate7Days}
            className="px-5 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-sm hover:bg-[#0A2144] cursor-pointer"
          >
            {generating ? 'Generowanie...' : 'Uruchom generator AI'}
          </button>
        </div>
      )}

      {/* Recipe Detail Modal */}
      {selectedMeal && (
        <div className="fixed inset-0 z-50 bg-[#0B162C]/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-5 my-8 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#0F2E5C]">{selectedMeal.meal.slot}</p>
                <h2 className="font-display text-xl font-bold text-[#0B162C]">{selectedMeal.meal.title}</h2>
                <p className="text-xs font-mono tabular-nums text-[#5E6C82] mt-1">
                  {selectedMeal.meal.calories} kcal · B {selectedMeal.meal.proteinG}g · W {selectedMeal.meal.carbsG}g · T{' '}
                  {selectedMeal.meal.fatG}g
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMeal(null)}
                className="p-2 text-[#5E6C82] hover:text-[#0B162C] hover:bg-[#F2F4F8] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#26344B]">Składniki i ilości</h3>
              <div className="divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8]">
                {selectedMeal.meal.ingredients.map((ing, i) => (
                  <div key={i} className="py-2 flex items-center justify-between text-sm">
                    <span className="text-[#0B162C]">{ing.name}</span>
                    <span className="font-mono tabular-nums text-[#5E6C82]">
                      {ing.quantity} {ing.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-[#26344B]">Instrukcja przygotowania</h3>
              <p className="text-sm text-[#26344B] leading-relaxed">{selectedMeal.meal.instructions}</p>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={swappingMealId === selectedMeal.meal.id}
                onClick={() => handleSwapMeal(selectedMeal.day, selectedMeal.meal)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-xs font-semibold text-[#091D3A] hover:border-[#0F2E5C] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Zaproponuj inne danie</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedMeal(null)}
                className="px-4 py-2 rounded-xl bg-[#0F2E5C] text-xs font-semibold text-white hover:bg-[#0A2144] cursor-pointer"
              >
                Zamknij
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
