import React, { useState } from 'react';
import { Activity, Flame, Plus, Trash2 } from 'lucide-react';
import { addActivityLog, deleteUserDoc } from '../services/firestoreService';
import type { ActivityLog, UserProfile } from '../types';

interface HistoryViewProps {
  profile: UserProfile;
  activityLogs: ActivityLog[];
}

export const HistoryView: React.FC<HistoryViewProps> = ({ profile, activityLogs }) => {
  const [filterType, setFilterType] = useState<string>('all');
  const [showLogForm, setShowLogForm] = useState(false);

  const [title, setTitle] = useState('');
  const [type, setType] = useState('siłowy');
  const [durationMin, setDurationMin] = useState(45);
  const [caloriesBurned, setCaloriesBurned] = useState(350);
  const [rpe, setRpe] = useState(7);
  const [notes, setNotes] = useState('');

  const filtered = filterType === 'all' ? activityLogs : activityLogs.filter((l) => l.type === filterType);

  const totalMinutes = activityLogs.reduce((a, b) => a + b.durationMin, 0);
  const totalCalories = activityLogs.reduce((a, b) => a + b.caloriesBurned, 0);
  const avgRpe =
    activityLogs.length > 0
      ? (activityLogs.reduce((a, b) => a + b.rpe, 0) / activityLogs.length).toFixed(1)
      : '—';

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addActivityLog(profile.uid, {
      workoutTitle: title.trim(),
      type,
      durationMin: Number(durationMin) || 30,
      caloriesBurned: Number(caloriesBurned) || 250,
      rpe: Number(rpe) || 6,
      notes: notes.trim(),
      completedAt: new Date().toISOString(),
    });
    setTitle('');
    setNotes('');
    setShowLogForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B162C]">Historia aktywności</h1>
          <p className="text-sm text-[#5E6C82]">Zapisane sesje, obciążenie RPE oraz wydatkowana energia.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowLogForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] transition-colors cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Dodaj wykonaną aktywność</span>
        </button>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Liczba sesji</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B162C] mt-1">{activityLogs.length}</p>
        </div>
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Łączny czas</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B162C] mt-1">{totalMinutes} min</p>
        </div>
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Spalone kalorie</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F2E5C] mt-1">{totalCalories} kcal</p>
        </div>
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Średnie RPE</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B162C] mt-1">{avgRpe} / 10</p>
        </div>
      </div>

      {showLogForm && (
        <form
          onSubmit={handleAddManual}
          className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
        >
          <h2 className="font-display text-base font-bold text-[#0B162C]">Zapisz dodatkową aktywność</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nazwa (np. Bieg 10 km)"
              className="lg:col-span-2 rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            >
              <option value="siłowy">Siłowy</option>
              <option value="biegowy">Biegowy</option>
              <option value="interwały">Interwały</option>
              <option value="mobilność">Mobilność</option>
              <option value="zawody">Zawody</option>
            </select>
            <input
              type="number"
              min={1}
              max={600}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              placeholder="Minuty"
              className="rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] font-mono tabular-nums focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            />
            <input
              type="number"
              min={0}
              max={5000}
              value={caloriesBurned}
              onChange={(e) => setCaloriesBurned(Number(e.target.value))}
              placeholder="kcal"
              className="rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] font-mono tabular-nums focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            />
          </div>
          <div className="grid sm:grid-cols-3 gap-3 items-center">
            <label className="flex items-center gap-2 text-xs font-medium text-[#435166]">
              <span>RPE (1–10):</span>
              <input
                type="number"
                min={1}
                max={10}
                value={rpe}
                onChange={(e) => setRpe(Number(e.target.value))}
                className="w-20 rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] font-mono tabular-nums focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notatka (opcjonalnie)"
              className="rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            />
            <button
              type="submit"
              className="py-2.5 px-4 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] transition-colors cursor-pointer"
            >
              Zapisz w historii
            </button>
          </div>
        </form>
      )}

      {/* Filter & Table */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#0F2E5C]" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">Dziennik treningowy</h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['all', 'siłowy', 'biegowy', 'interwały', 'mobilność', 'zawody'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filterType === t
                    ? 'bg-[#0F2E5C] text-white'
                    : 'bg-[#F2F4F8] border border-[#C9D1DC] text-[#435166] hover:text-[#0B162C] hover:border-[#0F2E5C]'
                }`}
              >
                {t === 'all' ? 'Wszystkie' : t}
              </button>
            ))}
          </div>
        </div>

        {filtered.length > 0 ? (
          <div className="divide-y divide-[#D8DFE8] border-t border-[#D8DFE8]">
            {filtered.map((log) => (
              <div key={log.id} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold text-[#0B162C] truncate">{log.workoutTitle}</p>
                  <p className="text-xs text-[#5E6C82]">
                    {log.type || 'trening'} · {new Date(log.completedAt).toLocaleString('pl-PL')}
                    {log.notes ? ` · ${log.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-xs font-mono tabular-nums text-[#26344B] font-medium">{log.durationMin} min</span>
                  <span className="text-xs font-mono tabular-nums text-[#0F2E5C] font-semibold inline-flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    {log.caloriesBurned} kcal
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#5E6C82]">RPE {log.rpe}/10</span>
                  <button
                    type="button"
                    onClick={() => deleteUserDoc(profile.uid, 'activityLogs', log.id)}
                    className="p-2 rounded-lg text-[#8B97AA] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                    aria-label="Usuń wpis"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#5E6C82] py-6 text-center">
            Brak zapisanych aktywności dla wybranego filtra.
          </p>
        )}
      </div>
    </div>
  );
};
