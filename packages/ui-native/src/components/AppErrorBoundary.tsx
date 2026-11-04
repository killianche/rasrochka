// AppErrorBoundary — падение компонента не роняет экран: вместо него
// ErrorState с «Повторить». Ошибка уходит в onError (GlitchTip — позже, D-035).

import { t } from "@rasrochka/texts";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { ErrorState } from "./States";

export interface AppErrorBoundaryProps {
  children: ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
  /** Сбросить состояние перед повтором (например, обнулить запрос). */
  onReset?: () => void;
}

interface State {
  error: Error | null;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
  }

  private retry = () => {
    this.props.onReset?.();
    this.setState({ error: null });
  };

  override render() {
    if (this.state.error) {
      return (
        <ErrorState
          title={t.native.errorBoundary.title}
          message={t.native.errorBoundary.text}
          onRetry={this.retry}
        />
      );
    }
    return this.props.children;
  }
}
