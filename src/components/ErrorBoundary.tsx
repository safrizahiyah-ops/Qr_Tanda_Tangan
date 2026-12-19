import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { FirestoreErrorInfo } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isPermissionError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      isPermissionError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let parsedMessage = error.message || 'Terjadi kesalahan tidak terduga pada aplikasi.';
    let isPermissionError = false;

    try {
      const info = JSON.parse(error.message) as Partial<FirestoreErrorInfo>;
      if (info && info.operationType && info.error) {
        isPermissionError =
          info.error.toLowerCase().includes('permission') ||
          info.error.toLowerCase().includes('insufficient');
        parsedMessage = isPermissionError
          ? `Akses ditolak saat operasi ${info.operationType} pada ${info.path ?? 'data'}. Pastikan akun Anda memiliki hak akses yang sesuai.`
          : `Kesalahan database (${info.operationType}): ${info.error}`;
      }
    } catch {
      // Plain error message
    }

    return {
      hasError: true,
      errorMessage: parsedMessage,
      isPermissionError,
    };
  }

  componentDidCatch(error: Error): void {
    console.error('App ErrorBoundary caught:', error);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, errorMessage: '', isPermissionError: false });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F7F5] px-4 py-12">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 text-center">
            <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-lg bg-red-50 text-red-700 border border-red-200">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-semibold text-[#111C16]">
              {this.state.isPermissionError
                ? 'Akses Data Ditolak'
                : 'Terjadi Gangguan Sistem'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-900 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
