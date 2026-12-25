-- ============================================================================
-- Llamadas al fijo (Zadarma), para la pestaña «Llamadas» de Estadísticas.
--
-- Las manda la Raspberry (wa3dcc/src/llamadas.js), que ya las consulta para
-- avisar por WhatsApp a quien no fue atendido. Aquí no llega ningún teléfono:
-- «persona» es un código que solo sirve para contar números distintos.
--
-- Leer, solo el admin. Escribir, solo registrar_llamadas() con su clave; en
-- este archivo está el SHA-256 de la clave (64 hexadecimales al azar), no ella.
-- ============================================================================

create table if not exists public.llamadas (
  id         text primary key,
  inicio     timestamptz not null,
  persona    text not null,
  estado     text not null,
  segundos   integer not null default 0,
  -- Cuándo salió el WhatsApp automático y si después escribió.
  avisada_at timestamptz,
  contesto   boolean not null default false
);

create index if not exists llamadas_inicio_idx on public.llamadas (inicio desc);

alter table public.llamadas enable row level security;
drop policy if exists "llamadas: admin read" on public.llamadas;
create policy "llamadas: admin read" on public.llamadas
  for select using (public.is_admin());

revoke all on public.llamadas from anon, authenticated;
grant select on public.llamadas to authenticated;
grant all on public.llamadas to service_role;

create or replace function public.registrar_llamadas(clave text, filas jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if encode(sha256(convert_to(coalesce(clave, ''), 'UTF8')), 'hex')
     <> '9a187ce867aae15fc9c51992b5044e8436a7982bff47620b6ce4ae794d4c311f' then
    raise exception 'clave no válida' using errcode = '42501';
  end if;
  insert into public.llamadas as l (id, inicio, persona, estado, segundos, avisada_at, contesto)
  select f.id, f.inicio, f.persona, f.estado, coalesce(f.segundos, 0), f.avisada_at, coalesce(f.contesto, false)
    from jsonb_to_recordset(filas)
      as f(id text, inicio timestamptz, persona text, estado text, segundos integer, avisada_at timestamptz, contesto boolean)
  on conflict (id) do update
     set estado = excluded.estado,
         segundos = excluded.segundos,
         avisada_at = coalesce(excluded.avisada_at, l.avisada_at),
         contesto = excluded.contesto or l.contesto;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.registrar_llamadas(text, jsonb) from public;
grant execute on function public.registrar_llamadas(text, jsonb) to anon;
