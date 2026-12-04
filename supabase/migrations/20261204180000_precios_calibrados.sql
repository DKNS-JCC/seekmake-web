-- ============================================================================
-- Precios calibrados con los pedidos reales (diciembre 2026).
--
-- En los 70 pedidos de la Calculadora sin diseño de verdad, lo que los
-- clientes aceptaron (más del 90 % de los presupuestos) se explica con
-- ~0,034 €/g + ~1,51 €/h, mientras el tasador cobraba 0,051 €/g + 0,80 €/h:
-- 1,31 veces menos de lo que el taller cobra a mano. El material ya estaba
-- bien; faltaba la hora.
--
-- 1. Tasador (quote_settings):
--    - calculadora.mano_obra_h = 0,50 €/h por hora de impresión, sin markup
--      (como el diseño y el post-procesado de la Calculadora). La hora pasa
--      de 0,80 a 1,30 €/h, algo por debajo de lo calibrado para no castigar
--      las impresiones largas, que es donde la web pierde clientes.
--    - Descuento por cantidad solo un 5 % desde 50 uds: los lotes ya se
--      cobran por cama (las copias comparten horas) y el 5/10/15 % de antes
--      descontaba dos veces.
--    - El fijo multicolor (1 €/color extra) pasa a ser por cama (código en
--      _shared/precios.ts): una pieza suelta paga lo mismo y un lote de
--      llaveros deja de pagarlo una vez por llavero.
--    - Fuera la clave «Nylon » (con espacio), que daba densidad 1,24 en vez
--      de 1,14 y encarecía el nylon un 9 %; el filamento pasa a «Nylon».
-- 2. Pedido mínimo 6 € (en la config de la Calculadora: el trigger de
--    20261123150000 lo copia al tasador). Con 5,80 € casi todos pagaban 6.
-- 3. Cupones: NAVI10 acaba el 10/12 (en plena campaña las plazas se llenan
--    solas y el descuento solo resta margen); PERDON15 se limita a los 26
--    correos de disculpa que se mandaron.
-- 4. Catálogo: ningún producto por debajo del mínimo ni de su propio precio
--    de tasador; litofanía, diseño y réplica al nivel de mercado; los
--    llaveros con precio en vez de «a consultar». Los nombres no cambian
--    (forman la URL de cada producto).
-- ============================================================================

-- 2 va primero: al guardar la config, aplicar_costes_calculadora() reescribe
-- quote_settings y minimo_de_calculadora() le copia el mínimo.
update public.empresa_docs
   set data = jsonb_set(data, '{global_config,precio_minimo}', '6'::jsonb)
 where empresa = '3dcc' and doc = 'config';

update public.quote_settings
   set config = jsonb_set(jsonb_set(jsonb_set(jsonb_set(
         config #- '{materiales,Nylon }',
         '{calculadora,mano_obra_h}', '0.5'::jsonb),
         '{descuentos_cantidad}', '[{"min": 50, "pct": 5}]'::jsonb),
         '{recargo_multicolor,por_color_extra}', '1'::jsonb),
         '{precio_minimo}', '6'::jsonb)
 where id = 1;

update public.filamentos set material = 'Nylon' where material = 'Nylon ';

update public.cupones set valido_hasta = '2026-12-10' where codigo = 'NAVI10';
update public.cupones set max_usos = 26 where codigo = 'PERDON15';

update public.productos as p
   set precio = v.precio, updated_at = now()
  from (values
    (1, 6),     -- Impresión desde tu archivo (= pedido mínimo)
    (2, 25),    -- Diseño 3D a medida
    (3, 20),    -- Réplica de pieza rota
    (4, 15),    -- Litofanía
    (10, 11),   -- Maceta hexagonal
    (11, 39),   -- Lámpara geométrica (impresión + casquillo, cable y base)
    (12, 15),   -- Gridfinity, ahora pack de 4
    (20, 6),    -- Llavero con nombre
    (33, 15),   -- Soporte de mandos
    (40, 10),   -- Adaptador de manguera (a medida)
    (42, 8),    -- Pinzas cierra-bolsas
    (50, 1.9)   -- Llaveros corporativos, por unidad
  ) as v(legacy_id, precio)
 where p.legacy_id = v.legacy_id;

update public.productos
   set descripcion = 'Imprimimos tu archivo STL, 3MF u OBJ en PLA, PETG, ASA, TPU o nylon, en el color que elijas del muestrario. Sube el modelo al calculador de precio y tendrás el presupuesto al momento, sin esperar respuesta. Piezas de hasta 22 cm por lado, impresas en Salamanca y enviadas a toda España o recogidas en mano.',
       material = 'A elegir (PLA, PETG, ASA, TPU, nylon)',
       dimensiones = 'Hasta 22 cm por lado'
 where legacy_id = 1;

update public.productos
   set descripcion = 'Pack de 4 cubetas Gridfinity 2x2 impresas en 3D para ordenar cajones, el taller y el escritorio. Compatibles con cualquier base del estándar Gridfinity: combina módulos de distintos tamaños y alturas hasta llenar el cajón sin huecos. Ideales para tornillería, componentes electrónicos, herramientas pequeñas y material de oficina.',
       dimensiones = '4 módulos de 84x84x40 mm',
       peso = '140 g (pack de 4)'
 where legacy_id = 12;

update public.productos
   set descripcion = 'Llaveros corporativos con el logo de tu empresa, club o asociación, impresos en 3D a dos colores. Desde 1,90 € la unidad, con un pedido mínimo de 25: ideales para eventos, ferias, regalos a clientes y merchandising. Como los que hicimos para el Vespa Club de Valladolid, que ves en la foto.'
 where legacy_id = 50;
