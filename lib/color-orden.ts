// Orden de los colores en el muestrario, el tasador y el admin: por subgrupo
// (básicos, metalizados, fluorescentes, especiales) y, dentro de cada uno, como
// un degradado: claros neutros → amarillo → rojo → rosa → morado → azul →
// verde → tierras → grises oscuros y negro. El tono se mide en OKLCH, que se
// parece a cómo lo ve el ojo (en HSL el amarillo casi no ocupa sitio).
//
// Un material con `orden_manual` usa el `orden` que se le dio a mano en
// /admin/filamentos, siempre dentro de su subgrupo.

import type { Color, Filamento } from './types';

export const GRUPOS = ['Básicos', 'Metalizados', 'Fluorescentes', 'Especiales'] as const;
export type Grupo = (typeof GRUPOS)[number];

type ColorOrdenable = Pick<Color, 'nombre' | 'hex' | 'acabado' | 'muestra_tipo' | 'muestra_colores' | 'orden'> & {
  filamento_id?: string;
};

export function grupoDe(c: Pick<Color, 'nombre' | 'acabado' | 'muestra_tipo' | 'muestra_colores'>): Grupo {
  // Brilla en la oscuridad: no hay acabado propio y se apuntaba como flúor o brillante.
  if (/fosforesc/i.test(c.nombre)) return 'Especiales';
  if (c.acabado === 'Metálico') return 'Metalizados';
  if (c.acabado === 'Fluorescente') return 'Fluorescentes';
  const multi = c.muestra_tipo && c.muestra_tipo !== 'solido' && (c.muestra_colores ?? []).length > 1;
  if (c.acabado === 'Textura' || c.acabado === 'Purpurina' || multi) return 'Especiales';
  return 'Básicos';
}

/** #rrggbb → [L 0-1, C, h 0-360) en OKLCH. */
export function oklch(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16) || 0;
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}

// ponytail: umbrales a ojo con el catálogo de dic. 2026; si un color nuevo cae
// raro, ajústalos aquí o ponle orden a mano a ese material.
const CORTE = 120; // el arcoíris empieza en el amarillo y baja hacia el rojo
const NEUTRO = 0.035; // croma por debajo = blanco, gris, negro
const esTierra = (L: number, C: number, h: number) => h >= 30 && h <= 125 && (L < 0.6 || C < 0.09);

/** Clave de orden dentro de un subgrupo: más pequeña, antes. */
export function claveTono(hex: string): number {
  const [L, C, h] = oklch(hex);
  if (C < NEUTRO) return L >= 0.6 ? 1 - L : 3000 + (1 - L); // claros delante, oscuros detrás
  if (esTierra(L, C, h)) return 2000 + (CORTE + 10 - h); // oliva → madera → marrón
  return 1000 + ((CORTE - h + 360) % 360);
}

/** Copia ordenada: subgrupo y luego tono (o el orden a mano del material). */
export function ordenarColores<T extends ColorOrdenable>(colores: T[], filamentos: Pick<Filamento, 'id' | 'orden_manual'>[] = []): T[] {
  const manual = new Set(filamentos.filter((f) => f.orden_manual).map((f) => f.id));
  const clave = (c: T) => (c.filamento_id && manual.has(c.filamento_id) ? c.orden : claveTono(c.hex));
  return [...colores].sort(
    (a, b) => GRUPOS.indexOf(grupoDe(a)) - GRUPOS.indexOf(grupoDe(b)) || clave(a) - clave(b)
  );
}
