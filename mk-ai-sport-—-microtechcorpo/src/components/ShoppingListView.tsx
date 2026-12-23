import React, { useState } from 'react';
import { Check, Plus, RefreshCw, ShoppingBag, Trash2, Truck } from 'lucide-react';
import {
  deleteUserDoc,
  replaceShoppingList,
  savePantryItem,
  saveShoppingItem,
} from '../services/firestoreService';
import type { MealPlanDay, NavSection, PantryItem, ShoppingItem, UserProfile } from '../types';
import { calculateMissingShoppingItems } from '../utils/pantryParser';

interface ShoppingListViewProps {
  profile: UserProfile;
  mealPlans: MealPlanDay[];
  pantryItems: PantryItem[];
  shoppingItems: ShoppingItem[];
  onOrderViaMkExpress: (itemsToOrder: ShoppingItem[]) => void;
  onNavigate: (section: NavSection) => void;
}

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({
  profile,
  mealPlans,
  pantryItems,
  shoppingItems,
  onOrderViaMkExpress,
  onNavigate,
}) => {
  const [generating, setGenerating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState(1);
  const [newUnit, setNewUnit] = useState('szt');

  const handleGenerateFromMealPlan = async () => {
    setGenerating(true);
    try {
      const missingItems = calculateMissingShoppingItems(mealPlans, pantryItems);
      await replaceShoppingList(profile.uid, shoppingItems, missingItems);
    } finally {
      setGenerating(false);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await saveShoppingItem(profile.uid, {
      name: newName.trim(),
      quantityNeeded: Number(newQty) || 1,
      unit: newUnit,
      category: 'Własne',
      checked: false,
      fromMealPlan: false,
    });
    setNewName('');
    setNewQty(1);
  };

  const moveCheckedToPantry = async () => {
    const checked = shoppingItems.filter((s) => s.checked);
    for (const item of checked) {
      await savePantryItem(profile.uid, {
        name: item.name,
        quantity: item.quantityNeeded,
        unit: item.unit,
        category: item.category || 'Inne',
        status: 'confirmed',
        confidence: 1,
        source: 'manual',
      });
      await deleteUserDoc(profile.uid, 'shoppingList', item.id);
    }
  };

  const uncheckedItems = shoppingItems.filter((s) => !s.checked);
  const checkedCount = shoppingItems.length - uncheckedItems.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B162C]">Lista zakupów</h1>
          <p className="text-sm text-[#5E6C82]">
            Automatycznie odejmuje potwierdzone zapasy z Twojej spiżarni od 7-dniowego jadłospisu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={generating || mealPlans.length === 0}
            onClick={handleGenerateFromMealPlan}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] disabled:opacity-50 cursor-pointer shadow-xs"
          >
            <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
            <span>Przelicz z jadłospisu i spiżarni</span>
          </button>

          {uncheckedItems.length > 0 && (
            <button
              type="button"
              onClick={() => onOrderViaMkExpress(uncheckedItems)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#C9D1DC] bg-white text-xs font-semibold text-[#0B162C] hover:border-[#0F2E5C] hover:text-[#091D3A] cursor-pointer"
            >
              <Truck className="w-4 h-4 text-[#0F2E5C]" />
              <span>Zamów przez MK Express</span>
            </button>
          )}
        </div>
      </div>

      {mealPlans.length === 0 && (
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#435166]">
            Wygeneruj najpierw 7-dniowy plan żywieniowy AI, aby lista zakupów mogła automatycznie wyliczyć brakujące składniki.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('nutrition')}
            className="px-3.5 py-2 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer"
          >
            Przejdź do planu żywieniowego
          </button>
        </div>
      )}

      {/* Manual Add Row */}
      <form
        onSubmit={handleAddManual}
        className="bg-white border border-[#C9D1DC] rounded-2xl p-4 flex flex-wrap items-center gap-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
      >
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Dodaj własny produkt do kupienia..."
          className="flex-1 min-w-[200px] rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3.5 py-2 text-sm text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
        />
        <input
          type="number"
          min={0.1}
          step={0.1}
          value={newQty}
          onChange={(e) => setNewQty(Number(e.target.value))}
          className="w-24 rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] font-mono focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
        />
        <select
          value={newUnit}
          onChange={(e) => setNewUnit(e.target.value)}
          className="rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
        >
          <option value="szt">szt</option>
          <option value="g">g</option>
          <option value="kg">kg</option>
          <option value="ml">ml</option>
          <option value="l">l</option>
          <option value="op">op</option>
        </select>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Dodaj</span>
        </button>
      </form>

      {/* Shopping Items */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#0F2E5C]" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">
              Brakujące produkty ({uncheckedItems.length} do kupienia)
            </h2>
          </div>

          {checkedCount > 0 && (
            <button
              type="button"
              onClick={moveCheckedToPantry}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Przenieś kupione ({checkedCount}) do spiżarni</span>
            </button>
          )}
        </div>

        {shoppingItems.length > 0 ? (
          <div className="divide-y divide-[#D8DFE8] border-t border-[#D8DFE8]">
            {shoppingItems.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() =>
                    saveShoppingItem(profile.uid, { ...item, checked: !item.checked }, item.id)
                  }
                  className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      item.checked
                        ? 'bg-[#15803D] border-[#15803D] text-white'
                        : 'border-[#B9C3D1] bg-[#F2F4F8]'
                    }`}
                  >
                    {item.checked && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium truncate ${
                        item.checked ? 'line-through text-[#8B97AA]' : 'text-[#0B162C]'
                      }`}
                    >
                      {item.name}
                    </p>
                    <p className="text-xs text-[#5E6C82]">
                      {item.category || 'Spożywcze'} · {item.fromMealPlan ? 'Z jadłospisu' : 'Ręczne'}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min={0.1}
                    step={0.5}
                    value={item.quantityNeeded}
                    onChange={(e) =>
                      saveShoppingItem(
                        profile.uid,
                        { ...item, quantityNeeded: Number(e.target.value) || 0 },
                        item.id
                      )
                    }
                    className="w-20 rounded-lg bg-[#F2F4F8] border border-[#B9C3D1] px-2 py-1 text-xs text-[#0B162C] font-mono text-right focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                  />
                  <span className="text-xs text-[#5E6C82] w-8">{item.unit}</span>
                  <button
                    type="button"
                    onClick={() => deleteUserDoc(profile.uid, 'shoppingList', item.id)}
                    className="p-2 rounded-lg text-[#8B97AA] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer transition-colors"
                    aria-label="Usuń z listy"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#5E6C82] py-4">
            Lista zakupów jest pusta. Przelicz zapotrzebowanie z jadłospisu lub dodaj własne pozycje.
          </p>
        )}
      </div>
    </div>
  );
};
