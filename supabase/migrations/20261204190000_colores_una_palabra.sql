-- Nombres de color sencillos: «Blanco», no «Blanco Hielo». Una palabra, o dos
-- solo cuando dicen algo claro («Verde flúor», «Azul marino»). Se renombra el
-- muestrario de la web (colores y sus «combina con») y la lista de la
-- Calculadora (inventario y colores cargados en la K1), con los mismos nombres
-- en los dos sitios. Los pedidos ya hechos guardan el nombre que tenían.

create temporary table renombre (viejo text primary key, nuevo text not null);
insert into renombre values
  -- Muestrario de la web
  ('Blanco Hielo', 'Blanco'),
  ('Negro Azabache', 'Negro'),
  ('Amarillo Vainilla', 'Crema'),
  ('Amarillo Radiante', 'Amarillo flúor'),
  ('Rojo Fórmula', 'Rojo'),
  ('Rosa Cerezo', 'Rosa'),
  ('Morado Bubble', 'Morado'),
  ('Azul Eléctrico', 'Azul'),
  ('Azul Marino', 'Azul marino'),
  ('Azul Cobalto', 'Celeste'),
  ('Verde Oliva', 'Verde oliva'),
  ('Verde Galaxia', 'Verde purpurina'),
  ('Verde Radiante', 'Verde flúor'),
  ('Verde Neon', 'Verde'),
  ('Naranja Fluorescente', 'Naranja flúor'),
  ('Marrón Chocolate', 'Marrón'),
  ('Fibra de Carbono', 'Carbono'),
  ('Brillo en la Oscuridad', 'Fosforescente'),
  ('Brillo en la oscuridad', 'Fosforescente'),
  ('Gris Ceniza', 'Gris'),
  -- Calculadora
  ('Verde Neón', 'Verde'),
  ('Naranja Fluor', 'Naranja flúor'),
  ('Verde Fluor', 'Verde flúor'),
  ('Fluorescente', 'Amarillo flúor'),
  ('Verde Prusa', 'Verde oscuro'),
  ('Azul botella', 'Azul'),
  ('Marmol', 'Mármol'),
  ('Bronze', 'Bronce'),
  ('Oro', 'Dorado');

update public.colores c set nombre = r.nuevo from renombre r where c.nombre = r.viejo;

update public.colores c
set combina_con = coalesce((
  select array_agg(n order by o)
  from (
    select coalesce(r.nuevo, x) as n, min(u.o) as o
    from unnest(c.combina_con) with ordinality u(x, o)
    left join renombre r on r.viejo = u.x
    group by 1
  ) t
), '{}')
where exists (select 1 from unnest(c.combina_con) x join renombre r on r.viejo = x);

-- Inventario de la Calculadora: filament_stock[].color
update public.empresa_docs d
set data = jsonb_set(d.data, '{filament_stock}', (
  select jsonb_agg(
    case when r.nuevo is null then s else jsonb_set(s, '{color}', to_jsonb(r.nuevo)) end
    order by o)
  from jsonb_array_elements(d.data->'filament_stock') with ordinality e(s, o)
  left join renombre r on r.viejo = s->>'color'
))
where d.empresa = '3dcc' and d.doc = 'inventory'
  and jsonb_typeof(d.data->'filament_stock') = 'array'
  and jsonb_array_length(d.data->'filament_stock') > 0;

-- Colores cargados por impresora: purge_config.active_by_printer[impresora][]
update public.empresa_docs d
set data = jsonb_set(d.data, '{purge_config,active_by_printer}', (
  select coalesce(jsonb_object_agg(k, case when jsonb_typeof(v) <> 'array' then v else (
    select coalesce(jsonb_agg(n order by o), '[]')
    from (
      select coalesce(r.nuevo, x) as n, min(u.o) as o
      from jsonb_array_elements_text(v) with ordinality u(x, o)
      left join renombre r on r.viejo = u.x
      group by 1
    ) t
  ) end), '{}')
  from jsonb_each(d.data->'purge_config'->'active_by_printer') a(k, v)
))
where d.empresa = '3dcc' and d.doc = 'config'
  and jsonb_typeof(d.data->'purge_config'->'active_by_printer') = 'object';

drop table renombre;
