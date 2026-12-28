import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Une erreur inattendue est survenue.' };
  }

  componentDidCatch(error: Error) {
    console.error('CORIAPAY UI Error:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9F7] dark:bg-[#0B1611] p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] p-8 text-center shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-[#F28C28] flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#123D2B] dark:text-white mb-2">
            Une erreur est survenue
          </h1>
          <p className="text-sm text-[#4B5B52] dark:text-[#A9BEB2] mb-6">
            Nous avons interrompu l’affichage pour protéger vos opérations. Rechargez l’application pour continuer.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#123D2B] text-white text-sm font-semibold hover:bg-[#16834B] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Recharger CORIAPAY
          </button>
        </div>
      </div>
    );
  }
}
