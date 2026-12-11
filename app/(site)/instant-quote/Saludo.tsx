'use client';

// Easter egg. Since 22 Nov 2026 someone has quoted the same ~10 pieces in 36
// visits without ever asking for anything. If they come back with them, we say
// hi. Only their pieces trigger it (2 or more at once); ?saludo shows it to try.

import { useEffect, useRef } from 'react';
import type { Pieza } from '@/lib/quote/types';
import { WhatsAppIcon } from '@/components/WhatsAppFAB';
import { whatsappUrl } from '@/lib/contacto';
import { huellaDe, trackEvent } from './seguimiento';

const SUYAS = new Set([
  'dfa5uy', '1ji93yf', '1lcy04', '84hs1y', '1xdl2w4',
  '17rd64h', '454w83', 'bndju1', 'g3xc22', 'o93cwh'
]);

export function Saludo({ piezas }: { piezas: Pieza[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const suyas = piezas.filter((p) => SUYAS.has(huellaDe(p.metrics))).length;

  useEffect(() => {
    const probar = new URLSearchParams(location.search).has('saludo');
    if (suyas < 2 && !probar) return;
    try {
      if (sessionStorage.getItem('qt-saludo') && !probar) return;
      sessionStorage.setItem('qt-saludo', '1');
    } catch {
      // storage blocked: may show again on reload, no harm
    }
    if (!ref.current?.open) ref.current?.showModal();
  }, [suyas]);

  const cerrar = () => ref.current?.close();

  return (
    <dialog ref={ref} className="qt-saludo" aria-labelledby="qt-saludo-titulo">
      <p className="qt-saludo-emoji" aria-hidden="true">👋</p>
      <h2 id="qt-saludo-titulo">¡Anda, otra vez por aquí!</h2>
      <p>
        Estas piezas nos suenan: llevan unas semanas pasando por el tasador y nos ha picado la
        curiosidad. ¿Qué estás montando?
      </p>
      <p>Cuéntanoslo por WhatsApp. Si podemos echarte una mano, genial; y si no, al menos salimos de dudas.</p>
      <div className="qt-saludo-botones">
        <a
          className="btn-primary qt-cta-wa"
          href={whatsappUrl('¡Hola! Me habéis pillado: soy quien sube siempre las mismas piezas al tasador 😄')}
          target="_blank"
          rel="noopener noreferrer"
          data-no-contar
          onClick={() => {
            trackEvent('whatsapp_clic', { pagina: 'tasador (saludo)' });
            cerrar();
          }}
        >
          <WhatsAppIcon />
          Saludar por WhatsApp
        </a>
        <button type="button" className="btn-outline" onClick={cerrar}>
          Seguir calculando
        </button>
      </div>
    </dialog>
  );
}
