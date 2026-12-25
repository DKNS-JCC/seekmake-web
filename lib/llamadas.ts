// Cuentas de la pestaña «Llamadas» de Estadísticas. Las filas las sube la
// Raspberry desde Zadarma (supabase/migrations/20261225223000_llamadas.sql).

import { enSpan, type Span } from './quote/dinero';

export type Llamada = {
  id: string;
  inicio: string;
  /** Código del número, sin el teléfono: solo sirve para contar distintos. */
  persona: string;
  estado: string;
  segundos: number;
  avisada_at: string | null;
  contesto: boolean;
};

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export function resumenLlamadas(todas: Llamada[], span: Span) {
  const ll = todas.filter((l) => enSpan(new Date(l.inicio).getTime(), span));
  const cogidas = ll.filter((l) => l.estado === 'answered');
  const avisadas = ll.filter((l) => l.avisada_at);
  const personas = (xs: Llamada[]) => new Set(xs.map((l) => l.persona)).size;
  const horas = new Map<number, number>();
  const dias = DIAS.map((label) => ({ label, n: 0 }));
  for (const l of ll) {
    const d = new Date(l.inicio);
    horas.set(d.getHours(), (horas.get(d.getHours()) ?? 0) + 1);
    dias[(d.getDay() + 6) % 7].n++;
  }
  return {
    total: ll.length,
    personas: personas(ll),
    cogidas: cogidas.length,
    sinCoger: ll.length - cogidas.length,
    minutos: Math.round(cogidas.reduce((s, l) => s + l.segundos, 0) / 60),
    avisadas: personas(avisadas),
    contestaron: personas(avisadas.filter((l) => l.contesto)),
    horas: [...horas].sort((a, b) => a[0] - b[0]).map(([h, n]) => ({ label: `${h}:00 a ${h + 1}:00`, n })),
    dias
  };
}
