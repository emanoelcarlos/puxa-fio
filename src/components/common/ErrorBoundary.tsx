import { Component, type ErrorInfo, type ReactNode } from 'react';
import { downloadBlob } from '../../utils/export';
import { loadProjectLibrary } from '../../utils/projectStorage';
import { BrandLogo } from './BrandLogo';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  backupStatus: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    backupStatus: null,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado na interface.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[PuxaFio ErrorBoundary]', error, info.componentStack);
  }

  private handleExportBackup = async () => {
    try {
      const library = await loadProjectLibrary();
      const active =
        library.projects.find((p) => p.id === library.activeId) || library.projects[0];
      const payload = active ? active.doc : library;
      downloadBlob(
        new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
        'puxafio-backup-emergencia.json'
      );
      this.setState({ backupStatus: 'Backup JSON baixado com sucesso.' });
    } catch {
      this.setState({ backupStatus: 'Não foi possível ler os projetos salvos no navegador.' });
    }
  };

  private handleReload = () => {
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-6 space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <BrandLogo size={34} />
            <div>
              <h1 className="font-display font-bold text-base leading-tight">
                Algo deu errado no editor
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Seus projetos continuam salvos localmente no navegador.
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Você pode baixar uma cópia de segurança em JSON agora mesmo ou recarregar o aplicativo
            para continuar trabalhando.
          </p>

          {this.state.errorMessage && (
            <pre className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-600 dark:text-slate-300 overflow-x-auto whitespace-pre-wrap break-words">
              {this.state.errorMessage}
            </pre>
          )}

          {this.state.backupStatus && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {this.state.backupStatus}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={this.handleExportBackup}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition"
            >
              Exportar backup (JSON)
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition"
            >
              Recarregar editor
            </button>
          </div>
        </div>
      </div>
    );
  }
}
