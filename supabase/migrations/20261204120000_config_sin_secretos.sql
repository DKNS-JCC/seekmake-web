-- ============================================================================
-- Fuera los secretos de la config de la Calculadora (empresa_docs */config).
--
-- global_config guardaba en claro la clave secreta de Stripe y la contraseña
-- de aplicación de Gmail. Esa fila la leen el admin de la web, la cuenta de la
-- empresa y la de la empresa socia ("empresa_docs: partner read", 0016).
--
--   * Stripe se deja de usar: fuera stripe_secret_key / _success_url /
--     _cancel_url en todas las empresas.
--   * 3DCC manda los correos desde las edge functions (secret
--     GMAIL_APP_PASSWORD): fuera email_app_password de su config. SILAB3D
--     aún envía desde la Calculadora de escritorio con la suya, así que esa
--     no se toca.
--
-- La Calculadora sube el documento completo (upsert): una versión vieja con
-- las claves en memoria las volvería a escribir. Por eso el borrado es un
-- trigger y no solo un update: guarda lo que guarde, no llegan a la tabla.
-- ============================================================================

create or replace function public.config_sin_secretos()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  gc jsonb := new.data -> 'global_config';
begin
  if new.doc <> 'config' or jsonb_typeof(gc) is distinct from 'object' then
    return new;
  end if;
  gc := gc - array['stripe_secret_key', 'stripe_success_url', 'stripe_cancel_url'];
  if new.empresa = '3dcc' then
    gc := gc - 'email_app_password';
  end if;
  new.data := jsonb_set(new.data, '{global_config}', gc);
  return new;
end;
$$;

drop trigger if exists config_sin_secretos on public.empresa_docs;
create trigger config_sin_secretos
  before insert or update of data on public.empresa_docs
  for each row execute function public.config_sin_secretos();

-- Limpieza de lo que ya hay (el trigger hace el borrado).
update public.empresa_docs
   set data = data
 where doc = 'config'
   and data -> 'global_config' ?| array['stripe_secret_key', 'stripe_success_url', 'stripe_cancel_url', 'email_app_password'];
