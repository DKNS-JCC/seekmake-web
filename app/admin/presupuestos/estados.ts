// Vocabulario de la lista de pedidos y de la ficha: estados, siguiente paso y
// plazo. Lo comparten la lista, la ficha y «Hoy».

import type { Quote, QuoteEstado, QuotePago } from '@/lib/types';
import { hoyMadrid } from '@/lib/quote/pricing';

export const ESTADOS: { id: QuoteEstado; label: string }[] = [
  { id: 'nuevo', label: 'Por revisar' },
  { id: 'revisado', label: 'Presupuestado' },
  { id: 'aceptado', label: 'Aceptado' },
  { id: 'imprimiendo', label: 'En producción' },
  { id: 'listo', label: 'Listo' },
  { id: 'entregado', label: 'Entregado' },
  { id: 'rechazado', label: 'Descartado' }
];
export const ESTADO_LABEL = Object.fromEntries(ESTADOS.map((e) => [e.id, e.label])) as Record<QuoteEstado, string>;

// Solo el punto y el borde llevan color; el texto va en --text.
export const ESTADO_COLOR: Record<QuoteEstado, string> = {
  nuevo: '#0EA5E9',
  revisado: '#a855f7',
  aceptado: '#ca8a04',
  imprimiendo: '#f97316',
  listo: '#10b981',
  entregado: '#6b7280',
  rechazado: '#ef4444'
};

export const PAGO_LABEL: Record<QuotePago, string> = {
  pendiente: 'Pendiente',
  adelanto: 'Señal',
  pagado: 'Pagado'
};

/** Estados con plantilla de aviso en notify-quote. */
export const AVISABLES: QuoteEstado[] = ['revisado', 'aceptado', 'imprimiendo', 'listo', 'entregado', 'rechazado'];

/** Siguiente paso del pedido por estado (para «nuevo», ver siguientePaso). */
export const SIGUIENTE: Partial<Record<QuoteEstado, { a: QuoteEstado; label: string }>> = {
  revisado: { a: 'aceptado', label: 'Marcar aceptado' },
  aceptado: { a: 'imprimiendo', label: 'Empezar a imprimir' },
  imprimiendo: { a: 'listo', label: 'Marcar listo' },
  listo: { a: 'entregado', label: 'Marcar entregado' }
};

/**
 * Una solicitud del tasador ya trae precio y el cliente lo aceptó al pedirla:
 * basta con revisar que se puede imprimir y aceptarla. Sin paso, el pedido se
 * presupuesta en «Nuevo encargo» (pedidos grandes «a consultar», sin cifra,
 * y los que no vienen de la web).
 */
export function siguientePaso(
  q: Pick<Quote, 'estado' | 'origen' | 'desglose'>
): { a: QuoteEstado; label: string } | undefined {
  if (q.estado !== 'nuevo') return SIGUIENTE[q.estado];
  const consultar = !!(q.desglose as { consultar?: boolean } | null)?.consultar;
  return q.origen === 'web' && !consultar ? { a: 'aceptado', label: 'Aceptar pedido' } : undefined;
}

/** Filtros de la lista: «Activos» agrupa lo que sigue en marcha; el resto, un estado. */
export type Filtro = 'activos' | QuoteEstado;
export const ACTIVOS: QuoteEstado[] = ['nuevo', 'revisado', 'aceptado', 'imprimiendo', 'listo'];
export const FILTROS: { id: Filtro; label: string }[] = [
  { id: 'activos', label: 'Activos' },
  { id: 'nuevo', label: 'Por revisar' },
  { id: 'revisado', label: 'Esperando' },
  { id: 'aceptado', label: 'Aceptados' },
  { id: 'imprimiendo', label: 'En producción' },
  { id: 'listo', label: 'Listos' },
  { id: 'entregado', label: 'Entregados' },
  { id: 'rechazado', label: 'Descartados' }
];

export function coincideFiltro(q: Pick<Quote, 'estado'>, f: Filtro): boolean {
  return f === 'activos' ? ACTIVOS.includes(q.estado) : q.estado === f;
}

const DIA = 24 * 60 * 60 * 1000;

/** Qué se encarga: archivos del tasador o descripción del pedido de taller. */
export function piezas(q: Pick<Quote, 'archivos' | 'descripcion'>): string {
  const archivos = (q.archivos ?? [])
    .map((a) => `${a.nombre}${a.cantidad > 1 ? ` ×${a.cantidad}` : ''}`)
    .join(', ');
  return archivos || q.descripcion?.trim() || '—';
}

/** Nombre de archivo → nombre legible: sin extensión, sin «obj_2_» ni «(1)», guiones bajos y «+» a espacios. */
export function nombrePieza(archivo: string): string {
  const limpio = archivo
    .replace(/\.(stl|3mf|obj|step|stp)$/i, '')
    .replace(/^obj_\d+_/i, '')
    .replace(/\s*\(\d+\)$/, '')
    .replace(/[_+]+/g, ' ')
    .trim();
  return limpio || archivo;
}

/**
 * Título del pedido en el panel: la pieza, que es lo que se imprime (el cliente
 * va debajo). Una descripción escrita en el encargo gana a los nombres de
 * archivo; `encargo` es la del pedido de taller, donde quedan las de la web.
 */
export function titulo(
  q: Pick<Quote, 'archivos' | 'descripcion'> & { cantidad?: number },
  encargo?: string
): string {
  const con = (nombre: string, n = 1) => (n > 1 ? `${nombre} ×${n}` : nombre);
  const archivos = q.archivos ?? [];
  // «Q-2026-0050 · a.stl, b.stl» es la descripción automática de las solicitudes web.
  const escrito = (q.descripcion?.trim() || encargo?.trim() || '').replace(/^Q-\S+ · /, '');
  if (archivos.length && (!escrito || archivos.some((a) => escrito.includes(a.nombre)))) {
    return archivos.map((a) => con(nombrePieza(a.nombre), a.cantidad)).join(', ');
  }
  const limpio = escrito.split(', ').map((p) => (/\.(stl|3mf|obj|step|stp)$/i.test(p) ? nombrePieza(p) : p)).join(', ');
  return con(limpio || 'Sin descripción', q.cantidad);
}

export function fechaCorta(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** «vie 14 nov» */
export function diaCorto(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`)
    .toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .replace(/\./g, '');
}

/**
 * Fecha tope en texto. En riesgo = sigue sin estar listo y vence hoy, mañana o
 * ya pasó (se escribe; el color no es la única señal).
 */
export function plazoDe(
  q: Pick<Quote, 'estado' | 'fecha_prometida'>,
  hoy = hoyMadrid()
): { texto: string; riesgo: boolean } {
  if (!q.fecha_prometida) return { texto: '—', riesgo: false };
  const f = diaCorto(q.fecha_prometida);
  if (!['aceptado', 'imprimiendo'].includes(q.estado)) return { texto: f, riesgo: false };
  // ponytail: «en riesgo» = vence en ≤ 1 día natural; afinar con la puntualidad medida.
  const d = Math.round((Date.parse(q.fecha_prometida.slice(0, 10)) - Date.parse(hoy)) / DIA);
  if (d < 0) return { texto: `${-d} día${d === -1 ? '' : 's'} tarde`, riesgo: true };
  if (d === 0) return { texto: 'vence hoy', riesgo: true };
  if (d === 1) return { texto: 'vence mañana', riesgo: true };
  return { texto: f, riesgo: false };
}
