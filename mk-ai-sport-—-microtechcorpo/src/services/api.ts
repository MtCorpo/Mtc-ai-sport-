import { auth } from '../firebase';
import type {
  CatalogProduct,
  CoachProductRecommendation,
  DietConfigOptions,
  DistributionPoint,
  MealEntry,
  MealPlanDay,
  UserProfile,
  VoiceActionType,
  Workout,
} from '../types';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Użytkownik nie jest zalogowany.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(url, {
    ...options,
    headers: {
      ...headers,
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Błąd serwera (${res.status})`);
  }
  return data as T;
}

export interface CoachAiResponse {
  reply: string;
  hasSuggestedWorkout: boolean;
  suggestedWorkout?: {
    title: string;
    type: string;
    durationMin: number;
    intensity: string;
    notes?: string;
    exercises: Array<{
      name: string;
      sets: number;
      reps: string;
      restSec: number;
      weightKg?: number;
      notes?: string;
    }>;
  };
  recommendedProducts?: CoachProductRecommendation[];
}

export interface CoachRecommendationsResponse {
  summary: string;
  hydrationTargetMl: number;
  outdoorWaterMlPerHour: number;
  proteinTargetG: number;
  carbsTargetG: number;
  postWorkoutWindowNote: string;
  recommendations: CoachProductRecommendation[];
}

export interface PantryScanItem {
  name: string;
  quantity: number;
  unit: string;
  category: string;
  confidence: number;
  needsConfirmation: boolean;
  clarificationQuestion?: string;
}

export interface EcosystemCatalogResponse {
  mode: 'demo' | 'live' | 'hybrid';
  integrations: {
    microkropelka: { configured: boolean; mode: string; label: string };
    mkExpress: { configured: boolean; mode: string; label: string };
    marketplace: { configured: boolean; mode: string; label: string };
    geminiConfigured: boolean;
  };
  products: CatalogProduct[];
  distributionPoints: DistributionPoint[];
  demoNotice: string;
}

export interface MkExpressStatusResponse {
  provider: 'mk_express';
  label: string;
  mode: 'live' | 'demo';
  endpointConfigured: boolean;
  apiKeyConfigured: boolean;
  webhookConfigured: boolean;
  supportedDeliveryModes: Array<{ id: 'outdoor_gps' | 'address' | 'pickup_point'; label: string; eta: string }>;
  supportedCategories: string[];
  privacyGuarantee: string;
  activeHubsCount: number;
  apiVersion: string;
}

export interface MkExpressOutdoorOrderResponse {
  mode: 'demo' | 'live';
  status: 'demo_submitted' | 'live_submitted';
  dispatchId: string;
  estimatedMinutes: number;
  totalPln: number;
  deliveryMode: 'outdoor_gps' | 'address' | 'pickup_point';
  message: string;
  forwardedPayloadPreview: {
    provider: 'mk_express';
    deliveryMode: string;
    deliveryRegion: string;
    workoutContext: string;
    itemCount: number;
    gpsAttached: boolean;
    healthDataForwarded: false;
  };
}

export interface DemandAnalyticsResponse {
  privacyGuarantee: string;
  regionalForecast: Array<{
    region: string;
    waterLiters7d: number;
    expressOrders7d: number;
    recommendedCouriers: number;
    trendPct: number;
  }>;
  topCategories: Array<{
    category: string;
    sharePct: number;
    projectedGrowthPct: number;
  }>;
}

export interface WearableProviderStatusResponse {
  providers: Array<{
    id: string;
    name: string;
    configured: boolean;
    mode: string;
    requirement: string;
  }>;
}

export const api = {
  setupTwoFactor() {
    return apiRequest<{ secretBase32: string; otpauthUri: string; encryptedSecret: string }>('/api/auth/2fa/setup', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  verifyTwoFactor(code: string, encryptedSecret: string) {
    return apiRequest<{ valid: boolean }>('/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ code, encryptedSecret }),
    });
  },

  getWearableProvidersStatus() {
    return apiRequest<WearableProviderStatusResponse>('/api/wearables/providers');
  },

  askCoach(payload: {
    message: string;
    profile: UserProfile | null;
    workouts: Workout[];
    recentLogs: Array<Record<string, unknown>>;
    wearableSummary?: Record<string, unknown> | null;
    history: Array<{ role: string; content: string }>;
  }) {
    return apiRequest<CoachAiResponse>('/api/ai/coach', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getCoachRecommendations(payload: {
    profile: UserProfile;
    focusWorkout?: { title: string; type: string; durationMin: number; intensity: string } | null;
    isOutdoor: boolean;
    ambientTempC?: number;
    recentAvgRpe?: number | null;
    wearableSummary?: Record<string, unknown> | null;
  }) {
    return apiRequest<CoachRecommendationsResponse>('/api/ai/coach-recommendations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  parseVoiceCommand(transcript: string) {
    return apiRequest<{
      action: VoiceActionType;
      spokenReply: string;
    }>('/api/ai/voice-command', {
      method: 'POST',
      body: JSON.stringify({ transcript }),
    });
  },

  generateMealPlan(profile: UserProfile, workouts: Workout[], dietConfig?: DietConfigOptions) {
    return apiRequest<{ days: Array<Omit<MealPlanDay, 'id' | 'userId'>> }>('/api/ai/meal-plan', {
      method: 'POST',
      body: JSON.stringify({
        profile: {
          dailyCaloriesTarget: profile.dailyCaloriesTarget,
          mealsPerDay: profile.mealsPerDay,
          dietPreferences: profile.dietPreferences,
          allergies: profile.allergies,
          exclusions: profile.exclusions,
          primaryGoal: profile.primaryGoal,
          weightKg: profile.weightKg,
          sportLevel: profile.sportLevel,
        },
        dietConfig: dietConfig || undefined,
        workouts: workouts.map((w) => ({
          dayOfWeek: w.dayOfWeek,
          title: w.title,
          type: w.type,
          intensity: w.intensity,
          durationMin: w.durationMin,
        })),
      }),
    });
  },

  generateMealAlternative(payload: {
    slot: string;
    currentTitle: string;
    targetCalories: number;
    profile: UserProfile;
  }) {
    return apiRequest<Omit<MealEntry, 'id'>>('/api/ai/meal-alternative', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  scanPantryImage(payload: { imageBase64: string; mimeType: string; contextLocation: string }) {
    return apiRequest<{ summary: string; items: PantryScanItem[] }>('/api/ai/pantry-scan', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getEcosystemStatus() {
    return apiRequest<EcosystemCatalogResponse['integrations']>('/api/ecosystem/status');
  },

  getEcosystemCatalog() {
    return apiRequest<EcosystemCatalogResponse>('/api/ecosystem/catalog');
  },

  getMkExpressStatus() {
    return apiRequest<MkExpressStatusResponse>('/api/mk-express/status');
  },

  submitMkExpressOutdoorOrder(payload: {
    items: Array<{ productId: string; name: string; quantity: number; unitPricePln: number; category: string }>;
    deliveryMode: 'outdoor_gps' | 'address' | 'pickup_point';
    deliveryAddress: string;
    landmark?: string;
    region: string;
    gpsConsent?: boolean;
    gps?: { lat: number; lng: number } | null;
    workoutContext?: 'plener' | 'silownia' | 'regeneracja' | 'zalecenie_ai';
  }) {
    return apiRequest<MkExpressOutdoorOrderResponse>('/api/mk-express/outdoor-order', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  submitEcosystemOrder(payload: {
    provider: 'microkropelka' | 'mk_express' | 'marketplace';
    items: Array<{ productId: string; name: string; quantity: number; unitPricePln: number; category: string }>;
    deliveryAddress: string;
    region: string;
  }) {
    return apiRequest<{ mode: 'demo' | 'live'; status: 'demo_submitted' | 'live_submitted'; totalPln: number; message: string; dispatchId?: string }>(
      '/api/ecosystem/order',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  getDemandAnalytics() {
    return apiRequest<DemandAnalyticsResponse>('/api/analytics/demand');
  },
};
