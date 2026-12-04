// Single source of truth for painting a filament colour as a CSS swatch.
// Used by the muestrario, the tasador and both admin screens so a colour
// looks identical everywhere it appears.

import type { CSSProperties } from 'react';

/** How a colour's palette is rendered. */
export type MuestraTipo = 'solido' | 'bandas' | 'degradado';

/** Minimal shape needed to paint a swatch — Color and QuoteColorSnapshot both fit. */
export type ColorMuestra = {
  hex: string;
  muestra_colores?: string[] | null;
  muestra_tipo?: MuestraTipo | null;
  /** Con nombre y acabado el cuadradito lleva textura (mármol, purpurina…). */
  nombre?: string | null;
  acabado?: string | null;
};

type Capa = { img: string; size: string; pos?: string };

const svg = (cuerpo: string, tam: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${tam}' height='${tam}'>${cuerpo}</svg>`
  )}")`;

/** Motas al azar (semilla fija: siempre el mismo dibujo) en una loseta. */
function motas(n: number, colores: string[], rMin: number, rMax: number, tam: number, semilla: number): string {
  let x = semilla;
  const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  let c = '';
  for (let i = 0; i < n; i++) {
    const r = rMin + rnd() * (rMax - rMin);
    c += `<circle cx='${(rnd() * tam).toFixed(1)}' cy='${(rnd() * tam).toFixed(1)}' r='${r.toFixed(2)}' fill='${colores[Math.floor(rnd() * colores.length)]}'/>`;
  }
  return svg(c, tam);
}

// Texturas de los filamentos especiales, a partir de cómo quedan impresos:
// - mármol: base clara con motas de piedra oscuras y grises de varios tamaños;
// - purpurina (Galaxy): el color de fondo lleno de destellos pequeños;
// - fibra de carbono (PETG-CF): mate, grano fino, sin tejido;
// - seda/metalizado: una franja de brillo y bordes más oscuros.
const MARMOL: Capa[] = [
  { img: motas(120, ['rgba(20,20,20,.85)', 'rgba(45,45,45,.7)'], 0.35, 0.9, 90, 11), size: '90px 90px' },
  { img: motas(28, ['rgba(70,70,70,.55)', 'rgba(110,110,110,.5)'], 1, 2.2, 90, 23), size: '90px 90px' }
];
const PURPURINA: Capa[] = [
  { img: motas(130, ['rgba(255,255,255,.95)', 'rgba(255,255,255,.7)', 'rgba(215,255,225,.8)', 'rgba(255,248,210,.7)'], 0.3, 0.85, 90, 5), size: '90px 90px' }
];
const CARBONO: Capa[] = [
  {
    img: svg(
      "<filter id='g'><feTurbulence type='fractalNoise' baseFrequency='1.4' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(#g)' opacity='0.22'/>",
      120
    ),
    size: '120px 120px'
  }
];
const SEDA: Capa[] = [
  {
    img: 'linear-gradient(115deg, rgba(0,0,0,.22), rgba(255,255,255,0) 30%, rgba(255,255,255,.55) 48%, rgba(255,255,255,0) 62%, rgba(0,0,0,.25))',
    size: '100% 100%'
  }
];

function texturaDe(c: ColorMuestra): Capa[] {
  const n = c.nombre ?? '';
  if (/m[aá]rmol|marble/i.test(n)) return MARMOL;
  if (/carbono|carbon/i.test(n)) return CARBONO;
  if (c.acabado === 'Purpurina') return PURPURINA;
  if (c.acabado === 'Metálico') return SEDA;
  return [];
}

export const MUESTRA_TIPOS: { id: MuestraTipo; label: string; hint: string }[] = [
  { id: 'solido', label: 'Sólido', hint: 'Un único color' },
  { id: 'bandas', label: 'Bandas', hint: 'Bicolor coextruido, p. ej. negro y azul' },
  { id: 'degradado', label: 'Degradado', hint: 'Transición suave, p. ej. rainbow o silk' }
];

/**
 * The tones actually used to paint the swatch. Falls back to `[hex]` so
 * callers never have to special-case empty or legacy rows.
 */
export function paleta(c: ColorMuestra): string[] {
  const tones = (c.muestra_colores ?? []).filter(Boolean);
  return tones.length > 0 ? tones : [c.hex];
}

/**
 * Effective render mode. Quote snapshots saved before `muestra_tipo` existed
 * carry a palette but no mode — those were drawn as bands, so keep them that way.
 */
export function tipoDe(c: ColorMuestra): MuestraTipo {
  if (c.muestra_tipo) return c.muestra_tipo;
  return (c.muestra_colores ?? []).filter(Boolean).length > 1 ? 'bandas' : 'solido';
}

/** True when the colour needs more than a flat fill. */
export function esMulticolor(c: ColorMuestra): boolean {
  return tipoDe(c) !== 'solido' && paleta(c).length > 1;
}

/**
 * Background style for a swatch. Bands are hard-edged and vertical (that is
 * how a co-extruded filament reads); gradients blend diagonally and loop back
 * to the first tone so the strip has no visible seam.
 */
export function colorPreviewStyle(c: ColorMuestra): CSSProperties {
  const base = fondoBase(c);
  const capas = texturaDe(c);
  if (!capas.length) return base;
  const fondo: Capa[] = base.backgroundImage ? [{ img: String(base.backgroundImage), size: '100% 100%' }] : [];
  const todas = [...capas, ...fondo];
  return {
    backgroundColor: base.backgroundColor,
    backgroundImage: todas.map((x) => x.img).join(', '),
    backgroundSize: todas.map((x) => x.size).join(', '),
    backgroundPosition: todas.map((x) => x.pos ?? '0 0').join(', ')
  };
}

function fondoBase(c: ColorMuestra): CSSProperties {
  const tones = paleta(c);
  const tipo = tipoDe(c);

  if (tipo === 'solido' || tones.length <= 1) {
    return { backgroundColor: c.hex };
  }

  if (tipo === 'degradado') {
    const loop = [...tones, tones[0]];
    const last = loop.length - 1;
    const stops = loop
      .map((hex, i) => `${hex} ${((i / last) * 100).toFixed(2)}%`)
      .join(', ');
    return {
      backgroundColor: c.hex,
      backgroundImage: `linear-gradient(135deg, ${stops})`
    };
  }

  const step = 100 / tones.length;
  const stops = tones
    .map((hex, i) => `${hex} ${(i * step).toFixed(2)}% ${((i + 1) * step).toFixed(2)}%`)
    .join(', ');
  return {
    backgroundColor: c.hex,
    backgroundImage: `linear-gradient(90deg, ${stops})`
  };
}
