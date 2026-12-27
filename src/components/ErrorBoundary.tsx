import {Component, type ErrorInfo, type ReactNode} from 'react';
import {AlertTriangle, RefreshCw} from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error): State {
    let friendly = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as {error?: string; operationType?: string};
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          friendly =
            'You do not have permission to access this record. Lock the app and enter the school password again.';
        } else {
          friendly = parsed.error;
        }
      }
    } catch {
      // keep raw message
    }
    return {hasError: true, message: friendly};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error boundary caught:', error, info);
  }

  handleReload = () => {
    this.setState({hasError: false, message: ''});
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#eaf1f6] flex items-center justify-center p-4">
        <div className="bg-white border border-[#c9d7e2] rounded-2xl max-w-md w-full p-6 text-center shadow-sm">
          <div className="w-12 h-12 rounded-full bg-[#b3261e]/10 text-[#b3261e] flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-[#12355b] mb-2">Something went wrong</h1>
          <p className="text-sm text-[#4a5d6e] mb-5">{this.state.message}</p>
          <button
            type="button"
            onClick={this.handleReload}
            className="inline-flex items-center justify-center gap-2 bg-[#12355b] text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#0b223d] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Reload App
          </button>
        </div>
      </div>
    );
  }
}
