import React, { useState } from 'react';
import {
  AlertTriangle,
  MapPin,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Users,
  Watch,
  XCircle,
} from 'lucide-react';
import {
  createSosAlert,
  syncSosResponderOptIn,
  updateSosAlertStatus,
  upsertUserProfile,
} from '../services/firestoreService';
import type { SosAlert, SosIncidentType, SosResponder, UserProfile } from '../types';

interface SosViewProps {
  profile: UserProfile;
  optInResponders: SosResponder[];
  activeAlerts: SosAlert[];
  sosNotice?: string;
}

const INCIDENT_LABELS: Record<SosIncidentType, string> = {
  kontuzja: 'Kontuzja mięśniowa / stawowa',
  upadek: 'Upadek podczas treningu',
  skrecenie_kostki: 'Skręcenie kostki / uraz stopy',
  pogorszenie_samopoczucia: 'Nagłe pogorszenie samopoczucia',
  potrzeba_pomocy: 'Potrzeba wsparcia / bezpieczny powrót',
};

export const SosView: React.FC<SosViewProps> = ({
  profile,
  optInResponders,
  activeAlerts,
  sosNotice,
}) => {
  const [incidentType, setIncidentType] = useState<SosIncidentType>('kontuzja');
  const [description, setDescription] = useState('');
  const [locationConsent, setLocationConsent] = useState(
    Boolean(profile.privacySettings?.shareSosLocation)
  );
  const [geoLocationText, setGeoLocationText] = useState<string>('');
  const [geoError, setGeoError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const isResponderOptedIn = Boolean(profile.privacySettings?.receiveNearbySos);
  const regionLabel = profile.privacySettings?.sosRegionLabel || 'Warszawa Centrum';
  const myActiveAlert = activeAlerts.find((a) => a.userId === profile.uid && a.status === 'active');

  const requestLocationWithConsent = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Twoja przeglądarka nie obsługuje geolokalizacji.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Privacy-preserving coarse coordinates (~1 km precision) + region label
        const lat = pos.coords.latitude.toFixed(2);
        const lon = pos.coords.longitude.toFixed(2);
        setGeoLocationText(`${regionLabel} (ok. ${lat}, ${lon})`);
      },
      () => {
        setGeoError('Brak zgody przeglądarki na lokalizację — alert zostanie wysłany bez współrzędnych.');
        setLocationConsent(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleToggleLocationConsent = async (next: boolean) => {
    setLocationConsent(next);
    if (next) {
      requestLocationWithConsent();
    } else {
      setGeoLocationText('');
      setGeoError(null);
    }
    await upsertUserProfile(
      profile.uid,
      profile.email,
      {
        privacySettings: {
          shareSosLocation: next,
          receiveNearbySos: Boolean(profile.privacySettings?.receiveNearbySos),
          sosRegionLabel: regionLabel,
          shareAggregateDemand: profile.privacySettings?.shareAggregateDemand ?? true,
        },
      },
      false
    );
  };

  const handleToggleResponderOptIn = async (nextOptIn: boolean) => {
    await upsertUserProfile(
      profile.uid,
      profile.email,
      {
        privacySettings: {
          shareSosLocation: locationConsent,
          receiveNearbySos: nextOptIn,
          sosRegionLabel: regionLabel,
          shareAggregateDemand: profile.privacySettings?.shareAggregateDemand ?? true,
        },
      },
      false
    );
    await syncSosResponderOptIn(profile.uid, profile.displayName, regionLabel, nextOptIn);
  };

  const handleSendSos = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await createSosAlert(profile.uid, {
        reporterName: profile.displayName,
        incidentType,
        description: description.trim(),
        locationConsentGranted: locationConsent,
        ...(locationConsent && geoLocationText ? { approximateLocation: geoLocationText } : {}),
        notifiedRespondersCount: optInResponders.filter((r) => r.userId !== profile.uid).length,
      });
      setDescription('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Critical 112 Legal & Medical Disclaimer */}
      <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[#991B1B] font-bold text-sm">
            <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0" />
            <span>Ważna informacja: Moduł SOS Sportu NIE zastępuje numeru alarmowego 112</span>
          </div>
          <p className="text-xs text-[#7F1D1D] leading-relaxed max-w-2xl">
            W sytuacji zagrożenia życia, utraty przytomności, bólu w klatce piersiowej lub ciężkiego urazu natychmiast wezwij służby ratunkowe pod numerem 112.
            {sosNotice ? ` ${sosNotice}` : ''}
          </p>
        </div>
        <a
          href="tel:112"
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#DC2626] text-white font-bold text-sm hover:bg-[#B91C1C] transition-colors whitespace-nowrap shrink-0 shadow-xs"
        >
          <PhoneCall className="w-4 h-4" />
          <span>Zadzwoń 112</span>
        </a>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* SOS Trigger Form */}
        <div className="lg:col-span-7 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-[#DC2626]" />
            <h1 className="font-display text-xl font-bold text-[#0B162C]">Zgłoś zdarzenie SOS Sportu</h1>
          </div>

          {myActiveAlert ? (
            <div className="p-5 rounded-2xl bg-[#FEF2F2] border-2 border-[#DC2626]/50 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#DC2626]">Aktywny alert SOS</p>
                  <h2 className="text-lg font-bold text-[#0B162C]">
                    {INCIDENT_LABELS[myActiveAlert.incidentType]}
                  </h2>
                </div>
                <span className="text-xs font-mono font-semibold text-[#7F1D1D]">
                  Powiadomiono ochotników: {myActiveAlert.notifiedRespondersCount}
                </span>
              </div>
              {myActiveAlert.sourceDevice && (
                <p className="text-xs text-[#091D3A] font-medium inline-flex items-center gap-1.5">
                  <Watch className="w-3.5 h-3.5 text-[#0F2E5C]" />
                  Wyzwolono z urządzenia: {myActiveAlert.sourceDevice}
                </p>
              )}
              {myActiveAlert.description && (
                <p className="text-sm text-[#26344B]">{myActiveAlert.description}</p>
              )}
              {myActiveAlert.locationConsentGranted && myActiveAlert.approximateLocation && (
                <p className="text-xs text-[#26344B] inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0F2E5C]" />
                  Udostępniona przybliżona lokalizacja: {myActiveAlert.approximateLocation}
                </p>
              )}
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => updateSosAlertStatus(myActiveAlert.id, 'cancelled')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#C9D1DC] text-[#0B162C] text-xs font-semibold hover:bg-[#F2F4F8] cursor-pointer"
                >
                  <XCircle className="w-4 h-4 text-[#5E6C82]" />
                  <span>Anuluj alarm</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateSosAlertStatus(myActiveAlert.id, 'resolved')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Oznacz jako bezpieczny / zakończony</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSendSos} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#26344B]">Rodzaj zdarzenia</span>
                <select
                  value={incidentType}
                  onChange={(e) => setIncidentType(e.target.value as SosIncidentType)}
                  className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                >
                  {(Object.keys(INCIDENT_LABELS) as SosIncidentType[]).map((k) => (
                    <option key={k} value={k}>
                      {INCIDENT_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#26344B]">Opis zdarzenia i potrzebnego wsparcia</span>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Opisz krótko sytuację (np. skręcona kostka na ścieżce przy parku, potrzebuję transportu lub lodu)..."
                  className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
                />
              </label>

              <div className="p-4 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] space-y-2">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={locationConsent}
                    onChange={(e) => handleToggleLocationConsent(e.target.checked)}
                    className="mt-1 accent-[#0F2E5C]"
                  />
                  <div>
                    <span className="text-sm font-semibold text-[#0B162C] block">
                      Wyrażam wyraźną zgodę na udostępnienie przybliżonej lokalizacji w tym alercie
                    </span>
                    <span className="text-xs text-[#5E6C82]">
                      Bez Twojej zgody lokalizacja nigdy nie jest pobierana ani wysyłana. Możesz wyłączyć udostępnianie w każdej chwili.
                    </span>
                  </div>
                </label>
                {geoLocationText && (
                  <p className="text-xs text-[#15803D] font-mono font-semibold">
                    Przybliżona lokalizacja gotowa: {geoLocationText}
                  </p>
                )}
                {geoError && <p className="text-xs text-[#B45309] font-medium">{geoError}</p>}
              </div>

              <button
                type="submit"
                disabled={sending}
                className="w-full py-3.5 rounded-xl bg-[#DC2626] text-white font-bold text-sm hover:bg-[#B91C1C] transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
              >
                {sending ? 'Wysyłanie powiadomienia...' : 'Wyślij powiadomienie SOS do ochotników MK AI SPORT'}
              </button>
            </form>
          )}
        </div>

        {/* Right: Opt-in Responders & Active Nearby Alerts */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
            <h2 className="font-display text-base font-bold text-[#0B162C]">Twoja zgoda na pomoc innym</h2>
            <p className="text-xs text-[#5E6C82] leading-relaxed">
              Powiadomienia SOS trafiają wyłącznie do użytkowników, którzy dobrowolnie włączyli tę funkcję w swoim profilu.
            </p>
            <label className="flex items-center justify-between p-3 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] cursor-pointer">
              <span className="text-xs font-medium text-[#0B162C]">
                Odbieraj dobrowolne alerty SOS z obszaru ({regionLabel})
              </span>
              <input
                type="checkbox"
                checked={isResponderOptedIn}
                onChange={(e) => handleToggleResponderOptIn(e.target.checked)}
                className="accent-[#0F2E5C] w-4 h-4"
              />
            </label>
          </div>

          <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0F2E5C]" />
                <h2 className="font-display text-base font-bold text-[#0B162C]">
                  Aktywni ochotnicy ({optInResponders.length})
                </h2>
              </div>
            </div>
            {optInResponders.length > 0 ? (
              <div className="divide-y divide-[#D8DFE8]">
                {optInResponders.map((resp) => (
                  <div key={resp.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-[#0B162C] font-semibold">{resp.displayName}</span>
                    <span className="text-[#5E6C82]">{resp.regionLabel}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#5E6C82]">
                Brak aktywnych ochotników w rejestrze — możesz zapisać się jako pierwszy powyżej.
              </p>
            )}
          </div>

          {activeAlerts.filter((a) => a.userId !== profile.uid).length > 0 && (
            <div className="bg-white border-2 border-[#0F2E5C]/50 rounded-2xl p-5 space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
              <h2 className="font-display text-base font-bold text-[#091D3A]">Aktywne zgłoszenia w społeczności</h2>
              <div className="space-y-2.5">
                {activeAlerts
                  .filter((a) => a.userId !== profile.uid)
                  .map((a) => (
                    <div key={a.id} className="p-3 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] space-y-1">
                      <p className="text-xs font-semibold text-[#0B162C]">
                        {a.reporterName} — {INCIDENT_LABELS[a.incidentType]}
                      </p>
                      {a.sourceDevice && (
                        <p className="text-[11px] font-medium text-[#091D3A]">Źródło: {a.sourceDevice}</p>
                      )}
                      {a.description && <p className="text-xs text-[#435166]">{a.description}</p>}
                      {a.locationConsentGranted && a.approximateLocation && (
                        <p className="text-[11px] font-medium text-[#0F2E5C]">
                          Lokalizacja: {a.approximateLocation}
                        </p>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
