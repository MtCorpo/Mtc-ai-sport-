import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { SportLevel } from '../types';

export type AuthLanguage = 'pl' | 'en';

interface AuthGateProps {
  onGuestEnter: () => void;
  onGoogleLogin: (rememberDevice: boolean) => Promise<void>;
  onAppleLogin: (rememberDevice: boolean) => Promise<void>;
  onEmailLogin: (email: string, password: string, rememberDevice: boolean) => Promise<void>;
  onEmailRegister: (email: string, password: string, displayName: string, rememberDevice: boolean) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  authError: string | null;
  authSuccess: string | null;
  loading: boolean;
  defaultOpenModal?: boolean;
  language?: AuthLanguage;
  onLanguageChange?: (lang: AuthLanguage) => void;
}

const LOGIN_GRAPHIC_SRC = './assets/aistudio/1797870510849_111345e2.jpg';

export const AuthGate: React.FC<AuthGateProps> = ({
  onGuestEnter,
  onGoogleLogin,
  onEmailLogin,
  onEmailRegister,
  onPasswordReset,
  authError,
  authSuccess,
  loading,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const [modalMode, setModalMode] = useState<'register' | 'reset' | null>(null);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [resetEmail, setResetEmail] = useState('');

  useEffect(() => {
    if (!modalMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalMode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalMode]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLocalError('Wpisz adres e-mail i hasło.');
      return;
    }
    setLocalError(null);
    await onEmailLogin(trimmedEmail, password, true);
  };

  const handleForgotClick = async () => {
    setLocalError(null);
    const trimmed = email.trim();
    if (trimmed && trimmed.includes('@')) {
      await onPasswordReset(trimmed);
      return;
    }
    setResetEmail(trimmed);
    setModalMode('reset');
  };

  const handleRegisterOpen = () => {
    setLocalError(null);
    setRegEmail(email.trim());
    setRegPassword(password);
    setModalMode('register');
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regEmail.trim() || regPassword.length < 6) return;
    setLocalError(null);
    await onEmailRegister(regEmail.trim(), regPassword, regName.trim(), true);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setLocalError(null);
    await onPasswordReset(resetEmail.trim());
  };

  const visibleError = localError || authError;

  return (
    <div className="min-h-screen w-full bg-[#070E16] flex items-center justify-center overflow-hidden select-none">
      <h1 className="sr-only">MK-AISPORT.AI.STUDIO — Zaloguj się</h1>

      <div className="relative w-[min(100vw,calc(100dvh*2980/4196))] aspect-[2980/4196] shrink-0">
        <img
          src={LOGIN_GRAPHIC_SRC}
          alt="MK-AISPORT.AI.STUDIO Athletic Performance AI"
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-fill pointer-events-none block"
        />

        {(visibleError || authSuccess) && !modalMode && (
          <div
            role={visibleError ? 'alert' : 'status'}
            className={`absolute top-[2%] inset-x-[6%] z-30 rounded-xl px-4 py-2.5 text-xs font-medium text-center border backdrop-blur-md shadow-lg ${
              visibleError
                ? 'bg-[#2A1014]/92 border-[#F87171]/60 text-[#FECACA]'
                : 'bg-[#0C2618]/92 border-[#4ADE80]/60 text-[#BBF7D0]'
            }`}
          >
            {visibleError || authSuccess}
          </div>
        )}

        <form onSubmit={handleLoginSubmit} noValidate className="contents">
          {/* E-mail lub login input aligned to graphic field */}
          <input
            type="text"
            inputMode="email"
            autoComplete="username"
            aria-label="E-mail lub login"
            value={email}
            disabled={loading}
            onFocus={() => setEmailFocused(true)}
            onBlur={() => setEmailFocused(false)}
            onChange={(e) => {
              setEmail(e.target.value);
              if (localError) setLocalError(null);
            }}
            className={`absolute left-[28.6%] top-[50.9%] w-[49.2%] h-[4.05%] z-20 rounded-md px-1.5 text-[clamp(12px,2.2vh,18px)] outline-none transition-colors select-text focus-visible:ring-1 focus-visible:ring-[#E59E34]/60 ${
              emailFocused || email.length > 0
                ? 'bg-[#242c36] text-white caret-[#E59E34]'
                : 'bg-transparent text-transparent caret-transparent cursor-text'
            }`}
          />

          {/* Hasło input aligned to graphic field */}
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            aria-label="Hasło"
            value={password}
            disabled={loading}
            onFocus={() => setPasswordFocused(true)}
            onBlur={() => setPasswordFocused(false)}
            onChange={(e) => {
              setPassword(e.target.value);
              if (localError) setLocalError(null);
            }}
            className={`absolute left-[28.6%] top-[60.1%] w-[42.8%] h-[4.0%] z-20 rounded-md px-1.5 text-[clamp(12px,2.2vh,18px)] outline-none transition-colors select-text focus-visible:ring-1 focus-visible:ring-[#E59E34]/60 ${
              passwordFocused || password.length > 0
                ? `bg-[#1a232b] text-white caret-[#E59E34] ${showPassword ? 'tracking-normal' : 'tracking-[0.2em]'}`
                : 'bg-transparent text-transparent caret-transparent cursor-text'
            }`}
          />

          {/* Ikona oka (Pokaż / ukryj hasło) */}
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            disabled={loading}
            aria-label={showPassword ? 'Ukryj hasło' : 'Pokaż hasło'}
            aria-pressed={showPassword}
            className="absolute left-[72.2%] top-[59.8%] w-[6.6%] h-[4.62%] z-20 rounded-lg bg-transparent hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59E34]/80 cursor-pointer flex items-center justify-center"
          >
            {showPassword && (
              <span
                aria-hidden="true"
                className="w-[52%] h-[2px] bg-[#E59E34] -rotate-45 rounded-full pointer-events-none"
              />
            )}
          </button>

          {/* Link: Zapomniałeś hasła? */}
          <button
            type="button"
            onClick={() => {
              void handleForgotClick();
            }}
            disabled={loading}
            aria-label="Zapomniałeś hasła?"
            className="absolute left-[55.5%] top-[65.4%] w-[23.8%] h-[2.5%] z-20 rounded bg-transparent hover:bg-[#E59E34]/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59E34]/80 cursor-pointer disabled:opacity-50"
          />

          {/* Główny złoty przycisk: Zaloguj się */}
          <button
            type="submit"
            disabled={loading}
            aria-label="Zaloguj się"
            className="absolute left-[22.3%] top-[69.67%] w-[56.8%] h-[5.12%] z-20 rounded-xl bg-transparent hover:bg-white/10 active:bg-black/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE099] transition-colors cursor-pointer disabled:opacity-60"
          />
        </form>

        {/* Przycisk: Zaloguj się przez MTC OS / Google */}
        <button
          type="button"
          onClick={() => {
            setLocalError(null);
            void onGoogleLogin(true);
          }}
          disabled={loading}
          aria-label="Zaloguj się przez MTC OS / Google"
          className="absolute left-[22.3%] top-[78.76%] w-[56.8%] h-[4.62%] z-20 rounded-xl bg-transparent hover:bg-white/10 active:bg-black/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59E34]/80 transition-colors cursor-pointer disabled:opacity-60"
        />

        {/* Przycisk: Wejdź jako gość / tymczasowy */}
        <button
          type="button"
          onClick={() => {
            setLocalError(null);
            onGuestEnter();
          }}
          disabled={loading}
          aria-label="Wejdź jako gość / tymczasowy"
          className="absolute left-[22.3%] top-[84.87%] w-[56.8%] h-[4.69%] z-20 rounded-xl bg-transparent hover:bg-white/10 active:bg-black/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59E34]/80 transition-colors cursor-pointer disabled:opacity-60"
        />

        {/* Link: Zarejestruj się */}
        <button
          type="button"
          onClick={handleRegisterOpen}
          disabled={loading}
          aria-label="Zarejestruj się"
          className="absolute left-[51.8%] top-[91.3%] w-[18.0%] h-[3.0%] z-20 rounded bg-transparent hover:bg-[#E59E34]/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E59E34]/80 cursor-pointer disabled:opacity-50"
        />
      </div>

      {/* Okno otwierane wyłącznie po kliknięciu "Zarejestruj się" lub "Zapomniałeś hasła?" */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 bg-[#050B12]/80 backdrop-blur-sm flex items-center justify-center p-4 select-text"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setModalMode(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-submodal-title"
            className="w-full max-w-sm rounded-2xl bg-[#111C2A] text-white border border-[#E59E34]/55 p-6 space-y-4 shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="auth-submodal-title" className="font-display text-lg font-bold text-white">
                  {modalMode === 'register' ? 'Zarejestruj się' : 'Zapomniałeś hasła?'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="Zamknij"
                className="p-1.5 rounded-lg text-white/65 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {visibleError && (
              <div className="rounded-xl border border-[#F87171]/60 bg-[#2A1014] px-3.5 py-2.5 text-xs text-[#FECACA]">
                {visibleError}
              </div>
            )}

            {authSuccess && (
              <div className="rounded-xl border border-[#4ADE80]/60 bg-[#0C2618] px-3.5 py-2.5 text-xs text-[#BBF7D0]">
                {authSuccess}
              </div>
            )}

            {modalMode === 'register' ? (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-white/80">Imię lub login</span>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="np. Jan Kowalski"
                    className="w-full rounded-xl bg-[#1A232B] border border-white/20 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#E59E34]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-white/80">E-mail</span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="twoj.email@domena.pl"
                    className="w-full rounded-xl bg-[#1A232B] border border-white/20 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#E59E34]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-white/80">Hasło</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Minimum 6 znaków"
                    className="w-full rounded-xl bg-[#1A232B] border border-white/20 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#E59E34]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#E59E34] to-[#D48A1E] text-[#140E05] font-bold text-sm hover:brightness-105 transition cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                >
                  <span>{loading ? 'Przetwarzanie...' : 'Utwórz konto'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetSubmit} className="space-y-3.5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-white/80">E-mail</span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="twoj.email@domena.pl"
                    className="w-full rounded-xl bg-[#1A232B] border border-white/20 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#E59E34]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#E59E34] to-[#D48A1E] text-[#140E05] font-bold text-sm hover:brightness-105 transition cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                >
                  <span>{loading ? 'Przetwarzanie...' : 'Wyślij link resetujący'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

interface EmailVerificationGateProps {
  user: User;
  onResendVerification: () => Promise<void>;
  onRefreshStatus: () => Promise<void>;
  onSignOut: () => Promise<void>;
  message: string | null;
  error: string | null;
}

export const EmailVerificationGate: React.FC<EmailVerificationGateProps> = ({
  user,
  onResendVerification,
  onRefreshStatus,
  onSignOut,
  message,
  error,
}) => {
  return (
    <div className="min-h-screen bg-[#E6EAF0] text-[#0B162C] flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-[#C9D1DC] rounded-2xl p-8 space-y-5 shadow-[0_6px_24px_rgba(11,22,44,0.06)]">
        <div className="flex items-center gap-3 text-[#0F2E5C]">
          <div className="w-11 h-11 rounded-xl bg-[#E9EEF5] flex items-center justify-center shrink-0">
            <MailCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider">Weryfikacja adresu e-mail</p>
            <h1 className="font-display text-xl font-bold text-[#0B162C]">Potwierdź swoje konto MK AI SPORT</h1>
          </div>
        </div>

        <p className="text-sm text-[#435166] leading-relaxed">
          Wysłaliśmy link weryfikacyjny na adres <strong className="text-[#091D3A]">{user.email}</strong>. Ze względów bezpieczeństwa dostęp do bazy danych i AI Trenera jest aktywowany po kliknięciu linku.
        </p>

        {message && (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#EAF7EE] px-4 py-3 text-xs text-[#166534]">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onRefreshStatus}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] cursor-pointer shadow-xs"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Sprawdź status weryfikacji</span>
          </button>
          <button
            type="button"
            onClick={onResendVerification}
            className="px-4 py-2.5 rounded-xl border border-[#B9C3D1] bg-white text-xs font-semibold text-[#0B162C] hover:bg-[#F2F4F8] hover:border-[#0F2E5C] cursor-pointer"
          >
            Wyślij link ponownie
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="px-4 py-2.5 rounded-xl border border-[#C9D1DC] text-xs font-medium text-[#5E6C82] hover:text-[#0B162C] cursor-pointer"
          >
            Wyloguj
          </button>
        </div>
      </div>
    </div>
  );
};

interface TwoFactorChallengeProps {
  email: string;
  onVerify: (code: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  error: string | null;
  verifying: boolean;
}

export const TwoFactorChallengeModal: React.FC<TwoFactorChallengeProps> = ({
  email,
  onVerify,
  onSignOut,
  error,
  verifying,
}) => {
  const [code, setCode] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onVerify(code.trim());
  };

  return (
    <div className="min-h-screen bg-[#E6EAF0] text-[#0B162C] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-[#C9D1DC] rounded-2xl p-8 space-y-5 shadow-[0_6px_24px_rgba(11,22,44,0.08)]">
        <div className="flex items-center gap-3 text-[#0F2E5C]">
          <div className="w-11 h-11 rounded-xl bg-[#E9EEF5] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider">Weryfikacja dwuetapowa (2FA)</p>
            <h1 className="font-display text-xl font-bold text-[#0B162C]">Podaj kod TOTP</h1>
          </div>
        </div>

        <p className="text-xs text-[#435166] leading-relaxed">
          Konto <span className="text-[#0B162C] font-semibold">{email}</span> ma włączone uwierzytelnianie 2FA. Otwórz aplikację uwierzytelniającą (np. Google Authenticator lub Apple Hasła) i wpisz 6-cyfrowy kod.
        </p>

        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#26344B]">6-cyfrowy kod jednorazowy</span>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#0F2E5C] absolute left-3.5 top-3.5" />
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] pl-10 pr-4 py-2.5 text-lg font-mono tracking-[0.35em] text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#0F2E5C] focus:ring-2 focus:ring-[#0F2E5C]/15"
              />
            </div>
          </label>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={verifying || code.length !== 6}
              className="flex-1 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {verifying ? 'Weryfikacja...' : 'Odblokuj sesję'}
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2.5 rounded-xl border border-[#B9C3D1] text-xs font-medium text-[#435166] hover:text-[#0B162C] cursor-pointer"
            >
              Wyloguj
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface OnboardingProps {
  user: User;
  onComplete: (data: {
    displayName: string;
    sportLevel: SportLevel;
    primaryGoal: string;
    weightKg: number;
    heightCm: number;
    dailyCaloriesTarget: number;
    mealsPerDay: number;
    dietPreferences: string;
    allergies: string[];
    exclusions: string[];
    sosRegionLabel: string;
  }) => Promise<void>;
}

export const OnboardingForm: React.FC<OnboardingProps> = ({ user, onComplete }) => {
  const [displayName, setDisplayName] = useState(user.displayName || 'Sportowiec MK');
  const [sportLevel, setSportLevel] = useState<SportLevel>('średniozaawansowany');
  const [primaryGoal, setPrimaryGoal] = useState('Budowa wytrzymałości i redukcja tkanki tłuszczowej');
  const [weightKg, setWeightKg] = useState(76);
  const [heightCm, setHeightCm] = useState(179);
  const [dailyCaloriesTarget, setDailyCaloriesTarget] = useState(2500);
  const [mealsPerDay, setMealsPerDay] = useState(5);
  const [dietPreferences, setDietPreferences] = useState('Wysokobiałkowa zbilansowana');
  const [allergiesText, setAllergiesText] = useState('');
  const [exclusionsText, setExclusionsText] = useState('');
  const [sosRegionLabel, setSosRegionLabel] = useState('Warszawa Centrum');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !primaryGoal.trim()) {
      setError('Uzupełnij imię/pseudonim oraz główny cel sportowy.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onComplete({
        displayName: displayName.trim(),
        sportLevel,
        primaryGoal: primaryGoal.trim(),
        weightKg,
        heightCm,
        dailyCaloriesTarget,
        mealsPerDay,
        dietPreferences: dietPreferences.trim(),
        allergies: allergiesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        exclusions: exclusionsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        sosRegionLabel: sosRegionLabel.trim() || 'Polska',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać profilu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#E6EAF0] text-[#0B162C] flex items-center justify-center p-6">
      <div className="max-w-2xl w-full bg-white border border-[#C9D1DC] rounded-2xl p-8 space-y-6 shadow-[0_6px_24px_rgba(11,22,44,0.06)]">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#0F2E5C]">Rejestracja profilu sportowca · {user.email}</p>
          <h1 className="font-display text-2xl font-bold text-[#0B162C]">Skonfiguruj swoje konto MK AI SPORT</h1>
          <p className="text-sm text-[#5E6C82]">
            Dane posłużą do indywidualnego doboru treningów, kaloryczności i wykluczeń żywieniowych.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#26344B]">Imię lub pseudonim</span>
              <input
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#26344B]">Poziom zaawansowania</span>
              <select
                value={sportLevel}
                onChange={(e) => setSportLevel(e.target.value as SportLevel)}
                className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
              >
                <option value="początkujący">Początkujący</option>
                <option value="średniozaawansowany">Średniozaawansowany</option>
                <option value="zaawansowany">Zaawansowany</option>
                <option value="zawodnik">Zawodnik</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#26344B]">Główny cel treningowy</span>
            <input
              type="text"
              required
              maxLength={160}
              value={primaryGoal}
              onChange={(e) => setPrimaryGoal(e.target.value)}
              className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
            />
          </label>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#26344B]">Waga (kg)</span>
              <input
                type="number"
                min={30}
                max={300}
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] tabular-nums focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#26344B]">Wzrost (cm)</span>
              <input
                type="number"
                min={120}
                max={240}
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] tabular-nums focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#26344B]">Cel kcal / dzień</span>
              <input
                type="number"
                min={1200}
                max={6500}
                step={50}
                value={dailyCaloriesTarget}
                onChange={(e) => setDailyCaloriesTarget(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] tabular-nums focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#26344B]">Posiłki / dzień</span>
              <input
                type="number"
                min={3}
                max={6}
                value={mealsPerDay}
                onChange={(e) => setMealsPerDay(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] tabular-nums focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#26344B]">Preferencje żywieniowe</span>
              <input
                type="text"
                maxLength={200}
                value={dietPreferences}
                onChange={(e) => setDietPreferences(e.target.value)}
                placeholder="np. wysokobiałkowa, bez mięsa"
                className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#26344B]">Obszar / Miasto (MK Express i SOS)</span>
              <input
                type="text"
                maxLength={80}
                value={sosRegionLabel}
                onChange={(e) => setSosRegionLabel(e.target.value)}
                className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#26344B]">Alergie (oddziel przecinkiem)</span>
              <input
                type="text"
                value={allergiesText}
                onChange={(e) => setAllergiesText(e.target.value)}
                placeholder="np. orzechy, laktoza"
                className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#26344B]">Wykluczenia produktów</span>
              <input
                type="text"
                value={exclusionsText}
                onChange={(e) => setExclusionsText(e.target.value)}
                placeholder="np. wieprzowina, cukier biały"
                className="w-full rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#0F2E5C] text-white font-semibold text-sm hover:bg-[#0A2144] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-xs"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'Tworzenie indywidualnej przestrzeni...' : 'Zapisz profil i uruchom MK AI SPORT'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
