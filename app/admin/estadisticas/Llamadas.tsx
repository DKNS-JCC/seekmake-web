// Pestaña «Llamadas»: las que entran al fijo, cuántas se quedan sin coger, a
// qué horas llaman y si el WhatsApp automático sirve de algo.

import { resumenLlamadas, type Llamada } from '@/lib/llamadas';
import type { Span } from '@/lib/quote/dinero';
import { Bar, Cifra } from './Bar';
import { Tarjeta } from './Dinero';

export function PanelLlamadas({ llamadas, span }: { llamadas: Llamada[]; span: Span }) {
  const r = resumenLlamadas(llamadas, span);
  if (!r.total) return <p className="hoy-vacio">Sin llamadas en este periodo.</p>;
  const pct = (n: number, de: number) => (de ? `${Math.round((n / de) * 100)} %` : '');
  const barras = (filas: { label: string; n: number }[]) => {
    const max = Math.max(1, ...filas.map((f) => f.n));
    return filas.map((f) => <Bar key={f.label} label={f.label} value={f.n} max={max} />);
  };
  return (
    <>
      <div className="est-cifras">
        <Cifra label="Llamadas" valor={r.total} nota={`de ${r.personas} ${r.personas === 1 ? 'número' : 'números distintos'}`} />
        <Cifra label="Sin coger" valor={r.sinCoger} nota={pct(r.sinCoger, r.total)} />
        <Cifra label="Cogidas" valor={r.cogidas} nota={`${r.minutos} min hablando`} />
        <Cifra label="WhatsApp automático" valor={r.avisadas} nota="personas avisadas" />
        <Cifra label="Contestaron" valor={r.contestaron} nota={pct(r.contestaron, r.avisadas) || 'aún sin avisos'} />
      </div>
      <div className="est-grid">
        <Tarjeta titulo="¿A qué hora llaman?">{barras(r.horas)}</Tarjeta>
        <Tarjeta titulo="¿Qué día llaman?">{barras(r.dias)}</Tarjeta>
      </div>
      <p className="est-nota">
        Todas las llamadas al fijo, vengan de Google Maps o de otro sitio. No cuentan las nuestras ni las de la familia.
        Se actualiza cada hora.
      </p>
    </>
  );
}
