import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import { api } from '../services/api';
import {
  deleteAllUserData,
  revokeOtherAuthSessions,
  syncSosResponderOptIn,
  updateAuthSession,
  upsertUserProfile,
} from '../services/firestoreService';
import type { AuthSession, SportLevel, UserProfile } from '../types';
import { PWAInstallButton } from './PWAWidgets';

interface ProfileViewProps {
  profile: UserProfile;
  authSessions: AuthSession[];
  currentSessionId: string;
  onMarkSession2FAVerified: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenLoginPanel?: () => void | Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  authSessions,
  currentSessionId,
  onMarkSession2FAVerified,
  onSignOut,
  onOpenLoginPanel,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [sportLevel, setSportLevel] = useState<SportLevel>(profile.sportLevel);
  const [primaryGoal, setPrimaryGoal] = useState(profile.primaryGoal);
  const [weightKg, setWeightKg] = useState(profile.weightKg || 75);
  const [heightCm, setHeightCm] = useState(profile.heightCm || 178);
  const [dailyCaloriesTarget, setDailyCaloriesTarget] = useState(profile.dailyCaloriesTarget);
  const [sosRegionLabel, setSosRegionLabel] = useState(profile.privacySettings?.sosRegionLabel || 'Warszawa Centrum');

  const [shareSosLocation, setShareSosLocation] = useState(Boolean(profile.privacySettings?.shareSosLocation));
  const [receiveNearbySos, setReceiveNearbySos] = useState(Boolean(profile.privacySettings?.receiveNearbySos));
  const [shareAggregateDemand, setShareAggregateDemand] = useState(profile.privacySettings?.shareAggregateDemand ?? true);

  const [workoutReminders, setWorkoutReminders] = useState(profile.notificationSettings?.workoutReminders ?? true);
  const [mealReminders, setMealReminders] = useState(profile.notificationSettings?.mealReminders ?? true);
  const [hydrationReminders, setHydrationReminders] = useState(profile.notificationSettings?.hydrationReminders ?? true);
  const [sosAlerts, setSosAlerts] = useState(profile.notificationSettings?.sosAlerts ?? true);

  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // 2FA TOTP Setup State
  const [totpDraft, setTotpDraft] = useState<{
    secretBase32: string;
    otpauthUri: string;
    encryptedSecret: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpBusy, setTotpBusy] = useState(false);
  const [totpMessage, setTotpMessage] = useState<string | null>(null);
  const [totpError, setTotpError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedOk(false);
    try {
      await upsertUserProfile(
        profile.uid,
        profile.email,
        {
          displayName: displayName.trim(),
          sportLevel,
          primaryGoal: primaryGoal.trim(),
          weightKg,
          heightCm,
          dailyCaloriesTarget,
          privacySettings: {
            shareSosLocation,
            receiveNearbySos,
            sosRegionLabel: sosRegionLabel.trim() || 'Polska',
            shareAggregateDemand,
          },
          notificationSettings: {
            workoutReminders,
            mealReminders,
            hydrationReminders,
            sosAlerts,
          },
        },
        false
      );
      await syncSosResponderOptIn(profile.uid, displayName.trim(), sosRegionLabel.trim() || 'Polska', receiveNearbySos);
      setSavedOk(true);
    } finally {
      setSaving(false);
    }
  };

  const handleStart2FASetup = async () => {
    setTotpError(null);
    setTotpMessage(null);
    setTotpBusy(true);
    try {
      const setup = await api.setupTwoFactor();
      setTotpDraft(setup);
      setTotpCode('');
    } catch (err) {
      setTotpError(err instanceof Error ? err.message : 'Nie udało się wygenerować konfiguracji 2FA.');
    } finally {
      setTotpBusy(false);
    }
  };

  const handleConfirm2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpDraft) return;
    setTotpError(null);
    setTotpBusy(true);
    try {
      const res = await api.verifyTwoFactor(totpCode.trim(), totpDraft.encryptedSecret);
      if (!res.valid) {
        setTotpError('Nieprawidłowy 6-cyfrowy kod. Sprawdź zegar urządzenia lub spróbuj ponownie.');
        return;
      }
      await upsertUserProfile(
        profile.uid,
        profile.email,
        {
          twoFactorEnabled: true,
          twoFactorSecretEnc: totpDraft.encryptedSecret,
        },
        false
      );
      await onMarkSession2FAVerified();
      setTotpDraft(null);
      setTotpCode('');
      setTotpMessage('Uwierzytelnianie dwuetapowe (2FA TOTP) zostało włączone.');
    } catch (err) {
      setTotpError(err instanceof Error ? err.message : 'Błąd aktywacji 2FA.');
    } finally {
      setTotpBusy(false);
    }
  };

  const handleDisable2FA = async () => {
    setTotpBusy(true);
    setTotpError(null);
    try {
      await upsertUserProfile(
        profile.uid,
        profile.email,
        {
          twoFactorEnabled: false,
          twoFactorSecretEnc: '',
        },
        false
      );
      setTotpMessage('Uwierzytelnianie dwuetapowe (2FA) zostało wyłączone.');
    } finally {
      setTotpBusy(false);
    }
  };

  const handleDeleteAll = async () => {
    setDeleting(true);
    try {
      await deleteAllUserData(profile.uid);
      await onSignOut();
    } finally {
      setDeleting(false);
    }
  };

  const activeSessions = authSessions.filter((s) => !s.revoked);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B162C]">Profil, bezpieczeństwo i sesje</h1>
          <p className="text-sm text-[#5E6C82]">
            Konto: {profile.email} · Rola: {profile.role === 'admin' ? 'Administrator' : 'Użytkownik'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <PWAInstallButton />
          {onOpenLoginPanel && (
            <button
              type="button"
              onClick={onOpenLoginPanel}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-xs font-semibold text-[#0F2E5C] hover:border-[#0F2E5C] cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[#0F2E5C]" />
              <span>Panel logowania</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#C9D1DC] bg-white text-xs font-semibold text-[#0B162C] hover:border-[#0F2E5C] hover:text-[#091D3A] cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-[#0F2E5C]" />
            <span>Wyloguj</span>
          </button>
        </div>
      </div>

      {/* 2FA (TOTP) Security Center */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0F2E5C]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B162C]">
                Uwierzytelnianie dwuetapowe (2FA TOTP)
              </h2>
              <p className="text-xs text-[#5E6C82]">
                Status:{' '}
                <strong className={profile.twoFactorEnabled ? 'text-[#15803D]' : 'text-[#26344B]'}>
                  {profile.twoFactorEnabled ? 'Aktywne (kod z aplikacji Authenticator)' : 'Wyłączone'}
                </strong>
              </p>
            </div>
          </div>

          {profile.twoFactorEnabled ? (
            <button
              type="button"
              disabled={totpBusy}
              onClick={handleDisable2FA}
              className="px-4 py-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
            >
              Wyłącz 2FA
            </button>
          ) : !totpDraft ? (
            <button
              type="button"
              disabled={totpBusy}
              onClick={handleStart2FASetup}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>{totpBusy ? 'Generowanie...' : 'Włącz ochronę 2FA'}</span>
            </button>
          ) : null}
        </div>

        {totpMessage && (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#EAF7EE] px-4 py-2.5 text-xs text-[#166534] font-medium">
            {totpMessage}
          </div>
        )}
        {totpError && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B] font-medium">
            {totpError}
          </div>
        )}

        {totpDraft && (
          <form onSubmit={handleConfirm2FA} className="p-4 rounded-xl bg-[#F2F4F8] border border-[#B8C4D4] space-y-4">
            <p className="text-xs text-[#26344B] leading-relaxed">
              Dodaj poniższy klucz w aplikacji uwierzytelniającej (Google Authenticator, Apple Hasła lub Authy), a następnie wpisz pierwszy 6-cyfrowy kod:
            </p>
            <div className="p-3 rounded-lg bg-white border border-[#C9D1DC] space-y-1">
              <p className="text-[11px] text-[#5E6C82]">Klucz konfiguracji Base32:</p>
              <p className="font-mono text-sm font-bold text-[#091D3A] select-all break-all">{totpDraft.secretBase32}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Kod 6 cyfr"
                className="w-40 rounded-xl bg-white border border-[#B9C3D1] px-3.5 py-2 text-sm font-mono tracking-widest text-[#0B162C] focus:border-[#0F2E5C] focus:outline-none"
              />
              <button
                type="submit"
                disabled={totpBusy || totpCode.length !== 6}
                className="px-4 py-2 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] cursor-pointer disabled:opacity-50"
              >
                Potwierdź i aktywuj 2FA
              </button>
              <button
                type="button"
                onClick={() => setTotpDraft(null)}
                className="px-3 py-2 rounded-xl border border-[#C9D1DC] bg-white text-xs font-semibold text-[#435166] hover:text-[#0B162C] cursor-pointer"
              >
                Anuluj
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Active Sessions & Remote Device Sign-out */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Laptop className="w-5 h-5 text-[#0F2E5C]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B162C]">
                Aktywne sesje i urządzenia ({activeSessions.length})
              </h2>
              <p className="text-xs text-[#5E6C82]">
                Możesz zdalnie zakończyć dostęp na dowolnym innym urządzeniu.
              </p>
            </div>
          </div>

          {activeSessions.length > 1 && (
            <button
              type="button"
              onClick={() => revokeOtherAuthSessions(profile.uid, currentSessionId, authSessions)}
              className="px-3.5 py-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] cursor-pointer"
            >
              Wyloguj wszystkie inne urządzenia
            </button>
          )}
        </div>

        <div className="divide-y divide-[#D8DFE8] border-t border-[#D8DFE8]">
          {activeSessions.length > 0 ? (
            activeSessions.map((sess) => {
              const isCurrent = sess.id === currentSessionId;
              return (
                <div key={sess.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <Smartphone className="w-4 h-4 text-[#0F2E5C] shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0B162C] truncate">
                        {sess.deviceLabel}{' '}
                        {isCurrent && <span className="text-[#0F2E5C]">(Bieżąca sesja)</span>}
                      </p>
                      <p className="text-[#5E6C82]">
                        Ostatnia aktywność: {new Date(sess.lastActiveAt).toLocaleString('pl-PL')} ·{' '}
                        {sess.rememberDevice ? 'Urządzenie zapamiętane' : 'Sesja tymczasowa'}
                      </p>
                    </div>
                  </div>
                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() =>
                        updateAuthSession(profile.uid, sess.id, {
                          revoked: true,
                          lastActiveAt: new Date().toISOString(),
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] font-semibold hover:bg-[#FEE2E2] cursor-pointer"
                    >
                      Wyloguj zdalnie
                    </button>
                  )}
                </div>
              );
            })
          ) : (
            <p className="py-3 text-xs text-[#5E6C82]">Brak zarejestrowanych innych aktywnych sesji.</p>
          )}
        </div>
      </div>

      {/* Athlete, Privacy & Notification Settings Form */}
      <form onSubmit={handleSave} className="space-y-6">
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5 text-[#0F2E5C]" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">Dane sportowca</h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Imię / pseudonim</span>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Poziom sportowy</span>
              <select
                value={sportLevel}
                onChange={(e) => setSportLevel(e.target.value as SportLevel)}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              >
                <option value="początkujący">Początkujący</option>
                <option value="średniozaawansowany">Średniozaawansowany</option>
                <option value="zaawansowany">Zaawansowany</option>
                <option value="zawodnik">Zawodnik</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#435166]">Główny cel</span>
            <input
              type="text"
              required
              value={primaryGoal}
              onChange={(e) => setPrimaryGoal(e.target.value)}
              className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Waga (kg)</span>
              <input
                type="number"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] font-mono focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Wzrost (cm)</span>
              <input
                type="number"
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] font-mono focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Cel kcal</span>
              <input
                type="number"
                value={dailyCaloriesTarget}
                onChange={(e) => setDailyCaloriesTarget(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] font-mono focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Obszar / Miasto</span>
              <input
                type="text"
                value={sosRegionLabel}
                onChange={(e) => setSosRegionLabel(e.target.value)}
                className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
              />
            </label>
          </div>
        </div>

        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-[#0F2E5C]" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">Ustawienia prywatności</h2>
          </div>

          <label className="flex items-center justify-between py-2 cursor-pointer">
            <span className="text-sm text-[#26344B]">
              Domyślna zgoda na przybliżoną lokalizację podczas alertu SOS
            </span>
            <input
              type="checkbox"
              checked={shareSosLocation}
              onChange={(e) => setShareSosLocation(e.target.checked)}
              className="accent-[#0F2E5C] w-4 h-4"
            />
          </label>
          <label className="flex items-center justify-between py-2 cursor-pointer border-t border-[#D8DFE8]">
            <span className="text-sm text-[#26344B]">
              Dobrowolne powiadomienia SOS od pobliskich sportowców
            </span>
            <input
              type="checkbox"
              checked={receiveNearbySos}
              onChange={(e) => setReceiveNearbySos(e.target.checked)}
              className="accent-[#0F2E5C] w-4 h-4"
            />
          </label>
          <label className="flex items-center justify-between py-2 cursor-pointer border-t border-[#D8DFE8]">
            <span className="text-sm text-[#26344B]">
              Zanonimizowane statystyki zapotrzebowania na wodę (bez danych zdrowotnych)
            </span>
            <input
              type="checkbox"
              checked={shareAggregateDemand}
              onChange={(e) => setShareAggregateDemand(e.target.checked)}
              className="accent-[#0F2E5C] w-4 h-4"
            />
          </label>
        </div>

        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[#0F2E5C]" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">Ustawienia powiadomień</h2>
          </div>

          {[
            { label: 'Przypomnienia o zaplanowanych treningach', checked: workoutReminders, set: setWorkoutReminders },
            { label: 'Przypomnienia o posiłkach', checked: mealReminders, set: setMealReminders },
            { label: 'Przypomnienia o nawodnieniu MICROKROPELKA', checked: hydrationReminders, set: setHydrationReminders },
            { label: 'Alerty bezpieczeństwa SOS', checked: sosAlerts, set: setSosAlerts },
          ].map((item, idx) => (
            <label
              key={item.label}
              className={`flex items-center justify-between py-2 cursor-pointer ${idx > 0 ? 'border-t border-[#D8DFE8]' : ''}`}
            >
              <span className="text-sm text-[#26344B]">{item.label}</span>
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => item.set(e.target.checked)}
                className="accent-[#0F2E5C] w-4 h-4"
              />
            </label>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-[#0F2E5C] text-white font-semibold text-sm hover:bg-[#0A2144] transition-colors cursor-pointer shadow-xs"
          >
            {saving ? 'Zapisywanie...' : 'Zapisz ustawienia konta'}
          </button>
          {savedOk && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
              <CheckCircle2 className="w-4 h-4" />
              Zmiany zapisane
            </span>
          )}
        </div>
      </form>

      {/* Delete All User Data */}
      <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-6 space-y-3">
        <h2 className="font-display text-base font-bold text-[#991B1B]">Usuwanie danych konta</h2>
        <p className="text-xs text-[#7F1D1D]">
          Możesz trwale usunąć cały swój profil, urządzenia wearable, pomiary, plany treningowe, jadłospisy, spiżarnię, playlisty oraz historię aktywności.
        </p>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#FCA5A5] bg-white text-xs font-semibold text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Usuń wszystkie moje dane</span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteAll}
              className="px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C] cursor-pointer"
            >
              {deleting ? 'Usuwanie...' : 'Potwierdzam trwałe usunięcie danych'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-4 py-2 rounded-xl border border-[#C9D1DC] bg-white text-xs font-semibold text-[#26344B] cursor-pointer"
            >
              Anuluj
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
