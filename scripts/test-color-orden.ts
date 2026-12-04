// Orden automático de colores (lib/color-orden.ts) con el PLA real de dic. 2026.
//
//   npx tsx scripts/test-color-orden.ts

import { ordenarColores } from '../lib/color-orden';
import type { Acabado } from '../lib/types';
import { check, done, section } from './_assert';
const eq = (l: string, got: string, exp: string) => check(l, got === exp, `got ${got}`);

const c = (nombre: string, hex: string, acabado: Acabado | null = null, orden = 0) => ({
  nombre, hex, acabado, orden, filamento_id: 'pla', muestra_tipo: 'solido' as const, muestra_colores: [] as string[]
});
const pla = [
  c('Negro', '#000000'), c('Rojo', '#ec1818'), c('Celeste', '#7DC6E5', 'Metálico'), c('Gris', '#5e5c64'),
  c('Mármol', '#D1D5DB', 'Textura'), c('Verde', '#14C720'), c('Crema', '#FFEFA1'), c('Azul marino', '#000080'),
  c('Amarillo flúor', '#FFFF33', 'Fluorescente'), c('Madera', '#d8b589'), c('Morado', '#9333EA'),
  c('Dorado', '#FBBF24', 'Metálico'), c('Blanco', '#FFFFFF'), c('Rosa', '#FFACA4'), c('Verde oliva', '#636B2F'),
  c('Naranja flúor', '#F97316', 'Fluorescente'), c('Plata', '#C0C0C0', 'Metálico'), c('Azul', '#3B82F6'),
  c('Marrón', '#91400d'), c('Amarillo', '#e8e117'), c('Cobre', '#B87333', 'Metálico'), c('Bronce', '#e5bd57', 'Metálico'),
  c('Verde flúor', '#39FF14', 'Fluorescente'), c('Verde purpurina', '#1A472A', 'Purpurina')
];
const nombres = (xs: { nombre: string }[]) => xs.map((x) => x.nombre).join(', ');

section('automático');
eq(
  'PLA: subgrupos y degradado',
  nombres(ordenarColores(pla)),
  'Blanco, Amarillo, Crema, Rojo, Rosa, Morado, Azul marino, Azul, Verde, Verde oliva, Madera, Marrón, Gris, Negro, ' +
    'Plata, Bronce, Dorado, Cobre, Celeste, ' +
    'Amarillo flúor, Naranja flúor, Verde flúor, ' +
    'Mármol, Verde purpurina'
);

section('a mano');
const amano = [c('Negro', '#000000', null, 1), c('Blanco', '#FFFFFF', null, 2), c('Plata', '#C0C0C0', 'Metálico', 0)];
eq('usa orden, sin salirse del subgrupo', nombres(ordenarColores(amano, [{ id: 'pla', orden_manual: true }])), 'Negro, Blanco, Plata');
eq('sin la marca vuelve al tono', nombres(ordenarColores(amano, [{ id: 'pla', orden_manual: false }])), 'Blanco, Negro, Plata');

done();
