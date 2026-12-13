-- ============================================================================
-- Borrado automático de los archivos de clientes, esta vez de verdad.
--
-- clean-quote-uploads (0014), clean-contact-uploads (20261103120100) y
-- clean-tasador-miniaturas (20261109120000) hacían «delete from
-- storage.objects», que Supabase ya no permite (trigger
-- storage.protect_delete): fallaron todas las noches desde el primer día.
--
-- Ahora la base solo dice QUÉ ha caducado (archivos_caducados) y la Edge
-- Function limpiar-archivos lo borra con la API de Storage, que quita también
-- el fichero. pg_cron la llama una vez al día con el mismo secreto del vault
-- que campana-enviar (campana_cron_ok, 20261123130000).
--
-- Las reglas no cambian. Si se toca una, cambiar también el apartado 6 de
-- app/privacidad/page.tsx.
-- ============================================================================

-- Para ver qué se borraría sin borrar nada:
--   select bucket, count(*), min(subido), max(subido)
--     from public.archivos_caducados() group by bucket;
create or replace function public.archivos_caducados()
returns table (bucket text, ruta text, subido timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select o.bucket_id, o.name, o.created_at
    from storage.objects o
   where (o.bucket_id = 'tasador-miniaturas' and o.created_at < now() - interval '30 days')
      or (o.bucket_id = 'contact-uploads'    and o.created_at < now() - interval '60 days')
      or (o.bucket_id = 'quote-uploads' and (
            o.created_at < now() - interval '120 days'
            -- Subido sin llegar a enviar el presupuesto.
            or (o.created_at < now() - interval '48 hours'
                and not exists (
                  select 1 from public.quotes q
                   where q.archivos @> jsonb_build_array(jsonb_build_object('path', o.name))))
            -- Entregado o rechazado hace más de 30 días.
            or exists (
                  select 1 from public.quotes q
                   where q.estado in ('entregado', 'rechazado')
                     and q.updated_at < now() - interval '30 days'
                     and q.archivos @> jsonb_build_array(jsonb_build_object('path', o.name)))
         ));
$$;

-- Las rutas son secretas (los buckets son públicos para quien tenga la URL).
revoke all on function public.archivos_caducados() from public, anon, authenticated;
grant execute on function public.archivos_caducados() to service_role;

-- Sin «exception when others»: si algo falla en producción, que se vea.
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron no disponible, limpieza de archivos omitida';
    return;
  end if;

  perform cron.unschedule(jobname) from cron.job
   where jobname in ('clean-quote-uploads', 'clean-contact-uploads', 'clean-tasador-miniaturas');

  perform cron.schedule(
    'limpiar-archivos',
    '0 4 * * *',
    $job$
      select net.http_post(
        url := 'https://gtowgsgyeipfjdnsnizr.supabase.co/functions/v1/limpiar-archivos',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'campanas_cron')
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
      )
      where exists (select 1 from public.archivos_caducados())
    $job$
  );
end $$;
