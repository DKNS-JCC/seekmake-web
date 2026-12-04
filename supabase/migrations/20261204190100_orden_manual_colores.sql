-- Los colores se ordenan solos por subgrupo y tono (lib/color-orden.ts). Un
-- material marcado aquí usa en su lugar el `orden` de sus colores, puesto a
-- mano en /admin/filamentos.
alter table public.filamentos add column if not exists orden_manual boolean not null default false;
