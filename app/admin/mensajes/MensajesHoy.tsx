'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { MensajeContacto } from '@/lib/types';
import { hace } from '@/lib/hace';
import { useAdminAuth } from '../_components/useAdminAuth';

type Fila = Pick<MensajeContacto, 'id' | 'nombre' | 'tipo' | 'created_at'>;

/** «Mensajes por contestar» en «Hoy», el más antiguo primero. Sin pendientes no sale. */
export function MensajesHoy() {
  const { authed, supabase } = useAdminAuth();
  const [filas, setFilas] = useState<Fila[]>([]);

  useEffect(() => {
    if (!authed) return;
    supabase()
      .from('mensajes_contacto')
      .select('id, nombre, tipo, created_at')
      .is('contestado_at', null)
      .eq('sospechoso', false)
      .order('created_at', { ascending: true })
      .then(({ data }) => setFilas(data ?? []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  if (!filas.length) return null;
  return (
    <section className="hoy-grupo" aria-labelledby="hoy-mensajes">
      <div className="hoy-grupo-cab">
        <h2 id="hoy-mensajes">
          Mensajes por contestar <span className="hoy-n">{filas.length}</span>
        </h2>
        <Link href="/admin/mensajes" className="hoy-ver">Ver todos</Link>
      </div>
      <ul>
        {filas.slice(0, 8).map((m) => (
          <li key={m.id}>
            <Link href={`/admin/mensajes?abrir=${m.id}`} className="hoy-fila">
              <span className="hoy-fila-txt">
                <strong>{m.nombre}</strong>
                <span>{m.tipo} · llegó {hace(m.created_at)}</span>
              </span>
            </Link>
          </li>
        ))}
        {filas.length > 8 && <li className="hoy-vacio">y {filas.length - 8} más…</li>}
      </ul>
    </section>
  );
}
