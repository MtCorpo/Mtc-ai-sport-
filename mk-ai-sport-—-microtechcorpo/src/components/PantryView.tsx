import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Package,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, type PantryScanItem } from '../services/api';
import { deleteUserDoc, savePantryItem } from '../services/firestoreService';
import type { PantryItem, UserProfile } from '../types';
import { normalizeScannedPantryItem, partitionPantryScanItems } from '../utils/pantryParser';

interface PantryViewProps {
  profile: UserProfile;
  pantryItems: PantryItem[];
}

export const PantryView: React.FC<PantryViewProps> = ({ profile, pantryItems }) => {
  const [contextLocation, setContextLocation] = useState<'lodówka' | 'szafka' | 'zakupy'>('lodówka');
  const [scanning, setScanning] = useState(false);
  const [scanSummary, setScanSummary] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [uncertainQueue, setUncertainQueue] = useState<PantryScanItem[]>([]);

  // Manual Add Form
  const [manualName, setManualName] = useState('');
  const [manualQty, setManualQty] = useState(1);
  const [manualUnit, setManualUnit] = useState('szt');
  const [manualCategory, setManualCategory] = useState('Nabiał i jaja');

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const confirmedItems = pantryItems.filter((i) => i.status === 'confirmed');
  const pendingSavedItems = pantryItems.filter((i) => i.status === 'needs_confirmation');

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setScanError(null);
    setScanSummary(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      setScanning(true);
      try {
        const result = await api.scanPantryImage({
          imageBase64: dataUrl,
          mimeType: file.type || 'image/jpeg',
          contextLocation,
        });
        setScanSummary(result.summary);

        const { highConfidence, needsReview } = partitionPantryScanItems(result.items || []);

        // Save high-confidence items as confirmed; NEVER save uncertain detections as confirmed!
        for (const okItem of highConfidence) {
          await savePantryItem(profile.uid, normalizeScannedPantryItem(okItem, 'confirmed'));
        }

        // Hold uncertain items in review queue (and do NOT mark confirmed)
        setUncertainQueue((prev) => [...prev, ...needsReview]);
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'Nie udało się przeanalizować zdjęcia.');
      } finally {
        setScanning(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const confirmUncertainItem = async (idx: number, item: PantryScanItem) => {
    await savePantryItem(profile.uid, normalizeScannedPantryItem(item, 'confirmed'));
    setUncertainQueue((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    await savePantryItem(profile.uid, {
      name: manualName.trim(),
      quantity: Number(manualQty) || 1,
      unit: manualUnit.trim() || 'szt',
      category: manualCategory,
      status: 'confirmed',
      confidence: 1,
      source: 'manual',
    });
    setManualName('');
    setManualQty(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B162C]">Moja spiżarnia i Skaner AI</h1>
          <p className="text-sm text-[#5E6C82]">
            Rozpoznawanie produktów ze zdjęć lodówki lub szafki z kontrolą pewności AI.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-white border border-[#C9D1DC] shadow-[0_2px_8px_rgba(11,22,44,0.03)]">
          {(['lodówka', 'szafka', 'zakupy'] as const).map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => setContextLocation(loc)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer transition-colors ${
                contextLocation === loc
                  ? 'bg-[#0F2E5C] text-white'
                  : 'text-[#435166] hover:text-[#0B162C] hover:bg-[#F2F4F8]'
              }`}
            >
              {loc}
            </button>
          ))}
        </div>
      </div>

      {/* Scanner Upload Card */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <h2 className="font-display text-lg font-bold text-[#0B162C]">
            Analiza zdjęcia produktów ({contextLocation})
          </h2>
          <p className="text-xs text-[#5E6C82] leading-relaxed">
            AI automatycznie szacuje ilości. Produkty o niepewnym rozpoznaniu wymagają Twojego potwierdzenia i nie są zapisywane jako potwierdzone zapasy.
          </p>

          <input
            ref={uploadInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={scanning}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] disabled:opacity-60 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>{scanning ? 'Analizowanie...' : 'Zrób zdjęcie'}</span>
            </button>
            <button
              type="button"
              disabled={scanning}
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-xs font-semibold text-[#0B162C] hover:border-[#0F2E5C] hover:text-[#091D3A] disabled:opacity-60 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#0F2E5C]" />
              <span>Prześlij zdjęcie z dysku</span>
            </button>
          </div>

          {previewUrl && (
            <div className="rounded-xl overflow-hidden border border-[#C9D1DC] bg-[#F2F4F8] max-h-56">
              <img src={previewUrl} alt="Podgląd analizowanego zdjęcia" className="w-full h-48 object-cover" />
            </div>
          )}

          {scanSummary && (
            <p className="text-xs text-[#166534] bg-[#EAF7EE] border border-[#BBF7D0] rounded-xl p-3 font-medium">
              {scanSummary}
            </p>
          )}
          {scanError && (
            <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3 font-medium">
              {scanError}
            </p>
          )}
        </div>

        {/* Manual Add Card */}
        <form
          onSubmit={handleManualAdd}
          className="lg:col-span-6 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
        >
          <h2 className="font-display text-lg font-bold text-[#0B162C]">Dodaj produkt ręcznie</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-[#435166]">Nazwa produktu</span>
              <input
                type="text"
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="np. Pierś z kurczaka, Ryż basmati"
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2.5 text-sm text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Ilość</span>
              <input
                type="number"
                min={0.1}
                step={0.1}
                value={manualQty}
                onChange={(e) => setManualQty(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2.5 text-sm text-[#0B162C] font-mono focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Jednostka</span>
              <select
                value={manualUnit}
                onChange={(e) => setManualUnit(e.target.value)}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              >
                <option value="g">g</option>
                <option value="kg">kg</option>
                <option value="ml">ml</option>
                <option value="l">l</option>
                <option value="szt">szt</option>
                <option value="op">op</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#435166]">Kategoria</span>
            <select
              value={manualCategory}
              onChange={(e) => setManualCategory(e.target.value)}
              className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            >
              <option value="Nabiał i jaja">Nabiał i jaja</option>
              <option value="Mięso i ryby">Mięso i ryby</option>
              <option value="Zboża">Zboża</option>
              <option value="Warzywa i owoce">Warzywa i owoce</option>
              <option value="Napoje">Napoje</option>
              <option value="Zdrowe tłuszcze">Zdrowe tłuszcze</option>
              <option value="Inne">Inne</option>
            </select>
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Dodaj do spiżarni</span>
          </button>
        </form>
      </div>

      {/* Uncertain Items Queue (Never auto-saved as confirmed!) */}
      {(uncertainQueue.length > 0 || pendingSavedItems.length > 0) && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-[#B45309]">
            <AlertCircle className="w-5 h-5" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">
              Produkty wymagające Twojego potwierdzenia ({uncertainQueue.length + pendingSavedItems.length})
            </h2>
          </div>
          <p className="text-xs text-[#78350F]">
            Rozpoznanie było niepewne — potwierdź nazwę oraz ilość przed dodaniem do potwierdzonych zapasów.
          </p>

          <div className="space-y-3">
            {uncertainQueue.map((item, idx) => (
              <div
                key={`${item.name}_${idx}`}
                className="p-4 rounded-xl bg-white border border-[#FDE68A] flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1 flex-1 min-w-[220px]">
                  {item.clarificationQuestion && (
                    <p className="text-xs text-[#091D3A] font-semibold">{item.clarificationQuestion}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) =>
                        setUncertainQueue((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it))
                        )
                      }
                      className="rounded-lg bg-[#F2F4F8] border border-[#B9C3D1] px-2.5 py-1.5 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                    />
                    <input
                      type="number"
                      step={0.1}
                      value={item.quantity}
                      onChange={(e) =>
                        setUncertainQueue((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, quantity: Number(e.target.value) } : it))
                        )
                      }
                      className="w-20 rounded-lg bg-[#F2F4F8] border border-[#B9C3D1] px-2.5 py-1.5 text-sm text-[#0B162C] font-mono focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                    />
                    <span className="text-xs text-[#435166]">{item.unit}</span>
                    <span className="text-xs font-mono text-[#5E6C82]">
                      (pewność {Math.round(item.confidence * 100)}%)
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => confirmUncertainItem(idx, item)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Potwierdź</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUncertainQueue((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 rounded-xl border border-[#C9D1DC] text-[#5E6C82] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                    aria-label="Odrzuć"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Confirmed Inventory Table */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Package className="w-5 h-5 text-[#0F2E5C]" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">
              Potwierdzone zapasy ({confirmedItems.length})
            </h2>
          </div>
        </div>

        {confirmedItems.length > 0 ? (
          <div className="divide-y divide-[#D8DFE8] border-t border-[#D8DFE8]">
            {confirmedItems.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0B162C] truncate">{item.name}</p>
                  <p className="text-xs text-[#5E6C82]">
                    {item.category} · {item.source === 'ai_photo' ? 'Skan AI' : 'Dodane ręcznie'}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono tabular-nums text-sm font-semibold text-[#0B162C]">
                    {item.quantity} {item.unit}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteUserDoc(profile.uid, 'pantryItems', item.id)}
                    className="p-2 rounded-lg text-[#8B97AA] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer transition-colors"
                    aria-label="Usuń produkt"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#5E6C82] py-4">
            Twoja spiżarnia jest pusta — zeskanuj zdjęcie lub dodaj produkty ręcznie.
          </p>
        )}
      </div>
    </div>
  );
};
