-- ============================================================================
-- Bandeja «Mensajes» del panel: lo que llega por el formulario de contacto.
--
-- Hasta ahora send-contact-email solo mandaba un correo: si Gmail fallaba, el
-- mensaje se perdía. Ahora lo guarda aquí primero (con la service role) y
-- después avisa por correo. Se sigue contestando por correo o WhatsApp: esto
-- solo lleva la cuenta de qué está sin contestar.
--
-- No se guarda la IP. Solo admin. Se borran a los 12 meses (apartado 6 de
-- /privacidad); los adjuntos siguen su propio plazo en contact-uploads.
-- ============================================================================

create table if not exists public.mensajes_contacto (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null,
  email          text not null,
  telefono       text not null default '',
  tipo           text not null default '',
  mensaje        text not null,
  -- [{ nombre, url, tamano }], ya filtrados por la función a contact-uploads.
  archivos       jsonb not null default '[]',
  -- Ruta de la web desde la que escribió («/servicios/grupos/»).
  pagina         text not null default '',
  -- Rellenó el campo trampa. Puede ser el autocompletado de una persona.
  sospechoso     boolean not null default false,
  -- false = el aviso por correo no salió: solo está aquí.
  correo_enviado boolean not null default false,
  contestado_at  timestamptz,
  created_at     timestamptz not null default now()
);

create index if not exists mensajes_contacto_created_idx
  on public.mensajes_contacto (created_at desc);

alter table public.mensajes_contacto enable row level security;
drop policy if exists "mensajes_contacto: admin all" on public.mensajes_contacto;
create policy "mensajes_contacto: admin all" on public.mensajes_contacto
  for all using (public.is_admin()) with check (public.is_admin());

-- El navegador lee, marca y borra; insertar, solo la función.
revoke all on public.mensajes_contacto from anon, authenticated;
grant select, update, delete on public.mensajes_contacto to authenticated;
grant all on public.mensajes_contacto to service_role;

-- Sin «exception when others»: si la limpieza no queda programada, que se vea.
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron no disponible, limpieza de mensajes omitida';
    return;
  end if;
  perform cron.schedule(
    'clean-mensajes-contacto',
    '45 4 * * *',
    $job$ delete from public.mensajes_contacto where created_at < now() - interval '12 months' $job$
  );
end $$;
