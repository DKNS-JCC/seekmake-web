// La pestaña «Llamadas» de Estadísticas: npx tsx scripts/test-llamadas.ts

import { resumenLlamadas, type Llamada } from '../lib/llamadas';
import { check, done, eq, section } from './_assert';

const ll = (id: string, inicio: string, persona: string, o: Partial<Llamada> = {}): Llamada => ({
  id, inicio: new Date(inicio).toISOString(), persona, estado: 'no answer', segundos: 0, avisada_at: null, contesto: false, ...o
});
const aviso = { avisada_at: '2026-12-07T11:01:00Z' };
const span = { from: new Date(2026, 11, 1).getTime(), to: new Date(2026, 11, 31, 23, 59, 59).getTime() };

section('Resumen de llamadas');
const r = resumenLlamadas([
  ll('1', '2026-12-07T11:10:00', 'a', { ...aviso, contesto: true }), // lunes
  ll('2', '2026-12-07T11:12:00', 'a', aviso), // vuelve a llamar: la misma persona
  ll('3', '2026-12-14T11:50:00', 'b', { estado: 'answered', segundos: 120 }), // lunes
  ll('4', '2026-12-27T17:00:00', 'c', { estado: 'failed', ...aviso }), // domingo
  ll('5', '2026-11-30T17:00:00', 'd') // fuera del periodo
], span);
eq('total del periodo', r.total, 4);
eq('números distintos', r.personas, 3);
eq('cogidas', r.cogidas, 1);
eq('sin coger', r.sinCoger, 3);
eq('minutos', r.minutos, 2);
eq('avisadas, por persona', r.avisadas, 2);
eq('contestaron, por persona', r.contestaron, 1);
check('horas en orden y sin huecos vacíos', JSON.stringify(r.horas) === JSON.stringify([{ label: '11:00 a 12:00', n: 3 }, { label: '17:00 a 18:00', n: 1 }]), JSON.stringify(r.horas));
check('la semana empieza en lunes', r.dias[0].label === 'Lunes' && r.dias[0].n === 3 && r.dias[6].n === 1, JSON.stringify(r.dias));
eq('sin llamadas no rompe', resumenLlamadas([], span).total, 0);
done();
