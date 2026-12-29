import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Errore imprevisto',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('TubePlay error boundary:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0f0f10] p-6 text-zinc-100">
          <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#18181b] p-6 text-center">
            <h1 className="font-display text-xl font-bold text-white">Qualcosa è andato storto</h1>
            <p className="mt-2 break-words text-xs text-zinc-400">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 cursor-pointer rounded-lg bg-[#ff2a42] px-4 py-2 text-sm font-semibold text-white hover:bg-[#e11d36]"
            >
              Ricarica TubePlay
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
