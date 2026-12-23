import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityLog, CoachMessage, UserProfile, Workout } from '../../types';
import { AiCoachView } from '../AiCoachView';

const mockAskCoach = vi.fn();
const mockGetEcosystemCatalog = vi.fn();
const mockGetMkExpressStatus = vi.fn();
const mockAddCoachMessage = vi.fn();
const mockSaveWorkout = vi.fn();

vi.mock('../../services/api', () => ({
  api: {
    askCoach: (...args: unknown[]) => mockAskCoach(...args),
    getEcosystemCatalog: (...args: unknown[]) => mockGetEcosystemCatalog(...args),
    getMkExpressStatus: (...args: unknown[]) => mockGetMkExpressStatus(...args),
    parseVoiceCommand: vi.fn(),
  },
}));

vi.mock('../../services/firestoreService', () => ({
  addCoachMessage: (...args: unknown[]) => mockAddCoachMessage(...args),
  saveWorkout: (...args: unknown[]) => mockSaveWorkout(...args),
  addActivityLog: vi.fn(),
  deleteUserDoc: vi.fn(),
  saveEcosystemOrder: vi.fn(),
  saveMealPlanDays: vi.fn(),
  upsertUserProfile: vi.fn(),
}));

const baseProfile: UserProfile = {
  uid: 'user_123',
  displayName: 'Jan Kowalski',
  email: 'jan@example.com',
  role: 'user',
  sportLevel: 'średniozaawansowany',
  primaryGoal: 'Budowa siły i wytrzymałości',
  weightKg: 78,
  dailyCaloriesTarget: 2600,
  mealsPerDay: 5,
};

const baseWorkouts: Workout[] = [
  {
    id: 'w_1',
    userId: 'user_123',
    title: 'Trening siłowy A',
    dayOfWeek: 0,
    type: 'siłowy',
    durationMin: 45,
    intensity: 'wysoka',
    status: 'zaplanowany',
    exercises: [
      { id: 'ex_1', name: 'Przysiad ze sztangą', sets: 4, reps: '8', restSec: 90, weightKg: 80 },
    ],
  },
];

const baseLogs: ActivityLog[] = [
  {
    id: 'log_1',
    userId: 'user_123',
    workoutTitle: 'Dziennik: Przysiad ze sztangą',
    durationMin: 25,
    caloriesBurned: 190,
    rpe: 8,
    notes: 'Partia: Nogi i pośladki · 4 serie × 8 powt. @ 80 kg · Tonaż: 2560 kg',
    completedAt: new Date().toISOString(),
  },
];

describe('AiCoachView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetEcosystemCatalog.mockResolvedValue({
      mode: 'demo',
      integrations: {
        microkropelka: { configured: true, mode: 'demo', label: 'MicroKropelka' },
        mkExpress: { configured: true, mode: 'demo', label: 'MK Express' },
        marketplace: { configured: true, mode: 'demo', label: 'Marketplace' },
        geminiConfigured: true,
      },
      products: [
        {
          id: 'mk-water-outdoor-2pack',
          provider: 'mk_express',
          name: 'Woda Plenerowa 2x750 ml',
          subtitle: 'Nawodnienie w biegu',
          category: 'woda',
          subCategory: 'woda_plener',
          pricePln: 14,
          unit: 'zestaw',
          inStock: true,
          deliveryEta: '20 min',
          outdoorReady: true,
        },
      ],
      distributionPoints: [],
      demoNotice: 'Tryb testowy',
    });
    mockGetMkExpressStatus.mockResolvedValue({
      provider: 'mk_express',
      label: 'MK Express',
      mode: 'demo',
      endpointConfigured: false,
      apiKeyConfigured: false,
      webhookConfigured: false,
      supportedDeliveryModes: [{ id: 'outdoor_gps', label: 'Plener GPS', eta: '20 min' }],
      supportedCategories: ['woda'],
      privacyGuarantee: 'Bez danych zdrowotnych',
      activeHubsCount: 3,
      apiVersion: 'v1',
    });
    mockAddCoachMessage.mockResolvedValue('msg_new');
    mockSaveWorkout.mockResolvedValue('workout_new');
  });

  const renderView = (messages: CoachMessage[] = []) =>
    render(
      <AiCoachView
        profile={baseProfile}
        workouts={baseWorkouts}
        activityLogs={baseLogs}
        mealPlans={[]}
        orders={[]}
        messages={messages}
        wearableSamples={[]}
        onVoiceAction={vi.fn()}
      />
    );

  it('switches cleanly across AI Trainer hub tabs (Chat, Journal, Calendar, Diet, MK Express)', async () => {
    const user = userEvent.setup();
    renderView();

    expect(screen.getByText('Konsultacja na żywo')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dziennik ćwiczeń' }));
    expect(screen.getByText('Nowy wpis w dzienniku ćwiczeń')).toBeInTheDocument();
    expect(screen.getAllByText(/2[\s\u00a0]?560 kg/).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: 'Kalendarium' }));
    expect(screen.getByRole('button', { name: 'Dziś' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dieta i posiłki AI' }));
    expect(screen.getByText('Konfigurator systemu dietetycznego AI')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'MK Express (Plener)' }));
    await waitFor(() => {
      expect(mockGetMkExpressStatus).toHaveBeenCalledTimes(1);
    });
  });

  it('sends a message, persists messages, displays suggested workout, and saves it to plan', async () => {
    const user = userEvent.setup();
    mockAskCoach.mockResolvedValue({
      reply: 'Przygotowałem trening interwałowy na bieżni oraz nawodnienie.',
      hasSuggestedWorkout: true,
      suggestedWorkout: {
        title: 'Interwały VO2max 30 min',
        type: 'interwały',
        durationMin: 30,
        intensity: 'wysoka',
        exercises: [
          { name: 'Sprint 400m', sets: 6, reps: '400m', restSec: 90 },
        ],
      },
      recommendedProducts: [
        {
          productId: 'mk-water-outdoor-2pack',
          reason: 'Nawodnienie w plenerze',
          timing: 'w trakcie (plener)',
          quantity: 2,
        },
      ],
    });

    renderView();

    const input = screen.getByPlaceholderText(/Napisz do AI Trenera/i);
    await user.type(input, 'Ułóż mi interwały na dziś');
    await user.click(screen.getByRole('button', { name: 'Wyślij wiadomość' }));

    await waitFor(() => {
      expect(mockAddCoachMessage).toHaveBeenNthCalledWith(1, 'user_123', {
        role: 'user',
        content: 'Ułóż mi interwały na dziś',
      });
      expect(mockAddCoachMessage).toHaveBeenNthCalledWith(2, 'user_123', {
        role: 'assistant',
        content: 'Przygotowałem trening interwałowy na bieżni oraz nawodnienie.',
      });
    });

    expect(await screen.findByText(/Interwały VO2max 30 min/)).toBeInTheDocument();
    expect(screen.getByText(/Zalecane produkty MK Express \(1\)/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Zapisz w moim treningu' }));
    await waitFor(() => {
      expect(mockSaveWorkout).toHaveBeenCalledWith(
        'user_123',
        expect.objectContaining({
          title: 'Interwały VO2max 30 min',
          type: 'interwały',
          intensity: 'wysoka',
          durationMin: 30,
          status: 'zaplanowany',
        })
      );
    });
    expect(await screen.findByText('Dodano do planu dnia')).toBeInTheDocument();
  });

  it('displays an error notice when askCoach request fails', async () => {
    const user = userEvent.setup();
    mockAskCoach.mockRejectedValue(new Error('Przekroczono limit zapytań AI'));

    renderView();

    await user.type(screen.getByPlaceholderText(/Napisz do AI Trenera/i), 'Test błędu');
    await user.click(screen.getByRole('button', { name: 'Wyślij wiadomość' }));

    expect(await screen.findByText('Przekroczono limit zapytań AI')).toBeInTheDocument();
  });

  it('shows graceful feedback when voice recognition is unsupported in browser', async () => {
    const user = userEvent.setup();
    renderView();

    await user.click(screen.getByRole('button', { name: 'Komenda głosowa' }));

    expect(
      await screen.findByText(/Twoja przeglądarka nie obsługuje interfejsu rozpoznawania mowy/i)
    ).toBeInTheDocument();
  });
});
