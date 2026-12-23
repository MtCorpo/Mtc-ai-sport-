import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  Activity,
  ChevronDown,
  Dumbbell,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  Monitor,
  Package,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  Store,
  Tablet,
  Truck,
  User as UserIcon,
  Utensils,
  Watch,
  X,
  Youtube,
} from 'lucide-react';
import {
  appleProvider,
  auth,
  googleProvider,
  SUPER_ADMIN_EMAIL,
  testFirestoreConnection,
} from './firebase';
import {
  registerAuthSession,
  seedInitialUserWorkspace,
  subscribeActiveSosAlerts,
  subscribeDemandMetrics,
  subscribeOptInSosResponders,
  subscribeSystemConfig,
  subscribeUserCollection,
  subscribeUserProfile,
  updateAuthSession,
  upsertUserProfile,
} from './services/firestoreService';
import { api } from './services/api';
import type {
  ActivityLog,
  AuthSession,
  CoachMessage,
  DemandMetric,
  DevicePreviewMode,
  EcosystemOrder,
  MealPlanDay,
  NavSection,
  OrderItem,
  PantryItem,
  ResolvedViewportMode,
  ShoppingItem,
  SosAlert,
  SosResponder,
  SyncLog,
  SystemConfig,
  UserProfile,
  VoiceActionType,
  WearableDevice,
  WearableSample,
  Workout,
  YouTubePlaylist,
} from './types';
import {
  AuthGate,
  EmailVerificationGate,
  OnboardingForm,
  TwoFactorChallengeModal,
  type AuthLanguage,
} from './components/AuthOnboarding';
import { DashboardView } from './components/DashboardView';
import { TrainingView } from './components/TrainingView';
import { AiCoachView } from './components/AiCoachView';
import { NutritionView } from './components/NutritionView';
import { PantryView } from './components/PantryView';
import { ShoppingListView } from './components/ShoppingListView';
import { YouTubeView } from './components/YouTubeView';
import { HistoryView } from './components/HistoryView';
import { DevicesView } from './components/DevicesView';
import { SosView } from './components/SosView';
import { EcosystemView } from './components/EcosystemView';
import { ProfileView } from './components/ProfileView';
import { AdminView } from './components/AdminView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAWidgets';

interface NavItemConfig {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'training', label: 'Mój trening', icon: Dumbbell },
  { id: 'coach', label: 'AI Trener', icon: MessageSquare },
  { id: 'nutrition', label: 'Plan żywieniowy', icon: Utensils },
  { id: 'pantry', label: 'Moja spiżarnia', icon: Package },
  { id: 'shopping', label: 'Lista zakupów', icon: ShoppingBag },
  { id: 'youtube', label: 'YouTube', icon: Youtube },
  { id: 'history', label: 'Historia aktywności', icon: Activity },
  { id: 'devices', label: 'Moje urządzenia', icon: Watch },
  { id: 'sos', label: 'SOS', icon: ShieldAlert },
  { id: 'mk_express', label: 'MK Express', icon: Truck },
  { id: 'marketplace', label: 'Marketplace', icon: Store },
  { id: 'profile', label: 'Profil i ustawienia', icon: UserIcon },
];

const GUEST_PROFILE: UserProfile = {
  uid: 'guest_preview',
  displayName: 'Gość MK SPORT',
  email: 'gosc@mk-aisport.ai.studio',
  role: 'user',
  sportLevel: 'średniozaawansowany',
  primaryGoal: 'Budowa formy i wytrzymałości biegowej',
  weightKg: 76,
  heightCm: 180,
  dailyCaloriesTarget: 2600,
  mealsPerDay: 4,
  dietPreferences: 'zbilansowana sportowa',
  allergies: [],
  exclusions: [],
  privacySettings: {
    shareSosLocation: false,
    receiveNearbySos: false,
    sosRegionLabel: 'Warszawa Centrum',
    shareAggregateDemand: false,
  },
  notificationSettings: {
    workoutReminders: true,
    mealReminders: true,
    hydrationReminders: true,
    sosAlerts: true,
  },
  watchNotifications: {
    workoutReminders: true,
    hydrationReminders: true,
    workoutCompletion: true,
    activityAlerts: true,
    sosAlerts: true,
  },
  wearableSyncIntervalMin: 15,
};

const GUEST_WORKOUTS: Workout[] = [
  {
    id: 'guest_wrk_1',
    userId: 'guest_preview',
    title: 'Siła funkcjonalna i stabilizacja core',
    dayOfWeek: 0,
    type: 'siłowy',
    durationMin: 55,
    intensity: 'wysoka',
    status: 'zaplanowany',
    reminderTime: '17:30',
    notes: 'Kontroluj fazę ekscentryczną przez 3 sekundy.',
    exercises: [
      { id: 'g_ex_1', name: 'Przysiad goblet z hantlem', sets: 4, reps: '10', restSec: 90, targetWeightKg: 24 },
      { id: 'g_ex_2', name: 'Wyciskanie hantli na ławce skośnej', sets: 4, reps: '8-10', restSec: 90, targetWeightKg: 22 },
      { id: 'g_ex_3', name: 'Wiosłowanie hantlem w opadzie', sets: 3, reps: '12', restSec: 75, targetWeightKg: 20 },
      { id: 'g_ex_4', name: 'Deska dynamiczna (Plank)', sets: 3, reps: '45s', restSec: 45 },
    ],
  },
  {
    id: 'guest_wrk_2',
    userId: 'guest_preview',
    title: 'Bieg tempowy i interwały na stadionie',
    dayOfWeek: 2,
    type: 'interwały',
    durationMin: 45,
    intensity: 'wysoka',
    status: 'zaplanowany',
    reminderTime: '07:00',
    notes: 'Rozgrzewka 10 min + 6x3 min w tempie progowym.',
    exercises: [
      { id: 'g_ex_5', name: 'Rozgrzewka dynamiczna i skipy', sets: 1, reps: '10 min', restSec: 60 },
      { id: 'g_ex_6', name: 'Odcinki progowe 85% HRmax', sets: 6, reps: '3 min', restSec: 90 },
      { id: 'g_ex_7', name: 'Schłodzenie i stretching', sets: 1, reps: '8 min', restSec: 0 },
    ],
  },
  {
    id: 'guest_wrk_3',
    userId: 'guest_preview',
    title: 'Mobilność stawowa i regeneracja aktywna',
    dayOfWeek: 4,
    type: 'mobilność',
    durationMin: 35,
    intensity: 'niska',
    status: 'ukończony',
    reminderTime: '18:00',
    notes: 'Uzupełnij elektrolity po sesji.',
    exercises: [
      { id: 'g_ex_8', name: 'Rolowanie powięziowe nóg', sets: 2, reps: '5 min', restSec: 30, completed: true },
      { id: 'g_ex_9', name: 'Otwarcie bioder 90/90', sets: 3, reps: '10/strona', restSec: 30, completed: true },
    ],
  },
];

const GUEST_ACTIVITY_LOGS: ActivityLog[] = [
  {
    id: 'guest_act_1',
    userId: 'guest_preview',
    workoutId: 'guest_wrk_3',
    workoutTitle: 'Mobilność stawowa i regeneracja aktywna',
    type: 'mobilność',
    durationMin: 35,
    caloriesBurned: 210,
    rpe: 5,
    notes: 'Dobra lekkość kroku i zakres ruchu w biodrach.',
    completedAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'guest_act_2',
    userId: 'guest_preview',
    workoutTitle: 'Poranny bieg bazowy 8 km',
    type: 'biegowy',
    durationMin: 44,
    caloriesBurned: 520,
    rpe: 7,
    notes: 'Stabilne tętno w 2. strefie tlenowej.',
    completedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
  },
];

const GUEST_MEAL_PLANS: MealPlanDay[] = [
  {
    id: 'guest_day_0',
    userId: 'guest_preview',
    dayIndex: 0,
    dayName: 'Poniedziałek',
    targetCalories: 2600,
    meals: [
      {
        id: 'g_meal_1',
        slot: 'Śniadanie',
        title: 'Owsianka białkowa z borówkami i masłem orzechowym',
        calories: 640,
        proteinG: 38,
        carbsG: 78,
        fatG: 18,
        prepTimeMin: 10,
        ingredients: [
          { name: 'Płatki owsiane górskie', quantity: 90, unit: 'g', category: 'Zboża' },
          { name: 'Odżywka białkowa WPC', quantity: 30, unit: 'g', category: 'Suplementy' },
          { name: 'Borówki amerykańskie', quantity: 100, unit: 'g', category: 'Warzywa i owoce' },
        ],
        instructions: 'Ugotuj płatki na wodzie lub mleku, wymieszaj z odżywką i podaj z owocami.',
      },
      {
        id: 'g_meal_2',
        slot: 'Obiad',
        title: 'Pierś z kurczaka z ryżem jaśminowym i brokułami',
        calories: 820,
        proteinG: 56,
        carbsG: 94,
        fatG: 20,
        prepTimeMin: 25,
        ingredients: [
          { name: 'Pierś z kurczaka', quantity: 200, unit: 'g', category: 'Mięso i ryby' },
          { name: 'Ryż jaśminowy', quantity: 100, unit: 'g', category: 'Zboża' },
          { name: 'Brokuł', quantity: 180, unit: 'g', category: 'Warzywa i owoce' },
        ],
        instructions: 'Grilluj kurczaka w przyprawach, podaj z ugotowanym ryżem i brokułem na parze.',
      },
    ],
  },
];

const GUEST_PANTRY_ITEMS: PantryItem[] = [
  { id: 'guest_pan_1', userId: 'guest_preview', name: 'Płatki owsiane górskie', quantity: 500, unit: 'g', category: 'Zboża', status: 'confirmed', confidence: 1, source: 'manual' },
  { id: 'guest_pan_2', userId: 'guest_preview', name: 'Jaja kurze', quantity: 10, unit: 'szt', category: 'Nabiał i jaja', status: 'confirmed', confidence: 1, source: 'manual' },
  { id: 'guest_pan_3', userId: 'guest_preview', name: 'Woda mineralna MICROKROPELKA', quantity: 3, unit: 'l', category: 'Napoje', status: 'confirmed', confidence: 1, source: 'manual' },
  { id: 'guest_pan_4', userId: 'guest_preview', name: 'Banan', quantity: 4, unit: 'szt', category: 'Warzywa i owoce', status: 'confirmed', confidence: 1, source: 'manual' },
];

const GUEST_WEARABLE_DEVICES: WearableDevice[] = [
  {
    id: 'guest_dev_1',
    userId: 'guest_preview',
    name: 'MK Pulse Watch Pro',
    vendor: 'BLE Standard',
    category: 'Smartwatch',
    protocol: 'Web Bluetooth BLE',
    status: 'connected',
    batteryLevel: 88,
    lastSyncAt: new Date(Date.now() - 1800000).toISOString(),
    permissions: ['heart_rate', 'steps', 'recovery'],
    supportsWatchSos: true,
    capabilities: {
      supportsHeartRate: true,
      supportsRestingHr: true,
      supportsSteps: true,
      supportsDistance: true,
      supportsCalories: true,
      supportsSleep: true,
      supportsHrv: true,
      supportsRecovery: true,
      supportsWatchSos: true,
    },
  },
];

const GUEST_WEARABLE_SAMPLES: WearableSample[] = [
  {
    id: 'guest_smp_1',
    userId: 'guest_preview',
    deviceId: 'guest_dev_1',
    deviceName: 'MK Pulse Watch Pro',
    sourceType: 'ble_live',
    heartRateBpm: 62,
    restingHrBpm: 51,
    steps: 8420,
    distanceKm: 6.4,
    caloriesBurned: 490,
    activeMinutes: 46,
    sleepMinutes: 452,
    sleepQuality: 'Wysoka',
    hrvMs: 74,
    recoveryScore: 86,
    recordedAt: new Date(Date.now() - 1800000).toISOString(),
  },
];

function getOrCreateBrowserSessionId(): string {
  try {
    const existing = localStorage.getItem('mk_ai_session_id');
    if (existing && /^[a-zA-Z0-9_-]{8,120}$/.test(existing)) {
      return existing;
    }
    const created = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('mk_ai_session_id', created);
    return created;
  } catch {
    return `sess_${Date.now().toString(36)}`;
  }
}

function getRememberDeviceFlag(): boolean {
  try {
    return localStorage.getItem('mk_ai_remember_device') !== 'false';
  } catch {
    return true;
  }
}

function setRememberDeviceFlag(val: boolean): void {
  try {
    localStorage.setItem('mk_ai_remember_device', val ? 'true' : 'false');
  } catch {
    // ignore storage restriction
  }
}

function getClientDeviceMetadata(): { deviceLabel: string; platform: string } {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform = typeof navigator !== 'undefined' ? navigator.platform || 'Web' : 'Web';
  let browser = 'Przeglądarka';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Safari';

  let os = 'Desktop';
  if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac/i.test(platform)) os = 'macOS';
  else if (/Win/i.test(platform)) os = 'Windows';
  else if (/Linux/i.test(platform)) os = 'Linux';

  return {
    deviceLabel: `${browser} · ${os}`,
    platform: os,
  };
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Nieprawidłowy adres e-mail lub hasło.';
    case 'auth/invalid-email':
      return 'Podaj poprawny adres e-mail.';
    case 'auth/email-already-in-use':
      return 'Konto z tym adresem e-mail już istnieje. Zaloguj się lub zresetuj hasło.';
    case 'auth/weak-password':
      return 'Hasło musi mieć minimum 6 znaków.';
    case 'auth/too-many-requests':
      return 'Zbyt wiele prób logowania. Odczekaj chwilę i spróbuj ponownie.';
    case 'auth/popup-closed-by-user':
      return 'Okno logowania zostało zamknięte przed zakończeniem autoryzacji.';
    case 'auth/operation-not-allowed':
      return 'Ta metoda logowania wymaga włączenia w Firebase Console (Authentication → Sign-in method).';
    case 'auth/unauthorized-domain':
      return 'Ta domena wymaga autoryzacji w Firebase Console (Authentication → Settings → Authorized domains).';
    default:
      return err instanceof Error ? err.message : 'Operacja logowania nie powiodła się.';
  }
}

export default function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [openLoginModalOnReturn, setOpenLoginModalOnReturn] = useState(false);
  const [authLanguage, setAuthLanguage] = useState<AuthLanguage>('pl');
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [emailVerifiedRefreshKey, setEmailVerifiedRefreshKey] = useState(0);

  const [profile, setProfile] = useState<UserProfile | null | undefined>(undefined);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  // Responsive Device Interface state
  const [windowWidth, setWindowWidth] = useState<number>(
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [devicePreviewMode, setDevicePreviewMode] = useState<DevicePreviewMode>('auto');

  const resolvedViewport: ResolvedViewportMode = useMemo(() => {
    if (devicePreviewMode !== 'auto') return devicePreviewMode;
    if (windowWidth < 640) return 'smartphone';
    if (windowWidth < 1024) return 'tablet';
    return 'desktop';
  }, [devicePreviewMode, windowWidth]);

  // Session & 2FA state
  const [currentSessionId] = useState<string>(() => getOrCreateBrowserSessionId());
  const [twoFactorVerified, setTwoFactorVerified] = useState<boolean>(false);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [twoFactorVerifying, setTwoFactorVerifying] = useState<boolean>(false);
  const sessionRegisteredRef = useRef<string | null>(null);

  // User-scoped real-time collections
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [mealPlans, setMealPlans] = useState<MealPlanDay[]>([]);
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [playlists, setPlaylists] = useState<YouTubePlaylist[]>([]);
  const [coachMessages, setCoachMessages] = useState<CoachMessage[]>([]);
  const [orders, setOrders] = useState<EcosystemOrder[]>([]);
  const [wearableDevices, setWearableDevices] = useState<WearableDevice[]>([]);
  const [wearableSamples, setWearableSamples] = useState<WearableSample[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>([]);
  const [authSessions, setAuthSessions] = useState<AuthSession[]>([]);

  // Shared / Opt-in collections
  const [optInResponders, setOptInResponders] = useState<SosResponder[]>([]);
  const [activeSosAlerts, setActiveSosAlerts] = useState<SosAlert[]>([]);
  const [demandMetrics, setDemandMetrics] = useState<DemandMetric[]>([]);
  const [systemConfig, setSystemConfig] = useState<SystemConfig | null>(null);

  // Live Workout & Ecosystem Prefill state
  const [activeWorkoutId, setActiveWorkoutId] = useState<string | null>(null);
  const [activeExerciseIndex, setActiveExerciseIndex] = useState<number>(0);
  const [ecosystemPrefill, setEcosystemPrefill] = useState<OrderItem[] | undefined>(undefined);

  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (u) => {
      setAuthUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(undefined);
        setTwoFactorVerified(false);
        sessionRegisteredRef.current = null;
        setAuthSessions([]);
        setWearableDevices([]);
        setWearableSamples([]);
        setSyncLogs([]);
      } else {
        setGuestMode(false);
        setOpenLoginModalOnReturn(false);
        try {
          const cached2fa = sessionStorage.getItem(`mk_2fa_${u.uid}_${currentSessionId}`) === '1';
          setTwoFactorVerified(cached2fa);
        } catch {
          setTwoFactorVerified(false);
        }
      }
    });
    return () => unsub();
  }, [currentSessionId]);

  // Subscribe to user profile and subcollections once authenticated AND email verified
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified) return;
    const uid = authUser.uid;

    const unsubs = [
      subscribeUserProfile(uid, (p) => setProfile(p)),
      subscribeUserCollection<Workout>(uid, 'workouts', setWorkouts, 'dayOfWeek', false),
      subscribeUserCollection<ActivityLog>(uid, 'activityLogs', setActivityLogs, 'completedAt', true),
      subscribeUserCollection<MealPlanDay>(uid, 'mealPlans', setMealPlans, 'dayIndex', false),
      subscribeUserCollection<PantryItem>(uid, 'pantryItems', setPantryItems),
      subscribeUserCollection<ShoppingItem>(uid, 'shoppingList', setShoppingItems),
      subscribeUserCollection<YouTubePlaylist>(uid, 'playlists', setPlaylists),
      subscribeUserCollection<CoachMessage>(uid, 'coachMessages', setCoachMessages, 'createdAt', false),
      subscribeUserCollection<EcosystemOrder>(uid, 'orders', setOrders, 'createdAt', true),
      subscribeUserCollection<WearableDevice>(uid, 'devices', setWearableDevices),
      subscribeUserCollection<WearableSample>(uid, 'wearableSamples', setWearableSamples, 'recordedAt', true),
      subscribeUserCollection<SyncLog>(uid, 'syncLogs', setSyncLogs, 'syncedAt', true),
      subscribeUserCollection<AuthSession>(uid, 'authSessions', setAuthSessions, 'lastActiveAt', true),
      subscribeOptInSosResponders(setOptInResponders),
      subscribeActiveSosAlerts(uid, setActiveSosAlerts),
      subscribeDemandMetrics(setDemandMetrics),
      subscribeSystemConfig(setSystemConfig),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, authUser?.uid, authUser?.emailVerified, emailVerifiedRefreshKey]);

  // Register active browser session once verified profile loads
  useEffect(() => {
    if (!authUser || !authUser.emailVerified || !profile) return;
    const key = `${authUser.uid}_${currentSessionId}`;
    if (sessionRegisteredRef.current === key) return;
    sessionRegisteredRef.current = key;

    const { deviceLabel, platform } = getClientDeviceMetadata();
    registerAuthSession(authUser.uid, currentSessionId, {
      deviceLabel,
      platform,
      rememberDevice: getRememberDeviceFlag(),
      twoFactorVerified: !profile.twoFactorEnabled || twoFactorVerified,
      revoked: false,
      lastActiveAt: new Date().toISOString(),
    }).catch(() => {
      // non-blocking
    });
  }, [authUser, profile, currentSessionId, twoFactorVerified]);

  // Enforce remote sign-out if current session was revoked from another device
  useEffect(() => {
    if (!authUser || authSessions.length === 0) return;
    const current = authSessions.find((s) => s.id === currentSessionId);
    if (current?.revoked) {
      signOut(auth).then(() => {
        setAuthError('Ta sesja została zdalnie wylogowana z poziomu panelu bezpieczeństwa konta.');
      });
    }
  }, [authSessions, authUser, currentSessionId]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 4500);
  };

  const applyPersistence = async (rememberDevice: boolean) => {
    setRememberDeviceFlag(rememberDevice);
    await setPersistence(auth, rememberDevice ? browserLocalPersistence : browserSessionPersistence);
  };

  const handleGoogleLogin = async (rememberDevice: boolean) => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccess(null);
    try {
      await applyPersistence(rememberDevice);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAppleLogin = async (rememberDevice: boolean) => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccess(null);
    try {
      await applyPersistence(rememberDevice);
      await signInWithPopup(auth, appleProvider);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailLogin = async (email: string, password: string, rememberDevice: boolean) => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccess(null);
    try {
      await applyPersistence(rememberDevice);
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailRegister = async (
    email: string,
    password: string,
    displayName: string,
    rememberDevice: boolean
  ) => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccess(null);
    try {
      await applyPersistence(rememberDevice);
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (displayName) {
        await updateProfile(cred.user, { displayName });
      }
      await sendEmailVerification(cred.user);
      setVerificationMessage('Link weryfikacyjny został wysłany na Twój adres e-mail.');
      setVerificationError(null);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePasswordReset = async (email: string) => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccess(null);
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthSuccess(`Wysłaliśmy link do zresetowania hasła na adres ${email}. Sprawdź skrzynkę i folder spam.`);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setVerificationError(null);
    setVerificationMessage(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationMessage('Nowy link aktywacyjny został wysłany. Sprawdź swoją skrzynkę pocztową.');
    } catch (err) {
      setVerificationError(mapFirebaseAuthError(err));
    }
  };

  const handleRefreshVerificationStatus = async () => {
    if (!auth.currentUser) return;
    setVerificationError(null);
    setVerificationMessage(null);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const refreshedUser = auth.currentUser;
      setAuthUser(refreshedUser);
      setEmailVerifiedRefreshKey((k) => k + 1);
      if (!refreshedUser.emailVerified) {
        setVerificationError('Adres e-mail nadal nie jest potwierdzony. Kliknij link z wiadomości i spróbuj ponownie.');
      }
    } catch (err) {
      setVerificationError(mapFirebaseAuthError(err));
    }
  };

  const handleMarkSession2FAVerified = async () => {
    if (!authUser) return;
    try {
      sessionStorage.setItem(`mk_2fa_${authUser.uid}_${currentSessionId}`, '1');
    } catch {
      // ignore
    }
    setTwoFactorVerified(true);
    try {
      await updateAuthSession(authUser.uid, currentSessionId, {
        twoFactorVerified: true,
        lastActiveAt: new Date().toISOString(),
      });
    } catch {
      // session might not exist yet if enabled immediately after onboarding
    }
  };

  const handleVerify2FAChallenge = async (code: string) => {
    if (!profile?.twoFactorSecretEnc || !authUser) return;
    setTwoFactorVerifying(true);
    setTwoFactorError(null);
    try {
      const res = await api.verifyTwoFactor(code, profile.twoFactorSecretEnc);
      if (!res.valid) {
        setTwoFactorError('Nieprawidłowy kod TOTP. Sprawdź czas urządzenia i spróbuj ponownie.');
        return;
      }
      await handleMarkSession2FAVerified();
    } catch (err) {
      setTwoFactorError(err instanceof Error ? err.message : 'Błąd weryfikacji 2FA.');
    } finally {
      setTwoFactorVerifying(false);
    }
  };

  const handleSignOut = async () => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    setMoreMenuOpen(false);
    const uid = authUser?.uid;
    if (uid) {
      try {
        sessionStorage.removeItem(`mk_2fa_${uid}_${currentSessionId}`);
      } catch {
        // ignore
      }
    }
    try {
      if (authUser) {
        await signOut(auth);
      }
    } catch {
      // Even if Firebase signOut fails offline, reset local session to show the login panel.
    } finally {
      setAuthUser(null);
      setProfile(undefined);
      setGuestMode(false);
      setOpenLoginModalOnReturn(false);
      setTwoFactorVerified(false);
      setAuthError(null);
      setAuthSuccess(null);
      setActiveSection('dashboard');
      setDevicePreviewMode('auto');
      sessionRegisteredRef.current = null;
      setAuthSessions([]);
      setWearableDevices([]);
      setWearableSamples([]);
      setSyncLogs([]);
    }
  };

  const handleOpenLoginPanel = async () => {
    await handleSignOut();
  };

  const handleCompleteOnboarding = async (data: {
    displayName: string;
    sportLevel: UserProfile['sportLevel'];
    primaryGoal: string;
    weightKg: number;
    heightCm: number;
    dailyCaloriesTarget: number;
    mealsPerDay: number;
    dietPreferences: string;
    allergies: string[];
    exclusions: string[];
    sosRegionLabel: string;
  }) => {
    if (!authUser || !authUser.email) return;
    const newProfile: UserProfile = {
      uid: authUser.uid,
      displayName: data.displayName,
      email: authUser.email,
      ...(authUser.photoURL ? { photoURL: authUser.photoURL } : {}),
      role: authUser.email === SUPER_ADMIN_EMAIL ? 'admin' : 'user',
      sportLevel: data.sportLevel,
      primaryGoal: data.primaryGoal,
      weightKg: data.weightKg,
      heightCm: data.heightCm,
      dailyCaloriesTarget: data.dailyCaloriesTarget,
      mealsPerDay: data.mealsPerDay,
      dietPreferences: data.dietPreferences,
      allergies: data.allergies,
      exclusions: data.exclusions,
      privacySettings: {
        shareSosLocation: false,
        receiveNearbySos: false,
        sosRegionLabel: data.sosRegionLabel,
        shareAggregateDemand: true,
      },
      notificationSettings: {
        workoutReminders: true,
        mealReminders: true,
        hydrationReminders: true,
        sosAlerts: true,
      },
      watchNotifications: {
        workoutReminders: true,
        hydrationReminders: true,
        workoutCompletion: true,
        activityAlerts: true,
        sosAlerts: true,
      },
      wearableSyncIntervalMin: 15,
    };
    await upsertUserProfile(authUser.uid, authUser.email, newProfile, true);
    await seedInitialUserWorkspace(newProfile);
  };

  const handleVoiceAction = (action: VoiceActionType, spokenReply: string) => {
    const workoutPool = !authUser && guestMode ? GUEST_WORKOUTS : workouts;
    showToast(spokenReply);
    if (action === 'START_WORKOUT') {
      const target = workoutPool[0];
      if (target) {
        setActiveWorkoutId(target.id);
        setActiveExerciseIndex(0);
      }
      setActiveSection('training');
    } else if (action === 'FINISH_WORKOUT') {
      setActiveSection('training');
    } else if (action === 'NEXT_EXERCISE') {
      const target = workoutPool.find((w) => w.id === activeWorkoutId) || workoutPool[0];
      if (target) {
        setActiveWorkoutId(target.id);
        setActiveExerciseIndex((prev) => Math.min(prev + 1, Math.max(0, target.exercises.length - 1)));
      }
      setActiveSection('training');
    } else if (action === 'ORDER_WATER') {
      setEcosystemPrefill([
        {
          productId: 'mk-water-outdoor-2pack',
          name: 'MICROKROPELKA Woda Plenerowa Schłodzona 2x750 ml',
          quantity: 1,
          unitPricePln: 14.9,
          category: 'woda',
        },
      ]);
      setActiveSection('mk_express');
    } else if (action === 'ORDER_PROTEIN') {
      setEcosystemPrefill([
        {
          productId: 'mkexp-rtd-shake',
          name: 'Shake Proteinowy RTD Whey 35g Białka (330 ml)',
          quantity: 1,
          unitPricePln: 13.9,
          category: 'odzywianie',
        },
      ]);
      setActiveSection('mk_express');
    } else if (action === 'ORDER_SNACKS') {
      setEcosystemPrefill([
        {
          productId: 'mkexp-sandwich-chicken',
          name: 'Kanapka Sportowa z Kurczakiem Grillowanym i Awokado',
          quantity: 1,
          unitPricePln: 18.9,
          category: 'odzywianie',
        },
      ]);
      setActiveSection('mk_express');
    } else if (action === 'FIND_MK_EXPRESS') {
      setActiveSection('mk_express');
    } else if (action === 'OPEN_SOS') {
      setActiveSection('sos');
    } else if (action === 'OPEN_DEVICES') {
      setActiveSection('devices');
    }
  };

  const handleOrderShoppingViaMkExpress = (items: ShoppingItem[]) => {
    setEcosystemPrefill(
      items.slice(0, 10).map((it) => ({
        productId: `shop_${it.id}`,
        name: `${it.name} (${it.quantityNeeded} ${it.unit})`,
        quantity: 1,
        unitPricePln: 12.0,
        category: 'odzywianie',
      }))
    );
    setActiveSection('mk_express');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#E6EAF0] text-[#435166] flex items-center justify-center text-sm font-medium">
        Ładowanie platformy MK AI SPORT...
      </div>
    );
  }

  const isGuestSession = !authUser && guestMode;

  if (!authUser && !guestMode) {
    return (
      <>
        <AuthGate
          onGuestEnter={() => {
            setAuthError(null);
            setAuthSuccess(null);
            setGuestMode(true);
            setOpenLoginModalOnReturn(false);
            setActiveSection('dashboard');
          }}
          onGoogleLogin={handleGoogleLogin}
          onAppleLogin={handleAppleLogin}
          onEmailLogin={handleEmailLogin}
          onEmailRegister={handleEmailRegister}
          onPasswordReset={handlePasswordReset}
          authError={authError}
          authSuccess={authSuccess}
          loading={authLoading}
          defaultOpenModal={openLoginModalOnReturn}
          language={authLanguage}
          onLanguageChange={setAuthLanguage}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!isGuestSession) {
    if (!authUser?.emailVerified) {
      return (
        <>
          <EmailVerificationGate
            user={authUser!}
            onResendVerification={handleResendVerification}
            onRefreshStatus={handleRefreshVerificationStatus}
            onSignOut={handleSignOut}
            message={verificationMessage}
            error={verificationError}
          />
          <OfflineIndicator />
        </>
      );
    }

    if (profile === undefined) {
      return (
        <div className="min-h-screen bg-[#E6EAF0] text-[#435166] flex items-center justify-center text-sm font-medium">
          Wczytywanie profilu użytkownika...
        </div>
      );
    }

    if (profile === null) {
      return (
        <>
          <OnboardingForm user={authUser} onComplete={handleCompleteOnboarding} />
          <OfflineIndicator />
        </>
      );
    }

    if (profile.twoFactorEnabled && profile.twoFactorSecretEnc && !twoFactorVerified) {
      return (
        <>
          <TwoFactorChallengeModal
            email={profile.email}
            onVerify={handleVerify2FAChallenge}
            onSignOut={handleSignOut}
            error={twoFactorError}
            verifying={twoFactorVerifying}
          />
          <OfflineIndicator />
        </>
      );
    }
  }

  const activeProfile: UserProfile = isGuestSession ? GUEST_PROFILE : (profile as UserProfile);
  const effectiveWorkouts = isGuestSession ? GUEST_WORKOUTS : workouts;
  const effectiveActivityLogs = isGuestSession ? GUEST_ACTIVITY_LOGS : activityLogs;
  const effectiveMealPlans = isGuestSession ? GUEST_MEAL_PLANS : mealPlans;
  const effectivePantryItems = isGuestSession ? GUEST_PANTRY_ITEMS : pantryItems;
  const effectiveShoppingItems = isGuestSession ? [] : shoppingItems;
  const effectivePlaylists = isGuestSession ? [] : playlists;
  const effectiveCoachMessages = isGuestSession ? [] : coachMessages;
  const effectiveOrders = isGuestSession ? [] : orders;
  const effectiveWearableDevices = isGuestSession ? GUEST_WEARABLE_DEVICES : wearableDevices;
  const effectiveWearableSamples = isGuestSession ? GUEST_WEARABLE_SAMPLES : wearableSamples;
  const effectiveSyncLogs = isGuestSession ? [] : syncLogs;
  const effectiveAuthSessions = isGuestSession ? [] : authSessions;

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (!systemConfig?.modulesEnabled) return true;
    if (item.id === 'dashboard' || item.id === 'profile' || item.id === 'history') return true;
    return systemConfig.modulesEnabled[item.id] !== false;
  });

  const PRIMARY_TAB_IDS: NavSection[] = [
    'dashboard',
    'training',
    'coach',
    'nutrition',
    'marketplace',
    'devices',
  ];
  const primaryNavTabs = visibleNavItems.filter((item) => PRIMARY_TAB_IDS.includes(item.id));
  const secondaryNavItems = visibleNavItems.filter((item) => !PRIMARY_TAB_IDS.includes(item.id));
  const isSecondaryActive =
    activeSection === 'admin' || secondaryNavItems.some((item) => item.id === activeSection);

  const currentNavLabel =
    activeSection === 'admin'
      ? 'Panel administratora'
      : NAV_ITEMS.find((n) => n.id === activeSection)?.label || 'Dashboard';

  const isDesktopLayout = resolvedViewport === 'desktop';
  const connectedWearablesCount = effectiveWearableDevices.filter((d) => d.status === 'connected').length;

  const shellFrameClass =
    resolvedViewport === 'smartphone'
      ? 'max-w-[430px] mx-auto border-x border-[#B9C3D1] shadow-[0_12px_40px_rgba(11,22,44,0.10)]'
      : resolvedViewport === 'tablet'
        ? 'max-w-[920px] mx-auto border-x border-[#B9C3D1] shadow-[0_12px_40px_rgba(11,22,44,0.08)]'
        : 'w-full';

  return (
    <div className="min-h-screen bg-[#D5DCE6] text-[#0B162C]">
      <div className={`min-h-screen bg-[#E6EAF0] flex flex-col relative ${shellFrameClass}`}>
        {/* Deep Navy · White · Silver Top Navigation Bar */}
        <header className="sticky top-0 z-40 h-16 bg-gradient-to-r from-[#08172E] via-[#0B1F3A] to-[#0F2E5C] border-b border-[#C9D1DC]/30 shadow-[0_4px_16px_rgba(8,23,46,0.22)] px-4 lg:px-6 flex items-center justify-between gap-4">
          {/* Left: MTC Brand Mark (Brushed Silver Pulse Icon + White Wordmark) */}
          <button
            type="button"
            onClick={() => setActiveSection('dashboard')}
            className="flex items-center gap-3 shrink-0 text-left cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-white via-[#E9EEF5] to-[#C2CCD9] text-[#0B1F3A] border border-white/80 flex items-center justify-center shadow-sm group-hover:from-white group-hover:to-[#D5DCE6] transition-colors shrink-0">
              <Activity className="w-5 h-5 stroke-[2.4]" />
            </div>
            <div className="leading-tight">
              <div className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-white whitespace-nowrap">
                MK AI SPORT
              </div>
              <div className="text-[11px] font-medium text-[#C9D1DC] whitespace-nowrap">
                MICROTECHCORPO
              </div>
            </div>
          </button>

          {/* Center: Horizontal Full-Height Tabs (Desktop) */}
          {isDesktopLayout && (
            <nav
              aria-label="Nawigacja główna"
              className="flex items-stretch h-full min-w-0 overflow-visible"
            >
              {primaryNavTabs.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMoreMenuOpen(false);
                    }}
                    className={`relative h-full px-3.5 xl:px-4 inline-flex items-center gap-2 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-[3px] ${
                      isActive
                        ? 'bg-white/12 text-white border-[#E2E8F0] font-semibold'
                        : 'bg-transparent text-[#CBD5E1] border-transparent hover:text-white hover:bg-white/8'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-white' : 'text-[#A8B6C8]'
                      }`}
                    />
                    <span>{item.label}</span>
                    {item.id === 'devices' && connectedWearablesCount > 0 && (
                      <span className="ml-0.5 min-w-[20px] h-5 px-1.5 rounded-full bg-gradient-to-b from-white to-[#D5DCE6] text-[#0B1F3A] text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
                        {connectedWearablesCount}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Dropdown for remaining modules so 100% of modules remain 1 click away */}
              <div ref={moreMenuRef} className="relative h-full flex items-stretch shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen((prev) => !prev);
                    setProfileMenuOpen(false);
                  }}
                  aria-expanded={moreMenuOpen}
                  className={`h-full px-3.5 xl:px-4 inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-[3px] ${
                    isSecondaryActive || moreMenuOpen
                      ? 'bg-white/12 text-white border-[#E2E8F0] font-semibold'
                      : 'bg-transparent text-[#CBD5E1] border-transparent hover:text-white hover:bg-white/8'
                  }`}
                >
                  <LayoutGrid
                    className={`w-4 h-4 shrink-0 ${
                      isSecondaryActive || moreMenuOpen ? 'text-white' : 'text-[#A8B6C8]'
                    }`}
                  />
                  <span className="max-w-[140px] truncate">
                    {isSecondaryActive ? currentNavLabel : 'Moduły'}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${moreMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {moreMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-72 rounded-2xl bg-white border border-[#C9D1DC] shadow-[0_12px_32px_rgba(11,22,44,0.12)] p-2 z-50">
                    <div className="px-3 py-1.5 text-[11px] font-semibold text-[#5E6C82]">
                      Pozostałe moduły MK AI SPORT
                    </div>
                    <div className="space-y-0.5">
                      {secondaryNavItems.map((item) => {
                        const Icon = item.icon;
                        const active = activeSection === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setActiveSection(item.id);
                              setMoreMenuOpen(false);
                            }}
                            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#E9EEF5] text-[#091D3A] font-semibold'
                                : item.id === 'sos'
                                  ? 'text-[#B91C1C] hover:bg-[#FEF2F2]'
                                  : 'text-[#26344B] hover:bg-[#F2F4F8] hover:text-[#0B162C]'
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                active
                                  ? 'text-[#0F2E5C]'
                                  : item.id === 'sos'
                                    ? 'text-[#DC2626]'
                                    : 'text-[#5E6C82]'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                      {activeProfile.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSection('admin');
                            setMoreMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-left transition-colors cursor-pointer border-t border-[#D8DFE8] mt-1 pt-2.5 ${
                            activeSection === 'admin'
                              ? 'bg-[#E9EEF5] text-[#091D3A] font-semibold'
                              : 'text-[#0F2E5C] hover:bg-[#E9EEF5]/60'
                          }`}
                        >
                          <Shield className="w-4 h-4 shrink-0" />
                          <span className="truncate">Panel administratora</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </nav>
          )}

          {/* Right: Guest Login CTA + SOS Action + User Avatar Menu (plus Mobile Menu trigger) */}
          <div className="flex items-center gap-2.5 shrink-0">
            {!isDesktopLayout && (
              <div className="hidden sm:block">
                <PWAInstallButton compact onDark />
              </div>
            )}

            {isGuestSession && (
              <button
                type="button"
                onClick={handleOpenLoginPanel}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D8922F] hover:bg-[#E39E3B] text-[#140E05] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Panel logowania</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveSection('sos')}
              className="px-3.5 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs border border-white/15"
            >
              SOS
            </button>

            {isDesktopLayout && (
              <div ref={profileMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen((prev) => !prev);
                    setMoreMenuOpen(false);
                  }}
                  aria-label="Menu konta użytkownika"
                  className="inline-flex items-center gap-1.5 p-1 pr-2 rounded-full border border-[#C9D1DC]/35 bg-white/10 hover:bg-white/18 transition-colors cursor-pointer"
                >
                  {activeProfile.photoURL ? (
                    <img
                      src={activeProfile.photoURL}
                      alt={activeProfile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover ring-1 ring-white/40"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-white to-[#CBD5E1] text-[#0B1F3A] flex items-center justify-center text-xs font-bold shrink-0">
                      {activeProfile.displayName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <ChevronDown className="w-3.5 h-3.5 text-[#CBD5E1]" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-white border border-[#C9D1DC] shadow-[0_12px_32px_rgba(11,22,44,0.12)] p-2 z-50 space-y-1">
                    <div className="px-3 py-2 border-b border-[#D8DFE8]">
                      <p className="text-sm font-semibold text-[#0B162C] truncate">
                        {activeProfile.displayName}
                      </p>
                      <p className="text-[11px] text-[#5E6C82] truncate">
                        {activeProfile.email} · {activeProfile.sportLevel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection('profile');
                        setProfileMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-[#26344B] hover:bg-[#F2F4F8] hover:text-[#0B162C] cursor-pointer"
                    >
                      <UserIcon className="w-4 h-4 text-[#0F2E5C]" />
                      <span>Profil i ustawienia</span>
                    </button>
                    {activeProfile.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection('admin');
                          setProfileMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-[#0F2E5C] hover:bg-[#E9EEF5]/70 cursor-pointer"
                      >
                        <Shield className="w-4 h-4" />
                        <span>Panel administratora</span>
                      </button>
                    )}
                    <div className="px-2 py-1">
                      <PWAInstallButton compact />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        handleOpenLoginPanel();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-[#0F2E5C] hover:bg-[#F2F4F8] cursor-pointer border-t border-[#D8DFE8] pt-2.5"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>Panel logowania / Zmień konto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        handleSignOut();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{isGuestSession ? 'Wyjdź z trybu gościa' : 'Wyloguj'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {!isDesktopLayout && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Otwórz pełne menu"
                className="p-2 rounded-lg border border-[#C9D1DC]/35 bg-white/10 text-white hover:bg-white/18 min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer transition-colors"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
          </div>
        </header>

        {isGuestSession && (
          <div className="bg-[#0F2E5C] text-white border-b border-[#C9D1DC]/25 px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#E2E8F0]">
              Tryb gościa (podgląd lokalny) — zmiany nie zapisują się w chmurze.
            </span>
            <button
              type="button"
              onClick={handleOpenLoginPanel}
              className="px-3 py-1 rounded-lg bg-[#D8922F] hover:bg-[#E39E3B] text-[#140E05] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Panel logowania
            </button>
          </div>
        )}

        {/* Responsive Device Preview Switcher Strip (Admin only, kept below top bar for MTC header clarity) */}
        {activeProfile.role === 'admin' && windowWidth >= 768 && (
          <div className="bg-[#F2F4F8] border-b border-[#C9D1DC] px-4 lg:px-6 py-1.5 flex items-center justify-between gap-3 text-xs">
            <span className="text-[#5E6C82] truncate">
              MK AI SPORT / <strong className="font-semibold text-[#0B162C]">{currentNavLabel}</strong>
            </span>
            <div
              role="group"
              aria-label="Tryb interfejsu urządzenia"
              className="inline-flex items-center rounded-lg border border-[#C9D1DC] bg-white p-0.5 text-[11px] font-semibold"
            >
              {(
                [
                  { id: 'auto' as DevicePreviewMode, label: 'AUTO', icon: null },
                  { id: 'smartphone' as DevicePreviewMode, label: 'SMARTFON', icon: Smartphone },
                  { id: 'tablet' as DevicePreviewMode, label: 'TABLET', icon: Tablet },
                  { id: 'desktop' as DevicePreviewMode, label: 'KOMPUTER', icon: Monitor },
                ]
              ).map((item) => {
                const Icon = item.icon;
                const active = devicePreviewMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDevicePreviewMode(item.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0F2E5C] text-white'
                        : 'text-[#5E6C82] hover:text-[#0B162C]'
                    }`}
                  >
                    {Icon && <Icon className="w-3 h-3" />}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* System Announcement Banner */}
        {systemConfig?.announcement && (
          <div className="bg-[#E9EEF5] border-b border-[#B8C4D4] px-6 py-2 text-xs font-medium text-[#091D3A]">
            {systemConfig.announcement}
          </div>
        )}

        {/* Voice / Action Toast */}
        {toastMessage && (
          <div className="mx-4 sm:mx-6 mt-4 rounded-xl bg-[#E9EEF5] border border-[#0F2E5C]/40 px-4 py-2.5 text-xs font-medium text-[#091D3A] shadow-xs">
            {toastMessage}
          </div>
        )}

        {/* Main Content Viewport */}
        <main
          className={`flex-1 w-full mx-auto px-4 sm:px-6 py-6 ${
            isDesktopLayout ? 'max-w-[1440px] pb-10' : 'pb-24'
          }`}
        >
          {activeSection === 'dashboard' && (
            <DashboardView
              profile={activeProfile}
              workouts={effectiveWorkouts}
              activityLogs={effectiveActivityLogs}
              mealPlans={effectiveMealPlans}
              pantryItems={effectivePantryItems}
              wearableDevices={effectiveWearableDevices}
              wearableSamples={effectiveWearableSamples}
              resolvedViewport={resolvedViewport}
              onNavigate={setActiveSection}
              onStartWorkout={(w) => {
                setActiveWorkoutId(w.id);
                setActiveExerciseIndex(0);
                setActiveSection('training');
              }}
            />
          )}

          {activeSection === 'training' && (
            <TrainingView
              profile={activeProfile}
              workouts={effectiveWorkouts}
              activeWorkoutId={activeWorkoutId}
              activeExerciseIndex={activeExerciseIndex}
              onSetActiveWorkout={(id, idx = 0) => {
                setActiveWorkoutId(id);
                setActiveExerciseIndex(idx);
              }}
              onUpdateGoal={async (goal) => {
                await upsertUserProfile(activeProfile.uid, activeProfile.email, { primaryGoal: goal }, false);
              }}
            />
          )}

          {activeSection === 'coach' && (
            <AiCoachView
              profile={activeProfile}
              workouts={effectiveWorkouts}
              activityLogs={effectiveActivityLogs}
              mealPlans={effectiveMealPlans}
              orders={effectiveOrders}
              messages={effectiveCoachMessages}
              wearableSamples={effectiveWearableSamples}
              onVoiceAction={handleVoiceAction}
              onOpenFullNutrition={() => setActiveSection('nutrition')}
            />
          )}

          {activeSection === 'nutrition' && (
            <NutritionView profile={activeProfile} workouts={effectiveWorkouts} mealPlans={effectiveMealPlans} />
          )}

          {activeSection === 'pantry' && (
            <PantryView profile={activeProfile} pantryItems={effectivePantryItems} />
          )}

          {activeSection === 'shopping' && (
            <ShoppingListView
              profile={activeProfile}
              mealPlans={effectiveMealPlans}
              pantryItems={effectivePantryItems}
              shoppingItems={effectiveShoppingItems}
              onOrderViaMkExpress={handleOrderShoppingViaMkExpress}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'youtube' && (
            <YouTubeView profile={activeProfile} playlists={effectivePlaylists} />
          )}

          {activeSection === 'history' && (
            <HistoryView profile={activeProfile} activityLogs={effectiveActivityLogs} />
          )}

          {activeSection === 'devices' && (
            <DevicesView
              profile={activeProfile}
              devices={effectiveWearableDevices}
              samples={effectiveWearableSamples}
              syncLogs={effectiveSyncLogs}
              optInResponders={optInResponders}
            />
          )}

          {activeSection === 'sos' && (
            <SosView
              profile={activeProfile}
              optInResponders={optInResponders}
              activeAlerts={activeSosAlerts}
              sosNotice={systemConfig?.sosNotice}
            />
          )}

          {(activeSection === 'mk_express' || activeSection === 'marketplace') && (
            <EcosystemView
              profile={activeProfile}
              orders={effectiveOrders}
              demandMetrics={demandMetrics}
              initialTab={activeSection === 'marketplace' ? 'marketplace' : 'mk_express'}
              prefillItems={ecosystemPrefill}
              onClearPrefill={() => setEcosystemPrefill(undefined)}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileView
              profile={activeProfile}
              authSessions={effectiveAuthSessions}
              currentSessionId={currentSessionId}
              onMarkSession2FAVerified={handleMarkSession2FAVerified}
              onSignOut={handleSignOut}
              onOpenLoginPanel={handleOpenLoginPanel}
            />
          )}

          {activeSection === 'admin' && (
            <AdminView
              profile={activeProfile}
              systemConfig={systemConfig}
              devicePreviewMode={devicePreviewMode}
              resolvedViewport={resolvedViewport}
              onChangeDevicePreviewMode={setDevicePreviewMode}
            />
          )}
        </main>

        {/* Quiet MTC Group Desktop Footer (no fake telemetry) */}
        {isDesktopLayout && (
          <footer className="bg-white/90 border-t border-[#C9D1DC] px-6 py-2.5 text-xs text-[#5E6C82] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-[#0B162C]">MICROTECHCORPO</span>
              <span aria-hidden="true">·</span>
              <span>MK AI SPORT</span>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveSection('mk_express')}
                className="hover:text-[#0F2E5C] transition-colors cursor-pointer"
              >
                MK Express
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('history')}
                className="hover:text-[#0F2E5C] transition-colors cursor-pointer"
              >
                Historia aktywności
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('profile')}
                className="hover:text-[#0F2E5C] transition-colors cursor-pointer"
              >
                Profil i ustawienia
              </button>
            </div>
          </footer>
        )}

        {/* Mobile / Tablet Bottom Tab Bar */}
        {!isDesktopLayout && (
          <nav
            className={`${
              devicePreviewMode !== 'auto' ? 'sticky bottom-0' : 'fixed bottom-0 left-0 right-0'
            } z-40 w-full h-16 bg-white/95 backdrop-blur-md border-t border-[#C9D1DC] shadow-[0_-2px_10px_rgba(11,22,44,0.05)] grid grid-cols-5 items-center`}
          >
            {[
              { id: 'dashboard' as NavSection, label: 'Start', icon: LayoutDashboard },
              { id: 'training' as NavSection, label: 'Trening', icon: Dumbbell },
              { id: 'coach' as NavSection, label: 'AI Trener', icon: MessageSquare },
              { id: 'devices' as NavSection, label: 'Zegarki', icon: Watch },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSection(tab.id)}
                  className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold cursor-pointer ${
                    active ? 'text-[#0F2E5C]' : 'text-[#5E6C82]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="mt-1">{tab.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold text-[#5E6C82] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
              <span className="mt-1">Menu</span>
            </button>
          </nav>
        )}

        {/* Mobile / Tablet Full Navigation Drawer */}
        {!isDesktopLayout && mobileMenuOpen && (
          <div className="fixed inset-0 z-50 bg-[#0B162C]/40 backdrop-blur-xs flex items-end justify-center">
            <div
              className={`w-full ${
                resolvedViewport === 'smartphone'
                  ? 'max-w-[430px]'
                  : resolvedViewport === 'tablet'
                    ? 'max-w-[920px]'
                    : ''
              } max-h-[85vh] overflow-y-auto rounded-t-3xl bg-white border-t border-[#C9D1DC] p-6 space-y-4 shadow-2xl`}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#0B162C]">Moduły MK AI SPORT</h2>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 text-[#5E6C82] hover:text-[#0B162C] rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveSection(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex items-center gap-2.5 p-3 rounded-xl border text-left text-xs font-medium min-h-[44px] cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#0F2E5C] text-white border-[#0F2E5C] font-semibold'
                          : item.id === 'sos'
                            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                            : 'bg-[#F2F4F8] border-[#C9D1DC] text-[#0B162C] hover:border-[#0F2E5C]/50'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
                {activeProfile.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection('admin');
                      setMobileMenuOpen(false);
                    }}
                    className="col-span-2 flex items-center justify-center gap-2 p-3 rounded-xl border border-[#0F2E5C]/40 bg-[#E9EEF5] text-[#091D3A] text-xs font-semibold min-h-[44px] cursor-pointer"
                  >
                    <Shield className="w-4 h-4" />
                    <span>Panel administratora</span>
                  </button>
                )}
                <div className="col-span-2 flex justify-center">
                  <PWAInstallButton compact />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleOpenLoginPanel();
                  }}
                  className="col-span-2 flex items-center justify-center gap-2 p-3 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-[#0F2E5C] text-xs font-semibold min-h-[44px] cursor-pointer hover:bg-[#E9EEF5]"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{isGuestSession ? 'Panel logowania' : 'Panel logowania / Zmień konto'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignOut();
                  }}
                  className="col-span-2 flex items-center justify-center gap-2 p-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold min-h-[44px] cursor-pointer hover:bg-[#FEE2E2]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{isGuestSession ? 'Wyjdź z trybu gościa' : 'Wyloguj'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <OfflineIndicator />
    </div>
  );
}

