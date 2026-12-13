'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

/** Lo lanza quien cambia algo que estos contadores cuentan, para no esperar a recargar. */
export const CONTADORES = 'admin:contadores';

type Consulta = () => PromiseLike<{ count: number | null }>;

/**
 * Small counter next to a nav link. Renders nothing while logged out (RLS
 * returns no rows) or at zero. Recounts on every page change (the nav stays
 * mounted, also through the login) and on CONTADORES.
 */
function Contador({ consulta }: { consulta: Consulta }) {
  const [count, setCount] = useState(0);
  const ruta = usePathname();

  useEffect(() => {
    let vivo = true;
    const contar = () => void consulta().then(({ count: c }) => vivo && setCount(c ?? 0));
    contar();
    window.addEventListener(CONTADORES, contar);
    return () => {
      vivo = false;
      window.removeEventListener(CONTADORES, contar);
    };
  }, [consulta, ruta]);

  if (!count) return null;
  return <span className="adm-badge" aria-label={`${count} nuevos`}>{count}</span>;
}

const pedidosNuevos: Consulta = () =>
  createClient()
    .from('quotes')
    .select('id', { count: 'exact', head: true })
    .eq('estado', 'nuevo')
    .eq('archivado', false);

const mensajesPendientes: Consulta = () =>
  createClient()
    .from('mensajes_contacto')
    .select('id', { count: 'exact', head: true })
    .is('contestado_at', null)
    .eq('sospechoso', false);

export const NuevosBadge = () => <Contador consulta={pedidosNuevos} />;
export const MensajesBadge = () => <Contador consulta={mensajesPendientes} />;
