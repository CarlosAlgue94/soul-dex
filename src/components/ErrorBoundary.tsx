import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ha ocurrido un error inesperado.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0B0A09] p-6 text-[#EDE7DC]">
          <div className="w-full max-w-md rounded-xl border border-[#2D2722] bg-[#151311] p-6">
            <h2 className="font-display text-lg font-semibold text-[#EDE7DC]">
              Se interrumpió la conexión del Códice
            </h2>
            <p className="mt-2 text-sm text-[#9D9488]">
              Puedes recargar la aplicación para restablecer el estado.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full rounded-lg bg-[#C89B54] py-2.5 text-sm font-semibold text-[#0B0A09] hover:bg-[#D8AD68]"
            >
              Recargar SoulDex
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
