import React from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

/**
 * Enterprise React Error Boundary
 * Catches uncaught runtime exceptions anywhere in the child component tree
 * and renders a diagnostic fallback UI instead of a blank white screen.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[Secura Vault Runtime Exception]:', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoLogin = () => {
    window.location.href = '/login';
  };

  render() {
    if (this.state.hasError) {
      const errorMessage = this.state.error?.message || 'An unexpected runtime error occurred.';
      const isDev = import.meta.env.DEV;

      return (
        <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-4 font-sans">
          <div className="w-full max-w-lg bg-slate-800/95 border border-slate-700/80 rounded-2xl shadow-2xl p-6 sm:p-8 backdrop-blur-md">
            <div className="flex items-center space-x-3 mb-4">
              <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white tracking-tight">
                  Secura Vault — Application Error
                </h1>
                <p className="text-xs text-slate-400">
                  A client-side runtime exception was intercepted.
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-slate-950/80 border border-slate-700/60 rounded-xl mb-5 overflow-auto">
              <p className="text-xs font-mono text-red-300 break-words font-semibold">
                {errorMessage}
              </p>
              {isDev && this.state.error?.stack && (
                <pre className="mt-2 text-[10px] text-slate-400 font-mono overflow-x-auto whitespace-pre-wrap max-h-40 leading-relaxed border-t border-slate-800 pt-2">
                  {this.state.error.stack}
                </pre>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full sm:w-1/2 flex items-center justify-center gap-2 py-2.5 px-4 bg-blue-600 hover:bg-blue-500 active:scale-98 text-white rounded-xl text-xs font-semibold shadow transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Application</span>
              </button>
              <button
                type="button"
                onClick={this.handleGoLogin}
                className="w-full sm:w-1/2 flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-700 hover:bg-slate-600 active:scale-98 text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Return to Login</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
