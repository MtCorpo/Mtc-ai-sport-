export type NavSection =
  | 'dashboard'
  | 'training'
  | 'coach'
  | 'nutrition'
  | 'pantry'
  | 'shopping'
  | 'youtube'
  | 'history'
  | 'devices'
  | 'sos'
  | 'mk_express'
  | 'marketplace'
  | 'profile'
  | 'admin';

export type DevicePreviewMode = 'auto' | 'smartphone' | 'tablet' | 'desktop';
export type ResolvedViewportMode = 'smartphone' | 'tablet' | 'desktop';

export type SportLevel = 'początkujący' | 'średniozaawansowany' | 'zaawansowany' | 'zawodnik';
export type WorkoutType = 'siłowy' | 'biegowy' | 'interwały' | 'mobilność' | 'regeneracja' | 'zawody';
export type WorkoutIntensity = 'niska' | 'umiarkowana' | 'wysoka' | 'maksymalna';
export type WorkoutStatus = 'zaplanowany' | 'w_trakcie' | 'ukończony';

export interface ExerciseItem {
  id: string;
  name: string;
  sets: number;
  reps: string;
  restSec: number;
  weightKg?: number;
  targetWeightKg?: number;
  muscleGroup?: string;
  rpe?: number;
  notes?: string;
  completed?: boolean;
}

export interface Workout {
  id: string;
  userId: string;
  title: string;
  dayOfWeek: number;
  scheduledDate?: string;
  type: WorkoutType;
  durationMin: number;
  intensity: WorkoutIntensity;
  status: WorkoutStatus;
  exercises: ExerciseItem[];
  notes?: string;
  reminderTime?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityLog {
  id: string;
  userId: string;
  workoutId?: string;
  workoutTitle: string;
  type?: string;
  durationMin: number;
  caloriesBurned: number;
  rpe: number;
  notes?: string;
  completedAt: string;
  createdAt?: unknown;
}

export interface MealIngredient {
  name: string;
  quantity: number;
  unit: string;
  category: string;
}

export interface MealEntry {
  id: string;
  slot:
    | 'Śniadanie'
    | 'Drugie śniadanie'
    | 'Obiad'
    | 'Przekąska'
    | 'Posiłek potreningowy'
    | 'Kolacja'
    | string;
  title: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  prepTimeMin: number;
  ingredients: MealIngredient[];
  instructions: string;
}

export interface MealPlanDay {
  id: string;
  userId: string;
  dayIndex: number;
  dayName: string;
  targetCalories: number;
  meals: MealEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PantryItem {
  id: string;
  userId: string;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  status: 'confirmed' | 'needs_confirmation';
  confidence?: number;
  source: 'manual' | 'ai_photo';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShoppingItem {
  id: string;
  userId: string;
  name: string;
  quantityNeeded: number;
  unit: string;
  category?: string;
  checked: boolean;
  fromMealPlan?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface YouTubeVideoItem {
  id: string;
  youtubeId: string;
  title: string;
  channel: string;
  duration: string;
  favorite: boolean;
  addedAt: string;
}

export interface YouTubePlaylist {
  id: string;
  userId: string;
  name: string;
  category: 'trening' | 'regeneracja' | 'motywacja' | 'własna';
  videos: YouTubeVideoItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CoachMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  voiceCommand?: string;
  createdAt?: unknown;
}

export interface PrivacySettings {
  shareSosLocation: boolean;
  receiveNearbySos: boolean;
  sosRegionLabel: string;
  shareAggregateDemand: boolean;
}

export interface NotificationSettings {
  workoutReminders: boolean;
  mealReminders: boolean;
  hydrationReminders: boolean;
  sosAlerts: boolean;
}

export interface WatchNotificationSettings {
  workoutReminders: boolean;
  hydrationReminders: boolean;
  workoutCompletion: boolean;
  activityAlerts: boolean;
  sosAlerts: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  role: 'user' | 'admin';
  sportLevel: SportLevel;
  primaryGoal: string;
  weightKg?: number;
  heightCm?: number;
  dailyCaloriesTarget: number;
  mealsPerDay: number;
  dietPreferences?: string;
  allergies?: string[];
  exclusions?: string[];
  privacySettings?: PrivacySettings;
  notificationSettings?: NotificationSettings;
  twoFactorEnabled?: boolean;
  twoFactorSecretEnc?: string;
  wearableSyncIntervalMin?: number;
  watchNotifications?: WatchNotificationSettings;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WearableVendor =
  | 'Apple'
  | 'Google Wear OS'
  | 'Garmin'
  | 'Fitbit'
  | 'Samsung'
  | 'Xiaomi'
  | 'Huawei'
  | 'BLE Standard';

export type WearableCategory =
  | 'Smartwatch'
  | 'Smartband'
  | 'Zegarek sportowy'
  | 'Opaska fitness'
  | 'Czujnik tętna'
  | 'Monitor aktywności';

export type WearableProtocol =
  | 'Apple HealthKit'
  | 'Google Health Connect'
  | 'Garmin Health API'
  | 'Fitbit Web API'
  | 'Huawei Health Kit'
  | 'Web Bluetooth BLE';

export type WearableStatus = 'connected' | 'disconnected' | 'requires_setup' | 'sync_error';

export interface WearableCapabilities {
  supportsHeartRate: boolean;
  supportsRestingHr: boolean;
  supportsSteps: boolean;
  supportsDistance: boolean;
  supportsCalories: boolean;
  supportsSleep: boolean;
  supportsHrv: boolean;
  supportsRecovery: boolean;
  supportsWatchSos: boolean;
}

export interface WearableDevice {
  id: string;
  userId: string;
  name: string;
  vendor: WearableVendor;
  category: WearableCategory;
  protocol: WearableProtocol;
  status: WearableStatus;
  batteryLevel?: number;
  lastSyncAt?: string;
  permissions: string[];
  capabilities?: WearableCapabilities;
  supportsWatchSos: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WearableSample {
  id: string;
  userId: string;
  deviceId: string;
  deviceName: string;
  sourceType: 'ble_live' | 'cloud_api' | 'user_import';
  heartRateBpm?: number;
  restingHrBpm?: number;
  steps?: number;
  distanceKm?: number;
  caloriesBurned?: number;
  activeMinutes?: number;
  sleepMinutes?: number;
  sleepQuality?: string;
  hrvMs?: number;
  recoveryScore?: number;
  hrZones?: Record<string, number>;
  recordedAt: string;
  createdAt?: unknown;
}

export interface SyncLog {
  id: string;
  userId: string;
  deviceId: string;
  deviceName: string;
  status: 'success' | 'connection_lost' | 'setup_required' | 'error';
  message: string;
  syncedAt: string;
  createdAt?: unknown;
}

export interface AuthSession {
  id: string;
  userId: string;
  deviceLabel: string;
  platform?: string;
  rememberDevice: boolean;
  twoFactorVerified: boolean;
  revoked: boolean;
  lastActiveAt: string;
  createdAt?: unknown;
}

export interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  unitPricePln: number;
  category: 'woda' | 'odzywianie' | 'akcesoria' | 'sprzet';
}

export interface EcosystemOrder {
  id: string;
  userId: string;
  provider: 'microkropelka' | 'mk_express' | 'marketplace';
  items: OrderItem[];
  totalPln: number;
  deliveryAddress: string;
  status: 'demo_submitted' | 'live_submitted' | 'cancelled' | 'delivered';
  mode: 'demo' | 'live';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SosResponder {
  id: string;
  userId: string;
  displayName: string;
  regionLabel: string;
  optInActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SosIncidentType =
  | 'kontuzja'
  | 'upadek'
  | 'skrecenie_kostki'
  | 'pogorszenie_samopoczucia'
  | 'potrzeba_pomocy';

export interface SosAlert {
  id: string;
  userId: string;
  reporterName: string;
  incidentType: SosIncidentType;
  description?: string;
  locationConsentGranted: boolean;
  approximateLocation?: string;
  sourceDevice?: string;
  status: 'active' | 'cancelled' | 'resolved';
  notifiedRespondersCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DemandMetric {
  id: string;
  productId: string;
  productName: string;
  category: 'woda' | 'odzywianie' | 'akcesoria' | 'sprzet';
  region: string;
  totalUnits: number;
  updatedAt?: unknown;
}

export interface SystemConfig {
  modulesEnabled: Record<string, boolean>;
  sosNotice?: string;
  announcement?: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface ErrorLog {
  id: string;
  userId: string;
  module: string;
  message: string;
  severity: 'info' | 'warning' | 'error';
  createdAt?: unknown;
}

export type CatalogSubCategory =
  | 'woda_plener'
  | 'izotonik'
  | 'bialko'
  | 'odzywka'
  | 'kanapka'
  | 'przekaska'
  | 'zestaw'
  | 'sprzet';

export interface CatalogProduct {
  id: string;
  provider: 'microkropelka' | 'mk_express' | 'marketplace';
  name: string;
  subtitle: string;
  category: 'woda' | 'odzywianie' | 'akcesoria' | 'sprzet';
  subCategory?: CatalogSubCategory;
  pricePln: number;
  unit: string;
  inStock: boolean;
  deliveryEta: string;
  imageUrl?: string;
  proteinG?: number;
  calories?: number;
  volumeMl?: number;
  outdoorReady?: boolean;
  recommendedFor?: string[];
}

export interface DistributionPoint {
  id: string;
  name: string;
  provider: 'microkropelka' | 'mk_express';
  city: string;
  address: string;
  hours: string;
  waterStockStatus: string;
  expressPickup: boolean;
}

export interface DietConfigOptions {
  goalMode?: 'redukcja' | 'masa' | 'sila' | 'wytrzymalosc' | 'rekompozycja';
  trainingTime?: 'rano' | 'poludnie' | 'wieczor';
  proteinPct?: number;
  carbsPct?: number;
  fatPct?: number;
  trainingDayBonusKcal?: number;
  restDayDeltaKcal?: number;
}

export interface CoachProductRecommendation {
  productId: string;
  reason: string;
  timing: 'przed treningiem' | 'w trakcie (plener)' | 'po treningu' | 'w ciągu dnia' | string;
  quantity: number;
}

export type VoiceActionType =
  | 'START_WORKOUT'
  | 'FINISH_WORKOUT'
  | 'NEXT_EXERCISE'
  | 'ORDER_WATER'
  | 'ORDER_PROTEIN'
  | 'ORDER_SNACKS'
  | 'FIND_MK_EXPRESS'
  | 'OPEN_SOS'
  | 'OPEN_DEVICES'
  | 'COACH_QUESTION';
