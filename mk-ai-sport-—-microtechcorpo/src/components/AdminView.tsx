import React, { useEffect, useState } from 'react';
import { Activity, AlertOctagon, Monitor, Settings, Shield, Smartphone, Tablet, Users, Watch } from 'lucide-react';
import { api, type EcosystemCatalogResponse, type WearableProviderStatusResponse } from '../services/api';
import {
  saveSystemConfig,
  setUserAdminRole,
  subscribeAdminErrorLogs,
  subscribeAdminUsers,
} from '../services/firestoreService';
import type { DevicePreviewMode, ErrorLog, ResolvedViewportMode, SystemConfig, UserProfile } from '../types';

interface AdminViewProps {
  profile: UserProfile;
  systemConfig: SystemConfig | null;
  devicePreviewMode: DevicePreviewMode;
  resolvedViewport: ResolvedViewportMode;
  onChangeDevicePreviewMode: (mode: DevicePreviewMode) => void;
}

const DEFAULT_MODULES: Record<string, boolean> = {
  training: true,
  coach: true,
  nutrition: true,
  pantry: true,
  shopping: true,
  youtube: true,
  devices: true,
  sos: true,
  mk_express: true,
  marketplace: true,
};

export const AdminView: React.FC<AdminViewProps> = ({
  profile,
  systemConfig,
  devicePreviewMode,
  resolvedViewport,
  onChangeDevicePreviewMode,
}) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [errorLogs, setErrorLogs] = useState<ErrorLog[]>([]);
  const [integrations, setIntegrations] = useState<EcosystemCatalogResponse['integrations'] | null>(null);
  const [wearableProviders, setWearableProviders] = useState<WearableProviderStatusResponse['providers']>([]);
  const [modulesState, setModulesState] = useState<Record<string, boolean>>(
    systemConfig?.modulesEnabled || DEFAULT_MODULES
  );
  const [announcement, setAnnouncement] = useState(systemConfig?.announcement || '');
  const [sosNotice, setSosNotice] = useState(systemConfig?.sosNotice || '');
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    if (systemConfig) {
      setModulesState({ ...DEFAULT_MODULES, ...systemConfig.modulesEnabled });
      setAnnouncement(systemConfig.announcement || '');
      setSosNotice(systemConfig.sosNotice || '');
    }
  }, [systemConfig]);

  useEffect(() => {
    if (profile.role !== 'admin') return;
    const unsubUsers = subscribeAdminUsers(setUsers);
    const unsubLogs = subscribeAdminErrorLogs(setErrorLogs);
    api
      .getEcosystemStatus()
      .then(setIntegrations)
      .catch(() => setIntegrations(null));
    api
      .getWearableProvidersStatus()
      .then((res) => setWearableProviders(res.providers))
      .catch(() => setWearableProviders([]));
    return () => {
      unsubUsers();
      unsubLogs();
    };
  }, [profile.role]);

  if (profile.role !== 'admin') {
    return (
      <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-8 text-center space-y-2">
        <Shield className="w-8 h-8 text-[#DC2626] mx-auto" />
        <h1 className="font-display text-lg font-bold text-[#0B162C]">Brak uprawnień administratora</h1>
        <p className="text-sm text-[#7F1D1D]">Dostęp do tego panelu jest chroniony rolą RBAC w bazie Firestore.</p>
      </div>
    );
  }

  const handleSaveSystemConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await saveSystemConfig(profile.uid, {
        modulesEnabled: modulesState,
        announcement: announcement.trim(),
        sosNotice: sosNotice.trim(),
        updatedBy: profile.uid,
      });
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-[#0F2E5C] uppercase tracking-wider">
          RBAC · Panel Systemowy MICROTECHCORPO
        </p>
        <h1 className="font-display text-2xl font-bold text-[#0B162C]">Panel Administratora MK AI SPORT</h1>
      </div>

      {/* Responsive Device Interface Preview Switcher */}
      <div className="bg-white border border-[#B8C4D4] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#0F2E5C] uppercase tracking-wider">Responsive Device Interface</p>
            <h2 className="font-display text-lg font-bold text-[#0B162C]">
              Przełącznik widoku i ergonomii urządzenia
            </h2>
            <p className="text-xs text-[#5E6C82] mt-0.5">
              Aktywny tryb układu: <strong className="text-[#091D3A]">{resolvedViewport.toUpperCase()}</strong> (
              {devicePreviewMode === 'auto' ? 'automatyczny z szerokości ekranu' : 'wymuszony podgląd'}).
            </p>
          </div>

          <div className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC]">
            {[
              { id: 'auto' as DevicePreviewMode, label: 'AUTO', icon: Monitor },
              { id: 'smartphone' as DevicePreviewMode, label: 'SMARTFON', icon: Smartphone },
              { id: 'tablet' as DevicePreviewMode, label: 'TABLET', icon: Tablet },
              { id: 'desktop' as DevicePreviewMode, label: 'KOMPUTER', icon: Monitor },
            ].map((btn) => {
              const Icon = btn.icon;
              const active = devicePreviewMode === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => onChangeDevicePreviewMode(btn.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F2E5C] text-white'
                      : 'text-[#435166] hover:text-[#0B162C] hover:bg-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Usage Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Zarejestrowani użytkownicy</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B162C] mt-1">{users.length}</p>
        </div>
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Aktywne moduły</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F2E5C] mt-1">
            {Object.values(modulesState).filter(Boolean).length} / {Object.keys(modulesState).length}
          </p>
        </div>
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Zarejestrowane błędy</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B162C] mt-1">{errorLogs.length}</p>
        </div>
        <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <p className="text-xs text-[#5E6C82]">Gemini AI Server</p>
          <p className="text-sm font-semibold text-[#0B162C] mt-2">
            {integrations?.geminiConfigured ? 'Skonfigurowane' : 'Brak klucza GEMINI_API_KEY'}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Modules & Notifications Config */}
        <form
          onSubmit={handleSaveSystemConfig}
          className="lg:col-span-6 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
        >
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-[#0F2E5C]" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">Konfiguracja modułów i komunikatów</h2>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {Object.keys(modulesState).map((modKey) => (
              <label
                key={modKey}
                className="flex items-center justify-between p-2.5 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] text-xs cursor-pointer"
              >
                <span className="text-[#0B162C] font-medium capitalize">{modKey.replace('_', ' ')}</span>
                <input
                  type="checkbox"
                  checked={Boolean(modulesState[modKey])}
                  onChange={(e) => setModulesState((prev) => ({ ...prev, [modKey]: e.target.checked }))}
                  className="accent-[#0F2E5C]"
                />
              </label>
            ))}
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#435166]">Globalne ogłoszenie / treść informacyjna</span>
            <input
              type="text"
              maxLength={400}
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              placeholder="np. Nowe punkty odbioru wody MICROKROPELKA otwarte!"
              className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#435166]">Dodatkowa uwaga powiadomień SOS</span>
            <input
              type="text"
              maxLength={400}
              value={sosNotice}
              onChange={(e) => setSosNotice(e.target.value)}
              className="w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] focus:bg-white focus:border-[#0F2E5C] focus:outline-none"
            />
          </label>

          <button
            type="submit"
            disabled={savingConfig}
            className="px-5 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] cursor-pointer"
          >
            {savingConfig ? 'Zapisywanie...' : 'Zapisz konfigurację platformy'}
          </button>
        </form>

        {/* Integrations Status */}
        <div className="lg:col-span-6 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
          <div className="flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-[#0F2E5C]" />
            <h2 className="font-display text-lg font-bold text-[#0B162C]">
              Integracje MICROTECHCORPO & Wearables
            </h2>
          </div>

          <div className="divide-y divide-[#D8DFE8] border-t border-b border-[#D8DFE8]">
            {integrations &&
              [integrations.microkropelka, integrations.mkExpress, integrations.marketplace].map((item) => (
                <div key={item.label} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="text-[#0B162C] font-medium">{item.label}</span>
                  <span className={item.configured ? 'text-[#15803D] font-semibold' : 'text-[#091D3A] font-semibold'}>
                    {item.configured ? 'Połączono (Live API)' : 'Tryb demonstracyjny'}
                  </span>
                </div>
              ))}
            <div className="py-2.5 flex items-center justify-between gap-3 text-xs">
              <span className="text-[#0B162C] font-medium inline-flex items-center gap-1.5">
                <Watch className="w-3.5 h-3.5 text-[#0F2E5C] shrink-0" />
                Smartwatch / Smartband (Skaner QR + Bluetooth BLE)
              </span>
              <span className="text-[#15803D] font-semibold shrink-0">Aktywne</span>
            </div>
            {wearableProviders.map((wp) => (
              <div key={wp.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <span className="text-[#26344B] font-medium inline-flex items-center gap-1.5">
                  <Watch className="w-3.5 h-3.5 text-[#5E6C82] shrink-0" />
                  {wp.name}
                </span>
                <span className={wp.configured ? 'text-[#15803D] font-semibold shrink-0' : 'text-[#5E6C82] shrink-0'}>
                  {wp.configured ? 'Gotowe' : 'QR / Bluetooth BLE'}
                </span>
              </div>
            ))}
          </div>

          {/* Error Logs */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 text-[#0F2E5C]" />
              <h3 className="text-sm font-bold text-[#0B162C]">Kontrola błędów ({errorLogs.length})</h3>
            </div>
            {errorLogs.length > 0 ? (
              <div className="max-h-40 overflow-y-auto divide-y divide-[#D8DFE8]">
                {errorLogs.slice(0, 10).map((log) => (
                  <div key={log.id} className="py-2 text-xs">
                    <p className="text-[#0B162C] font-medium">
                      [{log.module}] {log.message}
                    </p>
                    <p className="text-[#5E6C82]">
                      Użytkownik: {log.userId} · Poziom: {log.severity}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#5E6C82]">Brak zarejestrowanych błędów systemowych.</p>
            )}
          </div>
        </div>
      </div>

      {/* Users & RBAC Table */}
      <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
        <div className="flex items-center gap-2.5">
          <Users className="w-5 h-5 text-[#0F2E5C]" />
          <h2 className="font-display text-lg font-bold text-[#0B162C]">Zarządzanie użytkownikami</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#D8DFE8] text-[#5E6C82]">
                <th className="py-2.5 pr-4 font-semibold">Użytkownik</th>
                <th className="py-2.5 pr-4 font-semibold">E-mail</th>
                <th className="py-2.5 pr-4 font-semibold">Poziom</th>
                <th className="py-2.5 pr-4 font-semibold">Rola</th>
                <th className="py-2.5 text-right font-semibold">Akcja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8DFE8]">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 pr-4 font-semibold text-[#0B162C]">{u.displayName}</td>
                  <td className="py-3 pr-4 text-[#5E6C82]">{u.email}</td>
                  <td className="py-3 pr-4 text-[#26344B]">{u.sportLevel}</td>
                  <td className="py-3 pr-4 font-mono font-semibold text-[#091D3A]">{u.role}</td>
                  <td className="py-3 text-right">
                    {u.uid !== profile.uid && (
                      <button
                        type="button"
                        onClick={() => setUserAdminRole(u.uid, u.email, u.role !== 'admin', profile.uid)}
                        className="px-3 py-1.5 rounded-lg border border-[#C9D1DC] bg-[#F2F4F8] font-semibold text-[#26344B] hover:border-[#0F2E5C] hover:text-[#091D3A] cursor-pointer"
                      >
                        {u.role === 'admin' ? 'Odbierz admina' : 'Nadaj admina'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
