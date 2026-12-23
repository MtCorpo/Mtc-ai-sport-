import type { PantryScanItem } from '../services/api';
import type { MealPlanDay, PantryItem, ShoppingItem } from '../types';

export const PANTRY_AUTO_CONFIRM_CONFIDENCE = 0.82;

export interface PartitionedPantryScan {
  highConfidence: PantryScanItem[];
  needsReview: PantryScanItem[];
}

export function partitionPantryScanItems(items: PantryScanItem[]): PartitionedPantryScan {
  const highConfidence: PantryScanItem[] = [];
  const needsReview: PantryScanItem[] = [];

  for (const item of items || []) {
    if (!item.needsConfirmation && item.confidence >= PANTRY_AUTO_CONFIRM_CONFIDENCE) {
      highConfidence.push(item);
    } else {
      needsReview.push(item);
    }
  }

  return { highConfidence, needsReview };
}

export function normalizeScannedPantryItem(
  item: PantryScanItem,
  status: PantryItem['status'] = 'confirmed'
): Omit<PantryItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'> {
  return {
    name: item.name,
    quantity: Number(item.quantity) || 1,
    unit: item.unit || 'szt',
    category: item.category || 'Inne',
    status,
    confidence: item.confidence,
    source: 'ai_photo',
  };
}

export function calculateMissingShoppingItems(
  mealPlans: MealPlanDay[],
  pantryItems: PantryItem[]
): Array<Omit<ShoppingItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> {
  const confirmedPantry = pantryItems.filter((p) => p.status === 'confirmed');
  const aggregated = new Map<string, { name: string; qty: number; unit: string; category: string }>();

  for (const day of mealPlans) {
    for (const meal of day.meals) {
      for (const ing of meal.ingredients) {
        const key = `${ing.name.trim().toLowerCase()}__${ing.unit.trim().toLowerCase()}`;
        const existing = aggregated.get(key);
        if (existing) {
          existing.qty += Number(ing.quantity) || 0;
        } else {
          aggregated.set(key, {
            name: ing.name.trim(),
            qty: Number(ing.quantity) || 0,
            unit: ing.unit.trim(),
            category: ing.category || 'Spożywcze',
          });
        }
      }
    }
  }

  const missingItems: Array<Omit<ShoppingItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = [];
  for (const [, needed] of aggregated.entries()) {
    const pantryMatch = confirmedPantry.find(
      (p) =>
        p.name.trim().toLowerCase() === needed.name.toLowerCase() &&
        p.unit.trim().toLowerCase() === needed.unit.toLowerCase()
    );
    const ownedQty = pantryMatch ? Number(pantryMatch.quantity) : 0;
    const missingQty = Number((needed.qty - ownedQty).toFixed(1));
    if (missingQty > 0) {
      missingItems.push({
        name: needed.name,
        quantityNeeded: missingQty,
        unit: needed.unit,
        category: needed.category,
        checked: false,
        fromMealPlan: true,
      });
    }
  }

  return missingItems;
}
