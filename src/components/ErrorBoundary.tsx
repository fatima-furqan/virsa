import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Virsa ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F4EE] text-[#1C1917] flex items-center justify-center px-6">
          <div className="max-w-lg w-full border border-stone-300 bg-[#EFEAE0] p-8 rounded-lg">
            <p className="text-xs uppercase tracking-widest text-stone-500 mb-2">
              Archive Notice
            </p>
            <h1 className="font-display text-3xl font-semibold mb-3">
              Something interrupted the archive view
            </h1>
            <p className="text-sm text-stone-700 leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium bg-[#1C1917] text-[#F7F4EE] rounded-md hover:bg-stone-800 transition-colors"
            >
              Reload Archive
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
