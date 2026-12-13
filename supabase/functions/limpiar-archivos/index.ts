// Supabase Edge Function: limpiar-archivos (solo pg_cron, cada noche)
//
// Borra los archivos de clientes caducados. Qué caduca lo decide
// archivos_caducados() en la base (20261213230000_limpieza_archivos.sql); aquí
// solo se borra, con la API de Storage porque Supabase no deja borrar de
// storage.objects por SQL.
//
// Sin verify_jwt: se autoriza con el x-cron-secret del vault, el mismo de
// campana-enviar.

// @ts-nocheck — Deno target.
import { createClient } from 'jsr:@supabase/supabase-js@2';

Deno.serve(async (req: Request) => {
  const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  const { data: ok } = await db.rpc('campana_cron_ok', { secreto: req.headers.get('x-cron-secret') ?? '' });
  if (ok !== true) return Response.json({ error: 'No autorizado.' }, { status: 401 });

  // ponytail: la API devuelve y borra 1000 como mucho por llamada; si algún
  // día caducan más de golpe, el resto cae la noche siguiente.
  const { data: caducados, error } = await db.rpc('archivos_caducados');
  if (error) {
    console.error('limpiar-archivos', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }

  const borrados: Record<string, number> = {};
  const errores: string[] = [];
  for (const [bucket, filas] of Object.entries(Object.groupBy(caducados, (c) => c.bucket))) {
    const { data, error: e } = await db.storage.from(bucket).remove(filas.map((f) => f.ruta));
    if (e) errores.push(`${bucket}: ${e.message}`);
    else borrados[bucket] = data.length;
  }
  console[errores.length ? 'error' : 'log']('limpiar-archivos', JSON.stringify({ borrados, errores }));
  return Response.json({ borrados, errores }, { status: errores.length ? 500 : 200 });
});
