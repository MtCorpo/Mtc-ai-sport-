import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Info,
  MapPin,
  Navigation,
  PackageCheck,
  ShoppingCart,
  XCircle,
} from 'lucide-react';
import {
  api,
  type DemandAnalyticsResponse,
  type EcosystemCatalogResponse,
  type MkExpressStatusResponse,
} from '../services/api';
import { cancelEcosystemOrder, saveEcosystemOrder } from '../services/firestoreService';
import type { CatalogProduct, DemandMetric, EcosystemOrder, OrderItem, UserProfile } from '../types';

type ExpressSubFilter = 'all' | 'outdoor' | 'hydration' | 'protein' | 'sandwich' | 'snack';

interface EcosystemViewProps {
  profile: UserProfile;
  orders: EcosystemOrder[];
  demandMetrics: DemandMetric[];
  initialTab: 'mk_express' | 'microkropelka' | 'marketplace' | 'logistics';
  prefillItems?: OrderItem[];
  onClearPrefill?: () => void;
}

export const EcosystemView: React.FC<EcosystemViewProps> = ({
  profile,
  orders,
  demandMetrics,
  initialTab,
  prefillItems,
  onClearPrefill,
}) => {
  const [tab, setTab] = useState<'mk_express' | 'microkropelka' | 'marketplace' | 'logistics'>(initialTab);
  const [expressFilter, setExpressFilter] = useState<ExpressSubFilter>('all');
  const [catalogData, setCatalogData] = useState<EcosystemCatalogResponse | null>(null);
  const [mkExpressStatus, setMkExpressStatus] = useState<MkExpressStatusResponse | null>(null);
  const [analyticsData, setAnalyticsData] = useState<DemandAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<OrderItem[]>(prefillItems || []);
  const [deliveryAddress, setDeliveryAddress] = useState(
    `${profile.privacySettings?.sosRegionLabel || 'Warszawa'}, ul. Sportowa 10`
  );
  const [outdoorLandmark, setOutdoorLandmark] = useState('');
  const [useOutdoorGps, setUseOutdoorGps] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsConsent, setGpsConsent] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (prefillItems && prefillItems.length > 0) {
      setCart(prefillItems);
      onClearPrefill?.();
    }
  }, [prefillItems]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const [cat, analytics, expressStat] = await Promise.all([
          api.getEcosystemCatalog(),
          api.getDemandAnalytics(),
          api.getMkExpressStatus().catch(() => null),
        ]);
        if (active) {
          setCatalogData(cat);
          setAnalyticsData(analytics);
          setMkExpressStatus(expressStat);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Nie udało się pobrać danych ekosystemu.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const addToCart = (product: CatalogProduct) => {
    setOrderNotice(null);
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) => (i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          quantity: 1,
          unitPricePln: product.pricePln,
          category: product.category,
        },
      ];
    });
  };

  const handleCaptureGps = () => {
    setError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Przeglądarka nie obsługuje geolokalizacji GPS.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setGpsCoords({ lat, lng });
        setUseOutdoorGps(true);
        setGpsConsent(true);
        const region = profile.privacySettings?.sosRegionLabel || 'Warszawa';
        setDeliveryAddress(`GPS ${lat}, ${lng} (${region})`);
        setLocatingGps(false);
      },
      () => {
        setError('Nie udało się pobrać pozycji GPS. Sprawdź uprawnienia przeglądarki lub wpisz adres ręcznie.');
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || !deliveryAddress.trim()) return;
    setSubmittingOrder(true);
    setError(null);
    setOrderNotice(null);

    const provider: EcosystemOrder['provider'] =
      tab === 'microkropelka' ? 'microkropelka' : tab === 'marketplace' ? 'marketplace' : 'mk_express';
    const region = profile.privacySettings?.sosRegionLabel || 'Warszawa Centrum';

    try {
      if (provider === 'mk_express' && (useOutdoorGps || outdoorLandmark.trim())) {
        const attachGps = Boolean(useOutdoorGps && gpsConsent && gpsCoords);
        const res = await api.submitMkExpressOutdoorOrder({
          items: cart,
          deliveryMode: attachGps ? 'outdoor_gps' : 'address',
          deliveryAddress: deliveryAddress.trim(),
          landmark: outdoorLandmark.trim() || undefined,
          region,
          gpsConsent: attachGps,
          gps: attachGps ? gpsCoords : null,
          workoutContext: attachGps ? 'plener' : 'regeneracja',
        });
        const formattedAddr = `[${res.dispatchId}] ${deliveryAddress.trim()}${outdoorLandmark.trim() ? ` (${outdoorLandmark.trim()})` : ''}`.slice(0, 198);
        await saveEcosystemOrder(
          profile.uid,
          {
            provider: 'mk_express',
            items: cart,
            totalPln: res.totalPln,
            deliveryAddress: formattedAddr,
            status: res.status,
            mode: res.mode,
          },
          region
        );
        setCart([]);
        setOrderNotice(`${res.message} (ID: ${res.dispatchId}, ETA ~${res.estimatedMinutes} min)`);
      } else {
        const res = await api.submitEcosystemOrder({
          provider,
          items: cart,
          deliveryAddress: deliveryAddress.trim(),
          region,
        });
        const formattedAddr = (res.dispatchId ? `[${res.dispatchId}] ${deliveryAddress.trim()}` : deliveryAddress.trim()).slice(0, 198);
        await saveEcosystemOrder(
          profile.uid,
          {
            provider,
            items: cart,
            totalPln: res.totalPln,
            deliveryAddress: formattedAddr,
            status: res.status,
            mode: res.mode,
          },
          region
        );
        setCart([]);
        setOrderNotice(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd składania zamówienia.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const cartTotal = cart.reduce((acc, item) => acc + item.quantity * item.unitPricePln, 0);
  const filteredProducts = (catalogData?.products || []).filter((p) => {
    if (tab === 'microkropelka') return p.provider === 'microkropelka';
    if (tab === 'marketplace') return p.provider === 'marketplace' || p.category === 'akcesoria' || p.category === 'sprzet';
    if (tab === 'mk_express') {
      const inExpress = p.provider === 'mk_express' || p.provider === 'microkropelka';
      if (!inExpress) return false;
      if (expressFilter === 'all') return true;
      if (expressFilter === 'outdoor') return Boolean(p.outdoorReady);
      if (expressFilter === 'hydration') return p.subCategory === 'woda_plener' || p.subCategory === 'izotonik' || p.category === 'woda';
      if (expressFilter === 'protein') return p.subCategory === 'bialko' || p.subCategory === 'odzywka';
      if (expressFilter === 'sandwich') return p.subCategory === 'kanapka';
      if (expressFilter === 'snack') return p.subCategory === 'przekaska' || p.subCategory === 'zestaw';
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B162C]">Ekosystem MICROTECHCORPO</h1>
          <p className="text-sm text-[#5E6C82]">
            MICROKROPELKA, dostawy ekspresowe MK Express, Marketplace oraz zanonimizowana logistyka zapotrzebowania.
          </p>
        </div>

        <div className="inline-flex flex-wrap p-1 rounded-xl bg-white border border-[#C9D1DC] gap-1 shadow-[0_2px_8px_rgba(11,22,44,0.03)]">
          {[
            { id: 'mk_express', label: 'MK Express' },
            { id: 'microkropelka', label: 'MICROKROPELKA' },
            { id: 'marketplace', label: 'Marketplace' },
            { id: 'logistics', label: 'Logistyka i popyt' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                tab === t.id
                  ? 'bg-[#0F2E5C] text-white'
                  : 'text-[#435166] hover:text-[#0B162C] hover:bg-[#F2F4F8]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Explicit Demo / Live Mode Transparency Banner */}
      {catalogData && catalogData.mode === 'demo' && (
        <div className="bg-[#E9EEF5] border border-[#B8C4D4] rounded-2xl p-4 flex items-start gap-3 text-xs text-[#091D3A]">
          <Info className="w-4 h-4 text-[#0F2E5C] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#0B162C]">Tryb demonstracyjny integracji API</p>
            <p className="text-[#26344B] mt-0.5">{catalogData.demoNotice}</p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}
      {orderNotice && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#EAF7EE] px-4 py-3 text-sm text-[#166534] font-medium">
          {orderNotice}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-8 text-sm text-[#5E6C82] shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          Ładowanie modułów MICROTECHCORPO...
        </div>
      ) : tab === 'logistics' ? (
        <div className="space-y-6">
          <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 flex items-start gap-3 text-xs text-[#26344B] shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
            <BarChart3 className="w-5 h-5 text-[#0F2E5C] shrink-0" />
            <div>
              <p className="font-semibold text-[#0B162C]">Ochrona prywatności danych zdrowotnych i treningowych</p>
              <p className="text-[#5E6C82] mt-0.5">{analyticsData?.privacyGuarantee}</p>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
              <h2 className="font-display text-lg font-bold text-[#0B162C]">
                Obszary dostaw i planowanie obsługi kurierskiej (7 dni)
              </h2>
              <div className="divide-y divide-[#D8DFE8] border-t border-[#D8DFE8]">
                {(analyticsData?.regionalForecast || []).map((row) => (
                  <div key={row.region} className="py-3.5 grid grid-cols-12 gap-2 items-center text-xs">
                    <span className="col-span-4 font-semibold text-[#0B162C]">{row.region}</span>
                    <span className="col-span-3 font-mono tabular-nums text-[#26344B]">
                      {row.waterLiters7d} L wody
                    </span>
                    <span className="col-span-3 font-mono tabular-nums text-[#5E6C82]">
                      {row.expressOrders7d} zleceń · {row.recommendedCouriers} kurierów
                    </span>
                    <span className="col-span-2 text-right font-mono tabular-nums font-semibold text-[#15803D]">
                      +{row.trendPct}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
              <h2 className="font-display text-lg font-bold text-[#0B162C]">
                Popularność kategorii i prognoza popytu
              </h2>
              <div className="space-y-4">
                {(analyticsData?.topCategories || []).map((cat) => (
                  <div key={cat.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#26344B] font-medium">{cat.category}</span>
                      <span className="font-mono tabular-nums font-semibold text-[#091D3A]">
                        {cat.sharePct}% (+{cat.projectedGrowthPct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#E6EAF0] overflow-hidden border border-[#C9D1DC]">
                      <div
                        className="h-full bg-gradient-to-r from-[#091D3A] to-[#2A528A]"
                        style={{ width: `${cat.sharePct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {demandMetrics.length > 0 && (
                <div className="pt-4 border-t border-[#D8DFE8] space-y-2">
                  <p className="text-xs font-semibold text-[#0B162C]">
                    Zagregowane zapotrzebowanie z bieżących zamówień
                  </p>
                  {demandMetrics.slice(0, 5).map((m) => (
                    <div key={m.id} className="flex items-center justify-between text-xs text-[#5E6C82]">
                      <span className="truncate pr-2">
                        {m.productName} ({m.region})
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#0B162C]">{m.totalUnits} szt</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Catalog + Distribution Points (MTC Marketplace Card Aesthetic) */}
          <div className="lg:col-span-8 space-y-5">
            {tab === 'mk_express' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Wszystkie' },
                      { id: 'outdoor', label: 'Gotowe w plener' },
                      { id: 'hydration', label: 'Woda i izotoniki' },
                      { id: 'protein', label: 'Proteiny i odżywki' },
                      { id: 'sandwich', label: 'Kanapki sportowe' },
                      { id: 'snack', label: 'Przekąski proteinowe' },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setExpressFilter(chip.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        expressFilter === chip.id
                          ? 'bg-[#0F2E5C] text-white border-[#0F2E5C]'
                          : 'bg-white text-[#26344B] border-[#C9D1DC] hover:border-[#0F2E5C] hover:text-[#091D3A]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                {mkExpressStatus && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                      mkExpressStatus.mode === 'live'
                        ? 'bg-[#EAF7EE] border-[#BBF7D0] text-[#15803D]'
                        : 'bg-[#F2F4F8] border-[#C9D1DC] text-[#435166]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0F2E5C]" />
                    <span>
                      API MK Express {mkExpressStatus.apiVersion}:{' '}
                      {mkExpressStatus.mode === 'live' ? 'Połączone (LIVE)' : 'Tryb Demo'}
                    </span>
                  </span>
                )}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              {filteredProducts.map((product) => (
                <div
                  key={product.id}
                  className="bg-white border border-[#C9D1DC] rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_2px_10px_rgba(11,22,44,0.04)] hover:border-[#B8C4D4] transition-colors"
                >
                  <div>
                    {product.imageUrl && (
                      <div className="relative h-44 bg-[#F2F4F8] overflow-hidden border-b border-[#D8DFE8]">
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#EAF7EE] text-[#15803D] border border-[#BBF7D0] shadow-xs">
                          {product.deliveryEta}
                        </span>
                      </div>
                    )}
                    <div className="p-5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0F2E5C]">
                          {product.provider === 'microkropelka'
                            ? 'MICROKROPELKA'
                            : product.provider === 'mk_express'
                              ? 'MK EXPRESS'
                              : 'MARKETPLACE'}
                        </p>
                        {product.outdoorReady && (
                          <span className="text-[10px] font-semibold text-[#091D3A] bg-[#E9EEF5] border border-[#B8C4D4] px-2 py-0.5 rounded-md">
                            Dostawa w plener
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-base font-bold text-[#0B162C]">{product.name}</h3>
                      <p className="text-xs text-[#5E6C82]">{product.subtitle}</p>
                      {(product.proteinG || product.calories || product.volumeMl) && (
                        <p className="text-[11px] font-mono tabular-nums text-[#26344B] pt-0.5">
                          {[
                            product.proteinG ? `Białko ${product.proteinG}g` : null,
                            product.calories ? `${product.calories} kcal` : null,
                            product.volumeMl ? `${product.volumeMl} ml` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="px-5 pb-5 space-y-3">
                    <div className="flex items-baseline justify-between">
                      <span className="font-mono tabular-nums text-base font-bold text-[#0B162C]">
                        {product.pricePln.toFixed(2)} zł
                      </span>
                      {!product.imageUrl && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#EAF7EE] text-[#15803D] border border-[#BBF7D0]">
                          {product.deliveryEta}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => addToCart(product)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] transition-colors cursor-pointer"
                    >
                      Dodaj do koszyka
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Distribution Points */}
            {(tab === 'microkropelka' || tab === 'mk_express') && (
              <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-5 h-5 text-[#0F2E5C]" />
                  <h2 className="font-display text-lg font-bold text-[#0B162C]">
                    Punkty dystrybucji MICROKROPELKA i odbiory MK Express
                  </h2>
                </div>
                <div className="divide-y divide-[#D8DFE8] border-t border-[#D8DFE8]">
                  {(catalogData?.distributionPoints || []).map((pt) => (
                    <div key={pt.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#0B162C]">{pt.name}</p>
                        <p className="text-xs text-[#5E6C82]">
                          {pt.address} · Godziny: {pt.hours}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-[#EAF7EE] border border-[#BBF7D0] text-xs text-[#15803D] font-semibold">
                        {pt.waterStockStatus}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Cart & Orders */}
          <div className="lg:col-span-4 space-y-5">
            <form
              onSubmit={handleSubmitOrder}
              className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-[#0F2E5C]" />
                  <h2 className="font-display text-base font-bold text-[#0B162C]">Koszyk zamówienia</h2>
                </div>
                <span className="text-xs font-mono tabular-nums font-semibold text-[#5E6C82]">
                  {cart.length} poz.
                </span>
              </div>

              {cart.length > 0 ? (
                <div className="divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8]">
                  {cart.map((item) => (
                    <div key={item.productId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-[#0B162C] truncate">{item.name}</p>
                        <p className="text-[#5E6C82] font-mono tabular-nums">
                          {item.quantity} × {item.unitPricePln.toFixed(2)} zł
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((i) => i.productId !== item.productId))}
                        className="p-1 text-[#8B97AA] hover:text-[#DC2626] cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#5E6C82] py-3">Koszyk jest pusty — wybierz produkty z katalogu.</p>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#435166]">Adres dostawy / punkt odbioru</span>
                  {tab === 'mk_express' && (
                    <button
                      type="button"
                      disabled={locatingGps}
                      onClick={handleCaptureGps}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F2E5C] hover:text-[#091D3A] cursor-pointer"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>{locatingGps ? 'Lokalizuję...' : 'Pobierz GPS (plener)'}</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                />
                {tab === 'mk_express' && (
                  <>
                    <input
                      type="text"
                      value={outdoorLandmark}
                      onChange={(e) => setOutdoorLandmark(e.target.value)}
                      placeholder="Punkt orientacyjny dla kuriera (opcjonalnie)"
                      maxLength={120}
                      className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                    />
                    {gpsCoords && (
                      <label className="flex items-start gap-2 text-[11px] text-[#435166] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={gpsConsent && useOutdoorGps}
                          onChange={(e) => {
                            setGpsConsent(e.target.checked);
                            setUseOutdoorGps(e.target.checked);
                          }}
                          className="accent-[#0F2E5C] mt-0.5"
                        />
                        <span>
                          Dołącz GPS ({gpsCoords.lat}, {gpsCoords.lng}) do zlecenia MK Express (bez danych zdrowotnych).
                        </span>
                      </label>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center justify-between text-sm font-bold">
                <span className="text-[#26344B]">Razem:</span>
                <span className="font-mono tabular-nums text-[#091D3A]">{cartTotal.toFixed(2)} zł</span>
              </div>

              <button
                type="submit"
                disabled={submittingOrder || cart.length === 0}
                className="w-full py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] disabled:opacity-50 cursor-pointer"
              >
                {submittingOrder ? 'Przetwarzanie...' : 'Złóż zamówienie (tryb demo / API)'}
              </button>
            </form>

            {/* User Orders History */}
            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-[#0F2E5C]" />
                <h2 className="font-display text-base font-bold text-[#0B162C]">
                  Twoje zamówienia ({orders.length})
                </h2>
              </div>
              {orders.length > 0 ? (
                <div className="divide-y divide-[#D8DFE8]">
                  {orders.slice(0, 6).map((ord) => (
                    <div key={ord.id} className="py-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B162C]">
                          {ord.provider.toUpperCase()} · {ord.totalPln.toFixed(2)} zł
                        </span>
                        <span className="text-[#0F2E5C] font-semibold">
                          {ord.status === 'demo_submitted'
                            ? 'Zapisane (Demo)'
                            : ord.status === 'live_submitted'
                              ? 'Wysłane do API'
                              : ord.status === 'cancelled'
                                ? 'Anulowane'
                                : 'Dostarczone'}
                        </span>
                      </div>
                      <p className="text-[#5E6C82] truncate">{ord.deliveryAddress}</p>
                      {(ord.status === 'demo_submitted' || ord.status === 'live_submitted') && (
                        <button
                          type="button"
                          onClick={() => cancelEcosystemOrder(profile.uid, ord.id)}
                          className="text-[#DC2626] font-medium hover:underline cursor-pointer"
                        >
                          Anuluj zamówienie
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#5E6C82]">Brak historii zamówień.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
