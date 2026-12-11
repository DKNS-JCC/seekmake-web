// Visitas que suben la misma pieza = la misma persona (unirVisitas, /admin/estadisticas).
//
//   npx tsx scripts/test-visitantes.ts

import type { QuoteEvento } from '../lib/types';
import { unirVisitas } from '../app/admin/estadisticas/Abandonos';
import { check, done, section } from './_assert';

const ev = (session_id: string, huella?: string): QuoteEvento =>
  ({ session_id, evento: huella ? 'pieza_anadida' : 'visita', payload: huella ? { huella } : {}, created_at: '' }) as QuoteEvento;

section('unirVisitas');
const v = unirVisitas([
  ev('a', 'p1'), ev('a', 'p2'),
  ev('b', 'p2'), ev('b', 'p3'), // comparte p2 con a
  ev('c', 'p3'),                // comparte p3 con b → misma persona que a
  ev('d', 'p9'), ev('e')        // otra persona; una visita sin piezas
]);
check('b es a', v('b') === v('a'));
check('c es a (en cadena)', v('c') === v('a'));
check('d es otra persona', v('d') !== v('a'));
check('sin piezas, ella misma', v('e') === 'e');
done();
