// Bandeja de mensajes del panel (app/admin/mensajes).
//
//   npx tsx scripts/test-mensajes.ts

import { adjuntosCaducados, correoRespuesta, filtroDe, rutaAdjunto } from '../app/admin/mensajes/mensajes';
import { whatsappTo } from '../lib/contacto';
import { check, done, section } from './_assert';

section('Filtros');
check('sin contestar → pendientes', filtroDe({ contestado_at: null, sospechoso: false }) === 'pendientes');
check('campo trampa relleno → aparte', filtroDe({ contestado_at: null, sospechoso: true }) === 'spam');
check('sospechoso pero contestado → contestados', filtroDe({ contestado_at: '2026-12-13', sospechoso: true }) === 'contestados');

section('Responder por correo');
const m = { nombre: 'Ana Pérez', email: 'ana@cliente.es', mensaje: 'Hola\nquiero 2 & 3 piezas', created_at: '2026-12-13T12:00:00Z' };
const u = new URL(correoRespuesta(m));
check('va a su dirección', u.pathname === 'ana@cliente.es', u.pathname);
const cuerpo = u.searchParams.get('body') ?? '';
check('saluda por el nombre', cuerpo.startsWith('Hola, Ana:'), cuerpo);
check('cita el mensaje entero, con «&»', cuerpo.includes('> Hola\r\n> quiero 2 & 3 piezas'), cuerpo);
const malo = new URL(correoRespuesta({ ...m, email: 'a?bcc=otro@x.es&z@y.es' }));
check('un email con «?bcc=» no añade destinatarios', malo.searchParams.get('bcc') === null, malo.href);
check('un mensaje largo no rompe el enlace', correoRespuesta({ ...m, mensaje: 'ñ '.repeat(2400) }).length < 3000);

section('WhatsApp');
check('móvil español sin prefijo → con 34', whatsappTo('600 123 456') === 'https://wa.me/34600123456');
check('con prefijo se queda igual', whatsappTo('+34 600 123 456') === 'https://wa.me/34600123456');
check('un número de fuera no se toca', whatsappTo('+351 912 345 678') === 'https://wa.me/351912345678');

section('Adjuntos');
const url = 'https://x.supabase.co/storage/v1/object/public/contact-uploads/contact/abc.stl';
check('ruta del bucket', rutaAdjunto(url) === 'contact/abc.stl');
check('otra URL no tiene ruta', rutaAdjunto('https://x.supabase.co/otro/abc.stl') === null);
check('una URL mal codificada no revienta', rutaAdjunto('https://x.supabase.co/contact-uploads/%E0%A4%A') === null);
const t = new Date('2026-12-13T12:00:00Z').getTime();
check('a los 59 días siguen', !adjuntosCaducados(m, t + 59 * 864e5));
check('a los 61, no', adjuntosCaducados(m, t + 61 * 864e5));
done();
