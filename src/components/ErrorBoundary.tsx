import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erreur inattendue lors de l’affichage.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('KOVIX07 UI ErrorBoundary caught:', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleReload = () => {
    window.location.hash = '#home';
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F4F7FB] text-slate-900 dark:bg-[#060A13] dark:text-white flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-sky-200/15 rounded-2xl p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="flex items-center gap-3 text-amber-600 dark:text-[#FACC15]">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              Interruption momentanée de l’affichage
            </h1>
          </div>
          <p className="text-[15px] text-slate-700 dark:text-slate-100 leading-relaxed">
            Une donnée inattendue a empêché cet écran de s’afficher normalement. Vos informations et votre session restent intactes.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16A34A] text-white text-sm font-bold hover:bg-[#15803D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Réessayer</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-5 py-2.5 rounded-lg bg-slate-100 dark:bg-[#0F1829] border border-slate-300 dark:border-sky-200/15 text-slate-900 dark:text-white text-sm font-semibold hover:bg-slate-200 dark:hover:bg-[#16223B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Retour à l’accueil
            </button>
          </div>
        </div>
      </div>
    );
  }
}
