import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let display = 'Kutilmagan xatolik yuz berdi. Iltimos, sahifani yangilang.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) {
        display = `So‘rov bajarilmadi: ${parsed.error}`;
      }
    } catch {
      if (error.message) display = error.message;
    }
    return { hasError: true, message: display };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface border border-line rounded-xl p-8 text-center space-y-4">
            <h1 className="text-xl font-semibold text-navy">ICAN GLOBAL</h1>
            <p className="text-sm text-ink-secondary">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium bg-forest text-white rounded-lg hover:bg-forest-hover transition-colors"
            >
              Sahifani yangilash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
