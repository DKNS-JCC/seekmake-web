-- ============================================================================
-- Histórico de la Calculadora en Pedidos.
--
-- 0027 solo dio quote a los pedidos vivos: los archivados y descartados de la
-- Calculadora se quedaron sin ella, y el panel (que lee quotes) no los ve. Con
-- 20261127120000 ya no hay carpeta «Archivados», así que esos pedidos no salían
-- en ningún sitio: en «Entregados» faltaban decenas.
--
-- Cada pedido de 3DCC sin quote recibe la suya, con la fecha del pedido (no la
-- de hoy), archivada y con sus cobros enlazados. El BEFORE UPDATE de quotes
-- (pagos_quote_desde_cobros) recalcula importe_pagado y pago.
-- ============================================================================

do $$
declare
  o       record;
  v_quote uuid;
  v_fecha timestamptz;
  v_prev  text := public.sync_desde();
begin
  for o in
    select empresa, id, data, created_at, archived
      from public.orders
     where empresa = '3dcc' and quote_id is null
     order by coalesce(nullif(data ->> 'fecha', ''), created_at::date::text), created_at
  loop
    v_quote := public.crear_quote_para_order(o.empresa, o.id);
    continue when v_quote is null;

    v_fecha := case when o.data ->> 'fecha' ~ '^\d{4}-\d{2}-\d{2}$'
                    then public.desde_madrid((o.data ->> 'fecha')::date + time '12:00')
                    else o.created_at end;

    perform set_config('app.sync_desde', 'cobros', true);
    update public.cobros
       set quote_id = v_quote
     where empresa = o.empresa and order_id = o.id and quote_id is null;

    perform set_config('app.sync_desde', 'orders', true);
    update public.quotes
       set created_at   = v_fecha,
           valido_hasta = v_fecha + interval '15 days',
           aceptado_at  = case when aceptado_at is not null
                               then coalesce(nullif(o.data ->> 'accepted_at', '')::timestamptz, v_fecha) end,
           archivado    = o.archived or estado in ('entregado', 'rechazado')
     where id = v_quote;
    perform set_config('app.sync_desde', v_prev, true);
  end loop;
end;
$$;
