import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#C89B54] px-4 py-2 text-xs font-semibold text-[#0B0A09] transition-colors hover:bg-[#D8AD68] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C89B54] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Instalar app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#C89B54]/40 bg-[#151311] px-4 py-2 text-xs font-semibold text-[#EDE7DC] transition-colors hover:border-[#C89B54] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C89B54] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
          Instalar en iOS
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-xl border border-[#2D2722] bg-[#151311] p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-display text-lg font-semibold text-[#EDE7DC]">
                  Instalar SoulDex en iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Cerrar guía de instalación"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9D9488] hover:bg-[#211D1A] hover:text-[#EDE7DC]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#C5BDB1]">
                <li>1. Pulsa el botón <strong>Compartir</strong> en la barra inferior de Safari.</li>
                <li>2. Desliza hacia abajo y selecciona <strong>Añadir a pantalla de inicio</strong>.</li>
                <li>3. Pulsa <strong>Añadir</strong> para usar SoulDex sin conexión.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#C89B54] py-2.5 text-sm font-semibold text-[#0B0A09] transition-colors hover:bg-[#D8AD68]"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#2D2722] bg-[#151311] px-4 py-2 text-xs font-medium text-[#EDE7DC] transition-colors hover:border-[#C89B54]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C89B54] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-[#C89B54]" aria-hidden="true" />
        Modo PWA
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-xl border border-[#2D2722] bg-[#151311] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-display text-lg font-semibold text-[#EDE7DC]">
                Instalar aplicación PWA
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar ventana"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9D9488] hover:bg-[#211D1A] hover:text-[#EDE7DC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#C5BDB1]">
              SoulDex funciona sin conexión gracias a su Service Worker integrado. En navegadores de escritorio o Android, abre el menú del navegador y selecciona <strong>Instalar SoulDex</strong> o el icono de instalación en la barra de direcciones.
            </p>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-[#C89B54] py-2.5 text-sm font-semibold text-[#0B0A09] transition-colors hover:bg-[#D8AD68]"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </>
  );
};
