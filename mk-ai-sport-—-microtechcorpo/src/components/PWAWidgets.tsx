import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC<{ compact?: boolean; onDark?: boolean }> = ({
  compact = false,
  onDark = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs ${
          onDark
            ? 'bg-white/12 text-white border border-[#C9D1DC]/40 hover:bg-white/20'
            : 'bg-[#0F2E5C] text-white hover:bg-[#0A2144]'
        } ${compact ? 'px-3 py-2 text-xs min-h-[38px]' : 'px-4 py-2.5 text-sm min-h-[44px]'}`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Zainstaluj PWA</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer ${
            onDark
              ? 'border-[#C9D1DC]/40 bg-white/12 text-white hover:bg-white/20'
              : 'border-[#C9D1DC] bg-[#F2F4F8] text-[#26344B] hover:border-[#0F2E5C] hover:text-[#091D3A]'
          }`}
        >
          <Smartphone className={`w-4 h-4 shrink-0 ${onDark ? 'text-[#E2E8F0]' : 'text-[#0F2E5C]'}`} />
          <span>Dodaj na iPhone</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B162C]/45 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white border border-[#C9D1DC] p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#0B162C]">Instalacja MK AI SPORT (iOS)</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Zamknij"
                  className="p-2 text-[#5E6C82] hover:text-[#0B162C] hover:bg-[#F2F4F8] rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[#26344B] list-decimal list-inside leading-relaxed">
                <li>Naciśnij przycisk <strong className="text-[#0B162C]">Udostępnij</strong> na dolnym pasku Safari.</li>
                <li>Przewiń listę i wybierz <strong className="text-[#0B162C]">Do ekranu początkowego</strong>.</li>
                <li>Potwierdź nazwę <strong className="text-[#0B162C]">MK AI SPORT</strong>, aby uruchamiać aplikację pełnoekranowo.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-xl bg-[#0F2E5C] text-white text-sm font-semibold hover:bg-[#0A2144] transition-colors cursor-pointer"
              >
                Rozumiem
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2.5 rounded-xl bg-[#091D3A] px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Tryb offline — korzystasz z danych zapisanych lokalnie</span>
    </div>
  );
};
