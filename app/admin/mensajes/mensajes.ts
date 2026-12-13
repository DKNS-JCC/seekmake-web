// Lógica de la bandeja de mensajes, sin React (la prueba scripts/test-mensajes.ts).

import type { MensajeContacto } from '@/lib/types';

export type Filtro = 'pendientes' | 'contestados' | 'spam';

/** Cada mensaje está en un solo filtro. Uno sospechoso ya contestado no era spam. */
export function filtroDe(m: Pick<MensajeContacto, 'contestado_at' | 'sospechoso'>): Filtro {
  if (m.contestado_at) return 'contestados';
  return m.sospechoso ? 'spam' : 'pendientes';
}

const saludo = (nombre: string) => `Hola, ${nombre.trim().split(/\s+/)[0]}:`;

/**
 * Enlace mailto con el saludo y su mensaje citado. La cita se recorta: hay
 * programas de correo que no abren enlaces de más de unos 2.000 caracteres.
 */
export function correoRespuesta(m: Pick<MensajeContacto, 'nombre' | 'email' | 'mensaje' | 'created_at'>): string {
  const fecha = new Date(m.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
  const texto = m.mensaje.length > 500 ? `${m.mensaje.slice(0, 500).trimEnd()}…` : m.mensaje;
  const cita = texto.split(/\r?\n/).map((l) => `> ${l}`);
  const cuerpo = [saludo(m.nombre), '', '', '', `El ${fecha} nos escribiste:`, ...cita].join('\r\n');
  // La dirección la escribe el visitante: codificada, un «?bcc=» no se cuela.
  const para = encodeURIComponent(m.email).replace(/%40/g, '@');
  return `mailto:${para}?subject=${encodeURIComponent('Tu consulta a 3DCC Salamanca')}&body=${encodeURIComponent(cuerpo)}`;
}

/** Primer mensaje de WhatsApp: saludo y de qué va, para que nos sitúe. */
export function whatsappRespuesta(m: Pick<MensajeContacto, 'nombre'>): string {
  return `${saludo(m.nombre)} somos 3DCC Salamanca. Te escribimos por el mensaje que nos dejaste en la web.`;
}

const DIAS_ADJUNTOS = 60;

/** Los adjuntos se borran a los 60 días (limpiar-archivos): no enlazar lo que ya no está. */
export function adjuntosCaducados(m: Pick<MensajeContacto, 'created_at'>, ahora = Date.now()): boolean {
  return ahora - new Date(m.created_at).getTime() > DIAS_ADJUNTOS * 24 * 60 * 60 * 1000;
}

/** Ruta dentro del bucket contact-uploads, para poder borrar el archivo. */
export function rutaAdjunto(url: string): string | null {
  const ruta = url.split('/contact-uploads/')[1]?.split('?')[0];
  try {
    return ruta ? decodeURIComponent(ruta) : null;
  } catch {
    return null; // «%» suelto: no es una ruta nuestra
  }
}
