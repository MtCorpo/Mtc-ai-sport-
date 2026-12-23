import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Droplets,
  HeartPulse,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  Send,
  ShoppingCart,
  Truck,
  Utensils,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, type CoachAiResponse } from '../services/api';
import { addCoachMessage, saveWorkout } from '../services/firestoreService';
import { buildWearableCoachSummary } from '../services/wearableService';
import { mapSuggestedWorkoutToPayload } from '../utils/trainerLogic';
import {
  AiDietConfiguratorPanel,
  ExerciseJournalPanel,
  MkExpressCoachOrderPanel,
  TrainingCalendarPanel,
} from './CoachHubModules';
import type {
  ActivityLog,
  CatalogProduct,
  CoachMessage,
  CoachProductRecommendation,
  EcosystemOrder,
  MealPlanDay,
  OrderItem,
  UserProfile,
  VoiceActionType,
  WearableSample,
  Workout,
} from '../types';

type CoachHubTab = 'chat' | 'journal' | 'calendar' | 'diet' | 'mk_express';

interface AiCoachViewProps {
  profile: UserProfile;
  workouts: Workout[];
  activityLogs: ActivityLog[];
  mealPlans: MealPlanDay[];
  orders: EcosystemOrder[];
  messages: CoachMessage[];
  wearableSamples: WearableSample[];
  onOpenFullNutrition?: () => void;
  onVoiceAction: (action: VoiceActionType, spokenReply: string) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export const AiCoachView: React.FC<AiCoachViewProps> = ({
  profile,
  workouts,
  activityLogs,
  mealPlans,
  orders,
  messages,
  wearableSamples,
  onOpenFullNutrition,
  onVoiceAction,
}) => {
  const [activeTab, setActiveTab] = useState<CoachHubTab>('chat');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingWorkout, setPendingWorkout] = useState<CoachAiResponse['suggestedWorkout'] | null>(null);
  const [pendingRecs, setPendingRecs] = useState<CoachProductRecommendation[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [mkPrefillCart, setMkPrefillCart] = useState<OrderItem[] | undefined>(undefined);
  const [workoutApplied, setWorkoutApplied] = useState(false);

  const [voiceSupported, setVoiceSupported] = useState(false);
  const [micPermissionState, setMicPermissionState] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [listening, setListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const scrollBottomRef = useRef<HTMLDivElement | null>(null);

  const wearableSummary = buildWearableCoachSummary(wearableSamples);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    setVoiceSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  useEffect(() => {
    let active = true;
    api
      .getEcosystemCatalog()
      .then((cat) => {
        if (active) setCatalogProducts(cat.products || []);
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'chat') {
      scrollBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeTab]);

  const speakPolish = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pl-PL';
    utterance.rate = 1.02;
    window.speechSynthesis.speak(utterance);
  };

  const sendMessage = async (textToSend: string, voiceCmd?: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;
    setActiveTab('chat');
    setSending(true);
    setError(null);
    setWorkoutApplied(false);

    try {
      await addCoachMessage(profile.uid, {
        role: 'user',
        content: trimmed,
        ...(voiceCmd ? { voiceCommand: voiceCmd } : {}),
      });
      setInput('');

      const aiRes = await api.askCoach({
        message: trimmed,
        profile,
        workouts,
        recentLogs: activityLogs.slice(0, 5).map((l) => ({
          workoutTitle: l.workoutTitle,
          durationMin: l.durationMin,
          rpe: l.rpe,
        })),
        wearableSummary,
        history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      });

      await addCoachMessage(profile.uid, {
        role: 'assistant',
        content: aiRes.reply,
      });

      if (aiRes.hasSuggestedWorkout && aiRes.suggestedWorkout) {
        setPendingWorkout(aiRes.suggestedWorkout);
      }
      if (Array.isArray(aiRes.recommendedProducts) && aiRes.recommendedProducts.length > 0) {
        setPendingRecs(aiRes.recommendedProducts);
      }
      if (voiceCmd) {
        speakPolish(aiRes.reply);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd komunikacji z AI Trenerem.');
    } finally {
      setSending(false);
    }
  };

  const toggleVoiceListening = async () => {
    setVoiceFeedback(null);
    if (!voiceSupported) {
      setVoiceFeedback('Twoja przeglądarka nie obsługuje interfejsu rozpoznawania mowy (Web Speech API).');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceFeedback('Brak dostępu do API mikrofonu w bieżącym kontekście przeglądarki.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicPermissionState('granted');
    } catch {
      setMicPermissionState('denied');
      setVoiceFeedback('Odmówiono dostępu do mikrofonu. Zezwól na mikrofon w ustawieniach przeglądarki, aby korzystać z komend głosowych.');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = 'pl-PL';
    rec.interimResults = false;
    rec.continuous = false;

    rec.onresult = async (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim() || '';
      setListening(false);
      if (!transcript) return;
      setVoiceFeedback(`Usłyszano: "${transcript}"`);

      try {
        const parsed = await api.parseVoiceCommand(transcript);
        if (parsed.action === 'COACH_QUESTION') {
          await sendMessage(transcript, 'COACH_QUESTION');
        } else {
          speakPolish(parsed.spokenReply);
          onVoiceAction(parsed.action, parsed.spokenReply);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Nie udało się przetworzyć komendy głosowej.');
      }
    };

    rec.onerror = (event) => {
      setListening(false);
      setVoiceFeedback(`Błąd rozpoznawania mowy: ${event.error}`);
    };

    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const applySuggestedWorkout = async () => {
    if (!pendingWorkout) return;
    await saveWorkout(profile.uid, mapSuggestedWorkoutToPayload(pendingWorkout));
    setWorkoutApplied(true);
  };

  const handleOrderRecommendedInHub = (recs: CoachProductRecommendation[]) => {
    const items: OrderItem[] = [];
    for (const r of recs) {
      const prod = catalogProducts.find((p) => p.id === r.productId);
      if (prod) {
        items.push({
          productId: prod.id,
          name: prod.name,
          quantity: r.quantity || 1,
          unitPricePln: prod.pricePln,
          category: prod.category,
        });
      }
    }
    if (items.length > 0) {
      setMkPrefillCart(items);
    }
    setActiveTab('mk_express');
  };

  const quickPrompts = [
    'Przygotuj indywidualny trening siłowy na 45 minut dopasowany do mojego poziomu',
    'Dobierz wodę na trening plenerowy, białko i kanapkę proteinową po biegu',
    'Przeanalizuj moje ostatnie aktywności i dane ze smartwatcha',
    'Ułóż plan przygotowania na 8 tygodni do biegu na 10 km',
  ];

  const hubTabs: Array<{ id: CoachHubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'chat', label: 'Rozmowa i głos', icon: MessageSquare },
    { id: 'journal', label: 'Dziennik ćwiczeń', icon: BookOpen },
    { id: 'calendar', label: 'Kalendarium', icon: Calendar },
    { id: 'diet', label: 'Dieta i posiłki AI', icon: Utensils },
    { id: 'mk_express', label: 'MK Express (Plener)', icon: Truck },
  ];

  return (
    <div className="space-y-5">
      {/* AI Trener MK Hub Header & Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src="/src./assets/images/coach_avatar_portrait_1795883532523.jpg"
            alt="AI Trener"
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-full object-cover border-2 border-[#0F2E5C]/35 shrink-0"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0B162C]">AI Trener MK</h1>
            <p className="text-xs sm:text-sm text-[#5E6C82]">
              Dziennik ćwiczeń, kalendarium treningowe, konfiguracja diety AI oraz dostawy MK Express.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            const water = catalogProducts.find((p) => p.id === 'mk-water-outdoor-2pack');
            if (water) {
              setMkPrefillCart([
                {
                  productId: water.id,
                  name: water.name,
                  quantity: 1,
                  unitPricePln: water.pricePln,
                  category: water.category,
                },
              ]);
            }
            setActiveTab('mk_express');
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] transition-colors cursor-pointer shadow-xs shrink-0"
        >
          <Droplets className="w-4 h-4" />
          <span>Zamów wodę w plener (MK Express)</span>
        </button>
      </div>

      {/* MTC Segmented Hub Tabs */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-1.5 flex items-center gap-1 overflow-x-auto shadow-[0_2px_8px_rgba(11,22,44,0.03)]">
        {hubTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F2E5C] text-white shadow-xs'
                  : 'text-[#26344B] hover:bg-[#F2F4F8] hover:text-[#0B162C]'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[#0F2E5C]'}`} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Chat & Voice */}
      {activeTab === 'chat' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-white border border-[#C9D1DC] rounded-2xl shadow-[0_2px_10px_rgba(11,22,44,0.04)] flex flex-col h-[68vh] min-h-[500px] overflow-hidden">
            <div className="p-4 border-b border-[#D8DFE8] flex flex-wrap items-center justify-between gap-3 bg-white">
              <div>
                <h2 className="font-display text-base font-bold text-[#0B162C]">Konsultacja na żywo</h2>
                <p className="text-xs text-[#5E6C82]">
                  Poziom: {profile.sportLevel} · Tryb tekstowy i komendy głosowe (PL)
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTtsEnabled((v) => !v)}
                  title={ttsEnabled ? 'Wycisz odpowiedzi głosowe' : 'Włącz odpowiedzi głosowe'}
                  className="p-2.5 rounded-xl border border-[#B9C3D1] bg-white text-[#435166] hover:text-[#0B162C] hover:bg-[#F2F4F8] cursor-pointer"
                >
                  {ttsEnabled ? <Volume2 className="w-4 h-4 text-[#0F2E5C]" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={toggleVoiceListening}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    listening
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-white border border-[#B9C3D1] text-[#0B162C] hover:border-[#0F2E5C] hover:bg-[#E9EEF5]/60'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#0F2E5C]" />}
                  <span>{listening ? 'Nasłuchuję...' : 'Komenda głosowa'}</span>
                </button>
              </div>
            </div>

            {(voiceFeedback || micPermissionState === 'denied') && (
              <div className="px-5 py-2.5 bg-[#F2F4F8] border-b border-[#D8DFE8] text-xs text-[#091D3A] font-medium">
                {voiceFeedback}
              </div>
            )}

            {wearableSummary && (
              <div className="px-5 py-2 bg-[#E9EEF5] border-b border-[#B8C4D4] text-[11px] text-[#091D3A] font-medium flex items-center gap-2">
                <HeartPulse className="w-3.5 h-3.5 text-[#0F2E5C] shrink-0" />
                <span>
                  AI Trener uwzględnia bieżącą telemetrię wearable ({String(wearableSummary.deviceName)})
                  {wearableSummary.heartRateBpm ? ` · HR ${String(wearableSummary.heartRateBpm)} BPM` : ''}
                  {wearableSummary.recoveryScore !== null ? ` · Regeneracja ${String(wearableSummary.recoveryScore)}%` : ''}
                </span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F8F9FB]">
              {messages.length === 0 && (
                <div className="py-10 text-center space-y-3 max-w-md mx-auto">
                  <p className="text-sm text-[#0B162C] font-semibold">
                    Zapytaj AI Trenera o plan treningowy, technikę ćwiczeń, dietę, białko, wodę na trening plenerowy lub wydaj komendę głosową.
                  </p>
                  <p className="text-xs text-[#5E6C82]">
                    Przykładowe komendy: „rozpocznij trening”, „zamów wodę”, „zamów białko”, „zamów kanapkę”, „pokaż następne ćwiczenie”, „znajdź najbliższy punkt MK Express”.
                  </p>
                </div>
              )}

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#0F2E5C] text-white font-medium shadow-xs'
                        : 'bg-white border border-[#C9D1DC] text-[#0B162C] shadow-xs'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))}

              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl px-4 py-3 bg-white border border-[#C9D1DC] text-xs text-[#5E6C82]">
                    AI Trener analizuje dane i przygotowuje odpowiedź...
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
                  {error}
                </div>
              )}

              <div ref={scrollBottomRef} />
            </div>

            {pendingWorkout && (
              <div className="mx-5 my-2.5 p-3.5 rounded-xl bg-[#E9EEF5] border border-[#0F2E5C]/40 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#0F2E5C]">Propozycja nowego treningu od AI</p>
                  <p className="text-sm font-semibold text-[#0B162C]">
                    {pendingWorkout.title} ({pendingWorkout.durationMin} min · {pendingWorkout.exercises.length} ćwiczeń)
                  </p>
                </div>
                {workoutApplied ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
                    <CheckCircle2 className="w-4 h-4" />
                    Dodano do planu dnia
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={applySuggestedWorkout}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Zapisz w moim treningu</span>
                  </button>
                )}
              </div>
            )}

            {pendingRecs.length > 0 && (
              <div className="mx-5 mb-2.5 p-3.5 rounded-xl bg-[#EAF7EE] border border-[#BBF7D0] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#15803D]">
                    Zalecane produkty MK Express ({pendingRecs.length})
                  </p>
                  <p className="text-xs text-[#166534] truncate">
                    {pendingRecs
                      .map((r) => catalogProducts.find((p) => p.id === r.productId)?.name || r.productId)
                      .join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOrderRecommendedInHub(pendingRecs)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer shrink-0"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Zamów przez MK Express</span>
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="p-4 border-t border-[#D8DFE8] bg-white flex items-center gap-3"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Napisz do AI Trenera (np. dopasuj ćwiczenia lub dobierz białko i wodę)..."
                className="flex-1 rounded-xl bg-[#F8F9FB] border border-[#B9C3D1] px-4 py-3 text-sm text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:outline-none focus:border-[#0F2E5C]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex items-center justify-center p-3 rounded-xl bg-[#0F2E5C] text-white hover:bg-[#0A2144] disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                aria-label="Wyślij wiadomość"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

          <div className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)] space-y-3">
              <h2 className="font-display text-base font-bold text-[#0B162C]">Szybkie konsultacje</h2>
              <div className="space-y-2">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="w-full p-3 rounded-xl bg-[#F2F4F8] border border-[#D8DFE8] text-left text-xs text-[#26344B] font-medium hover:border-[#0F2E5C] hover:bg-[#E9EEF5]/60 hover:text-[#091D3A] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)] space-y-3">
              <h2 className="font-display text-base font-bold text-[#0B162C]">Obsługa głosowa (Hands-Free)</h2>
              <p className="text-xs text-[#5E6C82] leading-relaxed">
                Po udzieleniu uprawnień mikrofonu możesz sterować aplikacją w trakcie serii bez użycia klawiatury:
              </p>
              <ul className="space-y-1.5 text-xs text-[#26344B]">
                <li className="py-1.5 border-b border-[#D8DFE8]">„Rozpocznij trening” — uruchamia aktywną sesję</li>
                <li className="py-1.5 border-b border-[#D8DFE8]">„Pokaż następne ćwiczenie” — przełącza serię</li>
                <li className="py-1.5 border-b border-[#D8DFE8]">„Zamów wodę” — woda w plener MICROKROPELKA</li>
                <li className="py-1.5 border-b border-[#D8DFE8]">„Zamów białko” — shake / odżywka MK Express</li>
                <li className="py-1.5 border-b border-[#D8DFE8]">„Zamów kanapkę” — kanapki i przekąski proteinowe</li>
                <li className="py-1.5">„Znajdź najbliższy punkt MK Express” — punkty odbioru</li>
              </ul>
              <p className="text-[11px] text-[#5E6C82]">
                Status przeglądarki: {voiceSupported ? 'Web Speech API dostępne' : 'Brak wsparcia Web Speech API'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Dziennik ćwiczeń */}
      {activeTab === 'journal' && (
        <ExerciseJournalPanel
          profile={profile}
          workouts={workouts}
          activityLogs={activityLogs}
          onAskCoachAboutLog={(prompt) => sendMessage(prompt)}
        />
      )}

      {/* TAB 3: Kalendarium planowania treningów */}
      {activeTab === 'calendar' && (
        <TrainingCalendarPanel
          profile={profile}
          workouts={workouts}
          activityLogs={activityLogs}
          mealPlans={mealPlans}
          onAskCoachPlanDate={(prompt) => sendMessage(prompt)}
          onOpenOutdoorWaterOrder={() => setActiveTab('mk_express')}
        />
      )}

      {/* TAB 4: System dietetyczny AI */}
      {activeTab === 'diet' && (
        <AiDietConfiguratorPanel
          profile={profile}
          workouts={workouts}
          mealPlans={mealPlans}
          onOpenFullNutrition={onOpenFullNutrition}
        />
      )}

      {/* TAB 5: Zamówienia MK Express (woda w plenerze, białka, kanapki, przekąski) */}
      {activeTab === 'mk_express' && (
        <MkExpressCoachOrderPanel
          profile={profile}
          workouts={workouts}
          activityLogs={activityLogs}
          wearableSamples={wearableSamples}
          orders={orders}
          initialCart={mkPrefillCart}
          onConsumeInitialCart={() => setMkPrefillCart(undefined)}
        />
      )}
    </div>
  );
};
