// Resumen de pedido para la impresora térmica (384 px): marca, piezas con
// importes, totales, entrega, cuidados de los materiales técnicos, un cupón
// opcional y un QR para dejarnos una reseña. Al pie, el perfil de Salamanca;
// en Navidad, la catedral nevada arriba.

import qrcode from 'qrcode-generator';
import type { CuponRow, Quote } from '@/lib/types';
import { ANCHO } from '@/lib/impresora-termica';
import { CONTACTO } from '@/lib/contacto';
import { euros } from '@/lib/recibo/types';
import { diaCorto, piezas } from './estados';

const M = 12; // margen lateral
const UTIL = ANCHO - 2 * M;

export type Pieza = { nombre: string; cantidad: number; material: string; colores?: { nombre: string }[] };
type Linea = { concepto: string; importe: number };

// Solo materiales técnicos y solo lo que el cliente debe saber para no
// estropear la pieza. PLA y PETG no llevan nada. Se busca por palabra
// («PA12-CF» cuenta como PA y como fibra).
const CUIDADOS: [RegExp, string, string][] = [
  [/^ASA$/, 'ASA', 'Apta para exterior. Limpiar solo con agua y jabón, nunca con acetona.'],
  [/^ABS$/, 'ABS', 'Evitar el sol directo. Limpiar solo con agua y jabón, nunca con acetona.'],
  [/^TPU$/, 'TPU', 'Pieza flexible. Limpiar con agua tibia y jabón, sin disolventes.'],
  [/^(PA\d*|NYLON)$/, 'Nailon', 'Guardar en un lugar seco.'],
  [/^PC$/, 'Policarbonato', 'No limpiar con acetona ni disolventes.'],
  [/^(CF|GF)$/, 'Con fibra', 'No lijar ni taladrar sin mascarilla.']
];

export function cuidados(materiales: (string | null | undefined)[]): { material: string; texto: string }[] {
  const palabras = new Set(materiales.flatMap((m) => (m ?? '').toUpperCase().split(/[^A-Z0-9]+/)).filter(Boolean));
  return CUIDADOS.filter(([re]) => [...palabras].some((w) => re.test(w))).map(([, material, texto]) => ({ material, texto }));
}

/** Parte el texto en líneas que caben en `ancho`. Una palabra más ancha que la línea (nombres de archivo sin espacios) se corta por letras. */
export function partirLineas(t: string, ancho: number, medir: (s: string) => number): string[] {
  const out: string[] = [];
  let l = '';
  for (let w of t.split(/[^\S ]+/).filter(Boolean)) {
    while (medir(w) > ancho && w.length > 1) {
      let n = w.length - 1;
      while (n > 1 && medir(w.slice(0, n)) > ancho) n--;
      if (l) out.push(l);
      out.push(w.slice(0, n));
      l = '';
      w = w.slice(n);
    }
    const p = l ? `${l} ${w}` : w;
    if (medir(p) > ancho && l) {
      out.push(l);
      l = w;
    } else l = p;
  }
  return l ? [...out, l] : out;
}

/** «Q-2026-0049» → «Pedido #0049»: el formato serie-año-correlativo parece de factura. */
export function numeroPedido(codigo: string): string {
  return `Pedido #${codigo.match(/(\d+)$/)?.[1] ?? codigo}`;
}

/** Nombre de archivo → nombre legible: sin extensión, sin «obj_2_» ni «(1)», guiones bajos a espacios. */
export function nombrePieza(archivo: string): string {
  const limpio = archivo
    .replace(/\.(stl|3mf|obj|step|stp)$/i, '')
    .replace(/^obj_\d+_/i, '')
    .replace(/\s*\(\d+\)$/, '')
    .replace(/_+/g, ' ')
    .trim();
  return limpio || archivo;
}

/** Líneas del ticket: desglose («pieza.stl — PLA (~2 g…)») con material y colores; sin desglose, una línea con el total. */
export function lineasTicket(q: Pick<Quote, 'desglose' | 'archivos' | 'descripcion'>, total: number, pzs: Pieza[] = []) {
  const desglose = (q.desglose as { lineas?: Linea[] } | null)?.lineas;
  if (!Array.isArray(desglose) || !desglose.length) return [{ nombre: piezas(q), detalle: '', importe: total }];
  return desglose.map((l) => {
    const [archivo, resto = ''] = l.concepto.split(' — ');
    const p = pzs.find((x) => x.nombre === archivo);
    const material = p?.material ?? resto.split(' (')[0];
    const colores = (p?.colores ?? []).map((c) => c.nombre).join(', ');
    const g = resto.match(/~?(\d+(?:[.,]\d+)?)\s*g\b/);
    const gramos = g ? `${Math.round(Number(g[1].replace(',', '.')))} g${/c\/u/.test(resto) ? ' c/u' : ''}` : '';
    return {
      nombre: (p && p.cantidad > 1 ? `${p.cantidad} × ` : '') + nombrePieza(archivo),
      detalle: [material, colores, gramos].filter(Boolean).join(' · '),
      importe: Number(l.importe) || 0
    };
  });
}

/** Del 1 de diciembre al 6 de enero el ticket sale en versión de Navidad. */
export function esNavidad(d: Date): boolean {
  const mes = d.getMonth();
  return mes === 11 || (mes === 0 && d.getDate() <= 6);
}

// ---------- dibujo ----------

type Ctx = CanvasRenderingContext2D;
type OpTexto = { alinear?: 'left' | 'center' | 'right'; max?: number; ancho?: number; x?: number; esp?: number };

// Fuentes de la web (Barlow, Bebas Neue, IBM Plex Mono), que el layout expone como variables CSS.
const F = { sans: 'sans-serif', disp: 'sans-serif', mono: 'monospace' };
async function cargarFuentes() {
  const cs = getComputedStyle(document.body);
  const v = (n: string, def: string) => cs.getPropertyValue(n).trim() || def;
  F.sans = v('--font-sans', 'sans-serif');
  F.disp = v('--font-display', 'sans-serif');
  F.mono = v('--font-mono', 'monospace');
  await Promise.all([
    ...['400', '500', '600', '700'].map((w) => document.fonts.load(`${w} 20px ${F.sans}`)),
    document.fonts.load(`20px ${F.disp}`),
    document.fonts.load(`600 20px ${F.mono}`)
  ]);
}
const sans = (px: number, w = 400) => `${w} ${px}px ${F.sans}`;
const disp = (px: number) => `${px}px ${F.disp}`;
const mono = (px: number, w = 400) => `${w} ${px}px ${F.mono}`;

const imagenes = new Map<string, Promise<HTMLImageElement>>();
function imagen(src: string) {
  if (!imagenes.has(src))
    imagenes.set(
      src,
      new Promise((ok, mal) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = () => mal(new Error(`No se pudo cargar ${src}`));
        img.src = src;
      })
    );
  return imagenes.get(src)!;
}

/** Deja la zona en blanco y negro puro: los grises claros se perderían con el umbral de la impresora. */
function umbral(ctx: Ctx, x: number, y: number, w: number, h: number, corte: number) {
  const px = ctx.getImageData(x, y, w, h);
  for (let i = 0; i < px.data.length; i += 4) {
    const v = (px.data[i] + px.data[i + 1] + px.data[i + 2]) / 3 < corte ? 0 : 255;
    px.data[i] = px.data[i + 1] = px.data[i + 2] = v;
  }
  ctx.putImageData(px, x, y);
}

// Siluetas sacadas de la foto «Catedrales y Puente Romano Salamanca» (Alurín, CC BY-SA 3.0, Wikimedia Commons).
async function silueta(ctx: Ctx, src: string, x: number, y: number) {
  const img = await imagen(src);
  ctx.drawImage(img, Math.round(x), Math.round(y));
  return img.height;
}

function azar(semilla: number) {
  return () => {
    semilla = (semilla + 0x6d2b79f5) | 0;
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function copo(ctx: Ctx, cx: number, cy: number, r: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, r / 4.5);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const mx = cx + r * 0.6 * Math.cos(a);
    const my = cy + r * 0.6 * Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
    for (const s of [-1, 1]) {
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + r * 0.32 * Math.cos(a + s * 0.8), my + r * 0.32 * Math.sin(a + s * 0.8));
    }
    ctx.stroke();
  }
}

/** Nieve: puntos y algún copo; blancos sobre negro, negros sobre blanco. */
function nevada(ctx: Ctx, x: number, y: number, w: number, h: number, puntos: number, copos: number) {
  const r = azar(5);
  const img = ctx.getImageData(x, y, w, h);
  for (let i = 0; i < puntos + copos; i++) {
    const px = r() * w;
    const py = r() * h;
    const sobreNegro = img.data[((py | 0) * w + (px | 0)) * 4] < 128;
    if (sobreNegro && r() > 0.45) continue;
    const color = sobreNegro ? '#fff' : '#000';
    if (i >= puntos) copo(ctx, x + px, y + py, 6 + r() * 3, color);
    else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + px, y + py, 1 + r() * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
}

/** Lienzo alto con un cursor vertical; al final se recorta a lo usado. */
class Lienzo {
  c = document.createElement('canvas');
  ctx: Ctx;
  y = 10;
  constructor() {
    this.c.width = ANCHO;
    this.c.height = 4000;
    this.ctx = this.c.getContext('2d')!;
    this.ctx.fillStyle = '#fff';
    this.ctx.fillRect(0, 0, ANCHO, this.c.height);
    this.ctx.fillStyle = '#000';
    this.ctx.textBaseline = 'top';
  }
  texto(t: string, fuente: string, alto: number, { alinear = 'left', max = 3, ancho = UTIL, x = M, esp = 0 }: OpTexto = {}) {
    const { ctx } = this;
    ctx.font = fuente;
    ctx.letterSpacing = `${esp}px`;
    ctx.textAlign = alinear;
    let ls = partirLineas(t, ancho, (s) => ctx.measureText(s).width);
    if (ls.length > max) ls = [...ls.slice(0, max - 1), ls[max - 1] + '…'];
    const px = alinear === 'center' ? x + ancho / 2 + esp / 2 : alinear === 'right' ? x + ancho : x;
    for (const l of ls) {
      ctx.fillText(l, px, this.y);
      this.y += alto;
    }
    ctx.textAlign = 'left';
    ctx.letterSpacing = '0px';
  }
  /** Concepto a la izquierda (se parte) e importe a la derecha. */
  fila(izq: string, der: string, fIzq: string, fDer: string, alto: number) {
    const { ctx } = this;
    ctx.font = fDer;
    const w = ctx.measureText(der).width;
    ctx.textAlign = 'right';
    ctx.fillText(der, ANCHO - M, this.y);
    ctx.textAlign = 'left';
    ctx.font = fIzq;
    let ls = partirLineas(izq, UTIL - w - 14, (s) => ctx.measureText(s).width);
    if (ls.length > 3) ls = [...ls.slice(0, 2), ls[2] + '…'];
    for (const l of ls) {
      ctx.fillText(l, M, this.y);
      this.y += alto;
    }
    if (!ls.length) this.y += alto;
  }
  etiqueta(t: string, alinear: 'left' | 'right' = 'left') {
    this.texto(t.toUpperCase(), sans(17, 700), 21, { esp: 2, alinear });
  }
  linea(grosor = 1.5, margen = 7) {
    this.y += margen;
    this.ctx.fillRect(M, this.y, UTIL, grosor);
    this.y += grosor + margen;
  }
  /** Banda negra a todo el ancho con texto en blanco. */
  banda(t: string, alto: number, fuente: string, esp: number) {
    const { ctx } = this;
    ctx.fillRect(0, this.y, ANCHO, alto);
    ctx.fillStyle = '#fff';
    ctx.font = fuente;
    ctx.letterSpacing = `${esp}px`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t, ANCHO / 2 + esp / 2, this.y + alto / 2 + 1);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.letterSpacing = '0px';
    ctx.fillStyle = '#000';
    this.y += alto;
  }
  recortar() {
    const out = document.createElement('canvas');
    out.width = ANCHO;
    out.height = Math.ceil(this.y);
    out.getContext('2d')!.drawImage(this.c, 0, 0);
    return out;
  }
}

// ---------- bloques ----------

async function marca(L: Lienzo) {
  const lado = 76;
  const y0 = L.y;
  // Solo la parte dibujada del logo (el PNG trae margen).
  L.ctx.drawImage(await imagen('/icons/logo.webp'), 168, 170, 700, 684, M, y0, lado, lado);
  umbral(L.ctx, M, y0, lado, lado, 200);
  const x = M + lado + 14;
  L.y = y0 + 10;
  L.texto('Impresión 3D a medida', sans(21, 700), 25, { x, ancho: ANCHO - M - x, max: 2 });
  L.texto('SALAMANCA', sans(17, 700), 21, { x, ancho: ANCHO - M - x, esp: 2.5 });
  L.texto(CONTACTO.telefono, sans(18, 600), 21, { x, ancho: ANCHO - M - x });
  L.texto(CONTACTO.dominio, sans(18, 600), 21, { x, ancho: ANCHO - M - x });
  L.y = Math.max(L.y, y0 + lado) + 4;
}

function pedido(L: Lienzo, q: Quote) {
  const y0 = L.y;
  L.etiqueta('Resumen de pedido');
  L.y = y0;
  L.etiqueta(new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' }), 'right');
  L.ctx.font = disp(62);
  L.ctx.fillText(numeroPedido(q.codigo).replace('Pedido ', ''), M - 1, L.y + 2);
  L.y += 62;
  L.texto(q.nombre, sans(22, 600), 26, { max: 2 });
}

function piezasYTotales(L: Lienzo, q: Quote, pzs: Pieza[]) {
  const { ctx } = L;
  const total = Number(q.precio_final ?? q.precio_total) || 0;
  const pagado = Number(q.importe_pagado) || 0;
  for (const l of lineasTicket(q, total, pzs)) {
    L.fila(l.nombre, euros(l.importe), sans(20, 600), mono(19, 600), 24);
    if (l.detalle) L.texto(l.detalle, sans(18, 500), 22, { max: 2 });
    L.y += 6;
  }
  L.linea(1.5, 4);
  ctx.font = disp(42);
  ctx.fillText('TOTAL', M, L.y);
  ctx.textAlign = 'right';
  ctx.fillText(euros(total), ANCHO - M, L.y);
  ctx.textAlign = 'left';
  L.y += 42;
  L.fila('Pagado', euros(pagado), sans(20, 500), mono(19, 600), 25);
  L.y += 2;
  // Lo que falta, en negativo.
  ctx.fillRect(M, L.y, UTIL, 34);
  ctx.fillStyle = '#fff';
  ctx.font = sans(20, 700);
  ctx.letterSpacing = '1.5px';
  if (pagado >= total) {
    ctx.textAlign = 'center';
    ctx.fillText('PAGADO ✓', ANCHO / 2, L.y + 7);
  } else {
    ctx.fillText('PENDIENTE', M + 10, L.y + 7);
    ctx.letterSpacing = '0px';
    ctx.font = mono(20, 600);
    ctx.textAlign = 'right';
    ctx.fillText(euros(total - pagado), ANCHO - M - 10, L.y + 7);
  }
  ctx.letterSpacing = '0px';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#000';
  L.y += 34;
}

function entregaYCuidados(L: Lienzo, q: Quote, pzs: Pieza[]) {
  L.etiqueta(q.entrega === 'envio' ? 'Envío' : 'Recogida');
  const listo = q.fecha_prometida ? ` · listo antes del ${diaCorto(q.fecha_prometida).replace(/ /g, ' ')}` : '';
  L.texto(`${q.entrega === 'envio' ? `A ${q.direccion?.ciudad ?? '—'}` : 'En nuestro taller de Salamanca'}${listo}`, sans(19, 500), 23, { max: 3 });
  const notas = cuidados([...pzs.map((p) => p.material), q.material]);
  if (!notas.length) return;
  L.linea(1.5, 8);
  L.etiqueta('Cuidados de tu pieza');
  for (const n of notas) L.texto(`${n.material}: ${n.texto}`, sans(18, 500), 22, { max: 5 });
}

function bloqueCupon(L: Lienzo, c: CuponRow, titulo: string) {
  const { ctx } = L;
  const y0 = L.y;
  L.y += 10;
  L.texto(titulo.toUpperCase(), sans(17, 700), 21, { alinear: 'center', esp: 2 });
  L.y += 2;
  // Valor y código en la misma fila.
  const valor = c.tipo === 'pct' ? `-${c.valor} %` : `-${euros(Number(c.valor))}`;
  ctx.font = disp(50);
  const wv = ctx.measureText(valor).width;
  ctx.font = mono(26, 600);
  ctx.letterSpacing = '3px';
  const wc = ctx.measureText(c.codigo).width + 22;
  const x0 = (ANCHO - (wv + 16 + wc)) / 2;
  ctx.font = disp(50);
  ctx.letterSpacing = '0px';
  ctx.fillText(valor, x0, L.y);
  ctx.fillRect(x0 + wv + 16, L.y + 4, wc, 40);
  ctx.fillStyle = '#fff';
  ctx.font = mono(26, 600);
  ctx.letterSpacing = '3px';
  ctx.fillText(c.codigo, x0 + wv + 16 + 12, L.y + 9);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = '#000';
  L.y += 52;
  const condiciones = [
    Number(c.pedido_minimo) > 0 ? `Pedido mínimo ${euros(Number(c.pedido_minimo))}` : '',
    c.valido_hasta ? `Hasta el ${diaCorto(c.valido_hasta)}` : '',
    c.max_usos === 1 ? 'Un solo uso' : '',
    `En ${CONTACTO.dominio}`
  ]
    .filter(Boolean)
    .map((t) => t.replace(/ /g, ' '))
    .join(' · ');
  L.texto(condiciones, sans(18, 500), 22, { alinear: 'center', max: 3, x: M + 14, ancho: UTIL - 28 });
  L.y += 8;
  // Borde de cupón con muescas a los lados.
  ctx.setLineDash([7, 5]);
  ctx.lineWidth = 2;
  ctx.strokeRect(M + 1, y0 + 1, UTIL - 2, L.y - y0 - 2);
  ctx.setLineDash([]);
  const cy = (y0 + L.y) / 2;
  for (const [x, a0, a1] of [
    [M, -Math.PI / 2, Math.PI / 2],
    [ANCHO - M, Math.PI / 2, (3 * Math.PI) / 2]
  ]) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, cy, 8, a0, a1);
    ctx.stroke();
  }
  ctx.fillStyle = '#000';
}

/** QR de reseña a la izquierda y el texto a la derecha. */
function resena(L: Lienzo, gracias: string) {
  const qr = qrcode(0, 'M');
  qr.addData(CONTACTO.resena);
  qr.make();
  const n = qr.getModuleCount();
  const mod = Math.floor(120 / n);
  const y0 = L.y;
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) L.ctx.fillRect(M + k * mod, y0 + r * mod, mod, mod);
  const x = M + n * mod + 14;
  const ancho = ANCHO - M - x;
  L.y = y0 + 4;
  L.texto('¿Qué tal ha ido?', sans(21, 700), 25, { x, ancho });
  L.texto('Escanea y déjanos tu reseña en Google.', sans(18, 500), 22, { x, ancho, max: 3 });
  L.y += 6;
  L.texto(gracias, sans(18, 700), 22, { x, ancho, max: 3 });
  L.y = Math.max(L.y, y0 + n * mod) + 8;
}

export async function ticketPedido(q: Quote, pzs: Pieza[] = [], cupon: CuponRow | null = null, hoy = new Date()): Promise<HTMLCanvasElement> {
  await cargarFuentes();
  const navidad = esNavidad(hoy);
  const L = new Lienzo();

  if (navidad) {
    // La catedral nevada sobre una banda negra.
    const y0 = 14;
    const h = await silueta(L.ctx, '/ticket/catedral.png', (ANCHO - 220) / 2, y0);
    L.ctx.fillRect(M, y0 + h - 1, UTIL, 2);
    nevada(L.ctx, 0, 0, ANCHO, y0 + h, 32, 5);
    L.y = y0 + h + 1;
    L.banda('FELIZ NAVIDAD', 48, disp(36), 3);
    L.y += 10;
  }
  await marca(L);
  L.linea(3, 6);
  pedido(L, q);
  L.linea(2, 8);
  piezasYTotales(L, q, pzs);
  L.y += 10;
  entregaYCuidados(L, q, pzs);
  L.y += 12;
  if (cupon) {
    bloqueCupon(L, cupon, navidad ? 'Tu regalo de Navidad' : 'Para tu próximo encargo');
    L.y += 12;
  }
  resena(L, navidad ? '¡Felices fiestas!' : '¡Gracias por confiar en nosotros!');

  if (!navidad) {
    // Al pie, el perfil de Salamanca.
    L.y += 10;
    const h = await silueta(L.ctx, '/ticket/skyline.png', (ANCHO - 300) / 2, L.y);
    L.y += h - 1;
    L.banda('HECHO EN SALAMANCA', 36, sans(18, 700), 4);
  }
  L.y += 8;
  L.texto('Documento informativo, no es factura', sans(18, 600), 22, { alinear: 'center', max: 2 });
  L.y += 14;
  return L.recortar();
}
