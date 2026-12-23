import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Nieoczekiwany błąd aplikacji.' };
  }

  render() {
    if (this.state.hasError) {
      let readableMessage = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed.error) {
          readableMessage = `Błąd dostępu do danych (${parsed.operationType || 'operacja'}): ${parsed.error}`;
        }
      } catch {
        // Keep raw message if not JSON
      }

      return (
        <div className="min-h-screen bg-[#E6EAF0] text-[#0B162C] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#C9D1DC] rounded-2xl p-8 space-y-5 shadow-[0_8px_28px_rgba(11,22,44,0.08)]">
            <div className="flex items-center gap-3 text-[#0F2E5C]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-xl font-bold text-[#0B162C]">Wystąpił problem z modułem</h2>
            </div>
            <p className="text-sm text-[#435166] leading-relaxed">{readableMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-sm hover:bg-[#0A2144] transition-colors cursor-pointer shadow-xs"
            >
              <RotateCcw className="w-4 h-4" />
              Odśwież aplikację
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
