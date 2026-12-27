import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface ViewErrorBoundaryProps {
  resetKey: string;
  children: ReactNode;
}

interface ViewErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Catches lazy-chunk fetch errors or unexpected view render errors so the
 * sidebar and navigation shell stay responsive instead of crashing to blank.
 */
export class ViewErrorBoundary extends Component<ViewErrorBoundaryProps, ViewErrorBoundaryState> {
  state: ViewErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ViewErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Could not load this view.',
    };
  }

  componentDidUpdate(prevProps: ViewErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is displayed calmly to the user via fallback state.
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="calm-card rounded-2xl p-6 max-w-lg mx-auto my-8 text-center space-y-3"
        >
          <h2 className="text-[16px] font-semibold text-[var(--ink)]">
            This screen needs a quick refresh
          </h2>
          <p className="text-[13px] text-[var(--ink-secondary)]">
            {/dynamically imported module|loading chunk/i.test(this.state.message)
              ? 'A newer version of EloHabit is live or your signal dropped. Tap Reload to update cleanly.'
              : this.state.message}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="min-h-[40px] px-4 rounded-xl calm-btn-secondary text-[12.5px] font-medium cursor-pointer"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[40px] px-4 rounded-xl calm-btn-primary text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Reload page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
