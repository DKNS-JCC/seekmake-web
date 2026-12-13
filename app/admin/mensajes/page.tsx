'use client';

// Mensajes del formulario de contacto. Se contesta por correo o WhatsApp, como
// siempre: aquí se ve qué falta por contestar. Responder desde aquí lo marca
// solo; si se responde desde Gmail, se marca a mano.

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { MensajeContacto } from '@/lib/types';
import { whatsappTo } from '@/lib/contacto';
import { hace } from '@/lib/hace';
import { mensajeDeError } from '@/lib/errors';
import { activable } from '@/lib/a11y';
import { useAdminAuth, AccesoDenegado } from '../_components/useAdminAuth';
import { AdminCabecera } from '../_components/AdminNav';
import { CONTADORES } from '../_components/NuevosBadge';
import { Drawer } from '../_components/Drawer';
import { ErrorBanner } from '../_components/ErrorBanner';
import { useAviso } from '../_components/Aviso';
import { useConfirm } from '../_components/useConfirm';
import {
  adjuntosCaducados, correoRespuesta, filtroDe, rutaAdjunto, whatsappRespuesta, type Filtro
} from './mensajes';
import './mensajes.css';

const FILTROS: { id: Filtro; label: string; vacio: string }[] = [
  { id: 'pendientes', label: 'Pendientes', vacio: 'Nada por contestar.' },
  { id: 'contestados', label: 'Contestados', vacio: 'Todavía no hay mensajes contestados.' },
  { id: 'spam', label: '¿Spam?', vacio: 'Nada marcado como posible spam.' }
];

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function AdminMensajes() {
  const { authed, supabase } = useAdminAuth();
  const { confirmar, dialogo } = useConfirm();
  const { avisar, aviso } = useAviso();

  const [mensajes, setMensajes] = useState<MensajeContacto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('pendientes');
  const [abierto, setAbierto] = useState<string | null>(null);

  useEffect(() => {
    if (!authed) return;
    supabase()
      .from('mensajes_contacto')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data, error: err }) => {
        if (err) setError(mensajeDeError(err, 'No se pudieron cargar los mensajes'));
        const lista = data ?? [];
        setMensajes(lista);
        // El enlace del correo y los de «Hoy» traen ?abrir=<id>.
        const id = new URLSearchParams(window.location.search).get('abrir');
        if (!id || err) return;
        const m = lista.find((x) => x.id === id);
        if (m) {
          setAbierto(m.id);
          setFiltro(filtroDe(m));
        } else setError('Ese mensaje ya no está: se borró o pasaron 12 meses.');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  const porFiltro = useMemo(() => {
    const r: Record<Filtro, MensajeContacto[]> = { pendientes: [], contestados: [], spam: [] };
    for (const m of mensajes ?? []) r[filtroDe(m)].push(m);
    return r;
  }, [mensajes]);
  const m = mensajes?.find((x) => x.id === abierto) ?? null;

  function cerrar() {
    setAbierto(null);
    setError(null);
    window.history.replaceState(null, '', window.location.pathname);
  }

  async function cambiar(id: string, cambio: Partial<Pick<MensajeContacto, 'contestado_at' | 'sospechoso'>>) {
    setError(null);
    const { error: err } = await supabase().from('mensajes_contacto').update(cambio).eq('id', id);
    if (err) {
      setError(mensajeDeError(err, 'No se pudo guardar'));
      return false;
    }
    setMensajes((prev) => prev?.map((x) => (x.id === id ? { ...x, ...cambio } : x)) ?? prev);
    window.dispatchEvent(new Event(CONTADORES));
    return true;
  }

  async function marcarContestado(x: MensajeContacto) {
    if (x.contestado_at) return;
    if (await cambiar(x.id, { contestado_at: new Date().toISOString() })) {
      avisar('Marcado como contestado.', { label: 'Deshacer', run: () => void cambiar(x.id, { contestado_at: null }) });
    }
  }

  async function borrar(x: MensajeContacto) {
    if (
      !(await confirmar({
        mensaje: `¿Borrar el mensaje de ${x.nombre}?`,
        detalle: x.archivos.length
          ? 'Se borran también sus archivos. No se puede deshacer. El correo que te llegó sigue en Gmail.'
          : 'No se puede deshacer. El correo que te llegó sigue en Gmail.',
        confirmar: 'Borrar'
      }))
    ) {
      return;
    }
    setError(null);
    const rutas = x.archivos.map((a) => rutaAdjunto(a.url)).filter((r): r is string => !!r);
    if (rutas.length) {
      const { error: err } = await supabase().storage.from('contact-uploads').remove(rutas);
      if (err) return setError(mensajeDeError(err, 'No se pudieron borrar los archivos'));
    }
    const { error: err } = await supabase().from('mensajes_contacto').delete().eq('id', x.id);
    if (err) return setError(mensajeDeError(err, 'No se pudo borrar el mensaje'));
    setMensajes((prev) => prev?.filter((y) => y.id !== x.id) ?? prev);
    window.dispatchEvent(new Event(CONTADORES));
    cerrar();
    avisar('Mensaje borrado.');
  }

  if (authed === false) return <AccesoDenegado />;

  const lista = porFiltro[filtro];

  return (
    <div>
      {dialogo}
      {aviso}
      <AdminCabecera titulo="Mensajes">
        Lo que nos escriben por el formulario de la web. Al responder desde aquí se marca como contestado; si respondes
        desde Gmail, márcalo tú.
      </AdminCabecera>
      {error && !m && <ErrorBanner>{error}</ErrorBanner>}

      {mensajes === null ? (
        <p style={{ color: 'var(--muted)' }}>Cargando…</p>
      ) : (
        <>
          <div className="pq-filters" role="group" aria-label="Filtrar mensajes">
            {FILTROS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={'pq-filter' + (filtro === f.id ? ' active' : '')}
                aria-pressed={filtro === f.id}
                onClick={() => setFiltro(f.id)}
              >
                {f.label}
                <span>{porFiltro[f.id].length}</span>
              </button>
            ))}
          </div>

          {lista.length === 0 ? (
            !error && <p className="hoy-vacio">{FILTROS.find((f) => f.id === filtro)!.vacio}</p>
          ) : (
            <ul className="msj-lista">
              {lista.map((x) => (
                <li key={x.id}>
                  <div className="msj-fila" {...activable(() => setAbierto(x.id), `Abrir el mensaje de ${x.nombre}`)}>
                    <div className="msj-fila-cab">
                      <strong>{x.nombre}</strong>
                      <span>{hace(x.created_at)}</span>
                    </div>
                    <span className="msj-tipo">
                      {x.tipo}
                      {x.archivos.length > 0 && ` · ${x.archivos.length} ${x.archivos.length === 1 ? 'archivo' : 'archivos'}`}
                    </span>
                    <p>{x.mensaje}</p>
                    {!x.correo_enviado && <span className="msj-alerta">⚠ No te llegó el correo de este mensaje</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <Drawer
        open={!!m}
        onClose={cerrar}
        error={m && error}
        title={m?.nombre ?? ''}
        footer={
          m && (
            <>
              {m.telefono && (
                <a
                  className="btn-outline"
                  href={whatsappTo(m.telefono, whatsappRespuesta(m))}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Responder por WhatsApp"
                  onClick={() => void marcarContestado(m)}
                >
                  WhatsApp
                </a>
              )}
              <a
                className="btn-primary"
                href={correoRespuesta(m)}
                aria-label="Responder por correo"
                onClick={() => void marcarContestado(m)}
              >
                Correo
              </a>
            </>
          )
        }
      >
        {m && (
          <>
            {!m.correo_enviado && (
              <ErrorBanner tone="info">No te llegó el correo de este mensaje: solo está aquí.</ErrorBanner>
            )}
            <p className="msj-meta">
              {fechaHora(m.created_at)} · {m.tipo}
              {m.pagina && <> · desde <a href={m.pagina} target="_blank" rel="noopener noreferrer">{m.pagina}</a></>}
            </p>
            <p className="msj-meta">
              <a href={`mailto:${encodeURIComponent(m.email)}`}>{m.email}</a>
              {m.telefono && <> · <a href={`tel:${m.telefono.replace(/[^\d+]/g, '')}`}>{m.telefono}</a></>}
            </p>
            <p className="msj-texto">{m.mensaje}</p>

            {m.archivos.length > 0 && (
              <ul className="msj-archivos" aria-label="Archivos adjuntos">
                {m.archivos.map((a) => (
                  <li key={a.url}>
                    {adjuntosCaducados(m) ? (
                      <span>{a.nombre} · borrado a los 60 días</span>
                    ) : (
                      <a href={a.url} target="_blank" rel="noopener noreferrer">{a.nombre}</a>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="msj-acciones">
              <Link className="btn-outline" href={`/admin/encargo?mensaje=${m.id}`}>Crear encargo</Link>
              {m.contestado_at ? (
                <button type="button" className="btn-outline" onClick={() => void cambiar(m.id, { contestado_at: null })}>
                  Volver a pendiente
                </button>
              ) : (
                <button type="button" className="btn-outline" onClick={() => void marcarContestado(m)}>
                  Marcar como contestado
                </button>
              )}
              {filtroDe(m) === 'spam' && (
                <button type="button" className="btn-outline" onClick={() => void cambiar(m.id, { sospechoso: false })}>
                  No es spam
                </button>
              )}
              <button type="button" className="btn-outline msj-borrar" onClick={() => void borrar(m)}>Borrar</button>
            </div>
            {m.contestado_at && <p className="msj-meta">Contestado el {fechaHora(m.contestado_at)}</p>}
          </>
        )}
      </Drawer>
    </div>
  );
}
