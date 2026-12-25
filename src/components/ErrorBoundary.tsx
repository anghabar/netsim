import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCcw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    this.props.onReset?.();
  };

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div
          className="min-h-screen bg-panel flex items-center justify-center p-6"
          role="alert"
          aria-live="assertive"
        >
          <div className="max-w-lg w-full border border-bad rounded-2xl p-8 ">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-3 bg-raised rounded-xl">
                <AlertTriangle className="w-8 h-8 text-bad" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-fg">Something went wrong</h1>
                <p className="text-sm text-dim">An unexpected error has occurred</p>
              </div>
            </div>

            <div className="bg-raised border border-line rounded-lg p-4 mb-6">
              <p className="text-sm text-bad font-mono break-all">
                {this.state.error?.message || 'Unknown error'}
              </p>
              {this.state.errorInfo && (
                <details className="mt-3">
                  <summary className="text-[14px] text-dim cursor-pointer hover:text-fg">
                    See technical details
                  </summary>
                  <pre className="mt-2 text-[13px] text-dim overflow-auto max-h-32">
                    {this.state.errorInfo.componentStack}
                  </pre>
                </details>
              )}
            </div>

            <div className="flex gap-3">
              <button
                onClick={this.handleReset}
                className="btn flex-1"
              >
                <RefreshCcw size={16} aria-hidden="true" />
                <span>Retry</span>
              </button>
              <button
                onClick={this.handleReload}
                className="btn btn-go flex-1"
              >
                <Home size={16} aria-hidden="true" />
                <span>Reload page</span>
              </button>
            </div>

            <p className="text-center text-[14px] text-dim mt-6">
              If the problem persists, contact support
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// Functional component for specific component errors
interface ComponentErrorProps {
  message?: string;
  onRetry?: () => void;
}

export function ComponentError({ message = 'Error loading component', onRetry }: ComponentErrorProps) {
  return (
    <div
      className="bg-raised border border-bad rounded-xl p-4 text-center"
      role="alert"
    >
      <AlertTriangle className="w-6 h-6 text-bad mx-auto mb-2" aria-hidden="true" />
      <p className="text-sm text-bad mb-3">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="text-[14px] text-dim hover:text-fg underline focus-visible:ring-2 focus-visible:ring-[var(--focus)] rounded"
        >
          Retry
        </button>
      )}
    </div>
  );
}
