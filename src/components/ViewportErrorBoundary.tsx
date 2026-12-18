import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export interface ViewportErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string | number;
}

interface ViewportErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ViewportErrorBoundary extends React.Component<
  ViewportErrorBoundaryProps,
  ViewportErrorBoundaryState
> {
  state: ViewportErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ViewportErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'WebGL viewport encountered an unexpected error.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('3D Viewport crashed:', error, info);
  }

  componentDidUpdate(prevProps: ViewportErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  private handleReload = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            padding: '24px',
            textAlign: 'center',
            color: 'var(--text-primary, #f4f4f5)',
            background: 'var(--bg-canvas, #121316)',
          }}
        >
          <AlertTriangle size={28} color="#f59e0b" />
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>
            3D Viewport Unavailable
          </h3>
          <p
            style={{
              margin: 0,
              maxWidth: '380px',
              fontSize: '0.85rem',
              color: 'var(--text-muted, #a1a1aa)',
            }}
          >
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={this.handleReload}
          >
            <RotateCcw size={14} />
            <span>Reload 3D Viewport</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
