'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import { acabadoLabel, type Acabado, type Color, type Filamento } from '@/lib/types';
import { Drawer } from '../_components/Drawer';
import { Field, inputStyle } from '../_components/Field';
import { ColorEditor } from '../_components/ColorEditor';
import { colorPreviewStyle, esMulticolor, paleta } from '@/lib/color-preview';
import { grupoDe, ordenarColores } from '@/lib/color-orden';
import { SaveButton, SaveState } from '../_components/SaveButton';
import { AdminCabecera } from '../_components/AdminNav';
import { useConfirm } from '../_components/useConfirm';
import './filamentos.css';
import { mensajeDeError } from '@/lib/errors';
import { activable } from '@/lib/a11y';
import { useAdminAuth, AccesoDenegado } from '../_components/useAdminAuth';
import { ErrorBanner } from '../_components/ErrorBanner';

const ACABADOS: Acabado[] = [
  'Metálico',
  'Fluorescente',
  'Translucido',
  'Textura',
  'Brillante',
  'Purpurina',
  'Mate',
  'Flexible'
];

type ColorDraft = Omit<Color, 'id'>;

const emptyColorDraft = (filamento_id: string, orden: number): ColorDraft => ({
  filamento_id,
  nombre: 'Nuevo color',
  hex: '#cccccc',
  muestra_colores: [],
  muestra_tipo: 'solido',
  texto: 'black',
  acabado: null,
  combina_con: [],
  oferta: false,
  agotado: false,
  orden
});

export default function AdminFilamentos() {
  const [filamentos, setFilamentos] = useState<Filamento[]>([]);
  const [colores, setColores] = useState<Color[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Color drawer state
  const [colorDraft, setColorDraft] = useState<ColorDraft | null>(null);
  const [editingColorId, setEditingColorId] = useState<string | null>(null);
  const [colorSave, setColorSave] = useState<SaveState>('idle');
  const [colorDirty, setColorDirty] = useState(false);

  // Filamento (material) drawer state
  const [matDraft, setMatDraft] = useState<Omit<Filamento, 'id' | 'orden_manual'> | null>(null);
  const [editingMatId, setEditingMatId] = useState<string | null>(null);
  const [matSave, setMatSave] = useState<SaveState>('idle');
  const [matDirty, setMatDirty] = useState(false);

  const { authed, supabase } = useAdminAuth();
  const { confirmar, dialogo } = useConfirm();

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh() {
    setLoading(true);
    const s = supabase();
    const [fres, cres] = await Promise.all([
      s.from('filamentos').select('*').order('orden'),
      s.from('colores').select('*').order('orden')
    ]);
    if (fres.error) setError(mensajeDeError(fres.error, 'No se pudieron cargar los materiales'));
    if (cres.error) setError(mensajeDeError(cres.error, 'No se pudieron cargar los colores'));
    setFilamentos(fres.data ?? []);
    setColores(cres.data ?? []);
    if (!active && fres.data?.[0]) setActive(fres.data[0].id);
    setLoading(false);
  }

  // ───────── Material CRUD via drawer ─────────

  function startMatCreate() {
    setMatDraft({
      material: '',
      nombre: '',
      descripcion: '',
      orden: filamentos.length
    });
    setEditingMatId(null);
    setMatSave('idle');
    setMatDirty(false);
  }

  function startMatEdit(f: Filamento) {
    setMatDraft({
      material: f.material,
      nombre: f.nombre,
      descripcion: f.descripcion,
      orden: f.orden
    });
    setEditingMatId(f.id);
    setMatSave('idle');
    setMatDirty(false);
  }

  async function saveMat() {
    if (!matDraft) return;
    setMatSave('saving');
    setError(null);
    const res = editingMatId
      ? await supabase().from('filamentos').update(matDraft).eq('id', editingMatId)
      : await supabase().from('filamentos').insert(matDraft).select().single();
    if (res.error) {
      setError(mensajeDeError(res.error, 'No se pudo guardar el material'));
      setMatSave('error');
      return;
    }
    setMatSave('saved');
    setMatDirty(false);
    await refresh();
    if (!editingMatId && 'data' in res && res.data && 'id' in res.data) {
      setActive(res.data.id as string);
    }
    setTimeout(() => {
      setMatDraft(null);
      setEditingMatId(null);
    }, 800);
  }

  async function deleteFilamento(f: Filamento) {
    if (
      !(await confirmar({
        mensaje: `¿Eliminar el material ${f.material}?`,
        detalle: 'Se borrarán también todos sus colores. No se puede deshacer.'
      }))
    ) {
      return;
    }
    const { error } = await supabase().from('filamentos').delete().eq('id', f.id);
    if (error) setError(mensajeDeError(error, 'No se pudo borrar el material'));
    await refresh();
  }

  // ───────── Color CRUD via drawer ─────────

  function startColorCreate() {
    if (!active) return;
    setColorDraft(
      emptyColorDraft(
        active,
        colores.filter((c) => c.filamento_id === active).length
      )
    );
    setEditingColorId(null);
    setColorSave('idle');
    setColorDirty(false);
  }

  function startColorEdit(c: Color) {
    setColorDraft({
      filamento_id: c.filamento_id,
      nombre: c.nombre,
      hex: c.hex,
      muestra_colores: c.muestra_colores ?? [],
      muestra_tipo: c.muestra_tipo ?? 'solido',
      texto: c.texto,
      acabado: c.acabado,
      combina_con: c.combina_con,
      oferta: c.oferta,
      agotado: c.agotado ?? false,
      orden: c.orden
    });
    setEditingColorId(c.id);
    setColorSave('idle');
    setColorDirty(false);
  }

  function patchColor<K extends keyof ColorDraft>(k: K, v: ColorDraft[K]) {
    if (!colorDraft) return;
    setColorDraft({ ...colorDraft, [k]: v });
    setColorDirty(true);
  }

  async function saveColor() {
    if (!colorDraft) return;
    setColorSave('saving');
    setError(null);
    // A solid colour never carries a palette; a multicolour one always starts
    // on its base hex, so the swatch and the 3D material agree.
    const tones = colorDraft.muestra_colores.filter(Boolean);
    const multi = colorDraft.muestra_tipo !== 'solido' && tones.length > 1;
    const payload: ColorDraft = {
      ...colorDraft,
      muestra_tipo: multi ? colorDraft.muestra_tipo : 'solido',
      muestra_colores: multi ? tones : [],
      hex: multi ? tones[0] : colorDraft.hex
    };
    const res = editingColorId
      ? await supabase().from('colores').update(payload).eq('id', editingColorId)
      : await supabase().from('colores').insert(payload);
    if (res.error) {
      setError(mensajeDeError(res.error, 'No se pudo guardar el color'));
      setColorSave('error');
      return;
    }
    setColorSave('saved');
    setColorDirty(false);
    await refresh();
    setTimeout(() => {
      setColorDraft(null);
      setEditingColorId(null);
    }, 800);
  }

  // Mover un color dentro de su subgrupo pasa el material a orden a mano: se
  // guarda la posición de todos sus colores tal y como se ven ahora.
  async function moverColor(c: Color, paso: -1 | 1) {
    if (!active) return;
    const lista = ordenarColores(colores.filter((x) => x.filamento_id === active), filamentos);
    const i = lista.findIndex((x) => x.id === c.id);
    const j = i + paso;
    if (!lista[j] || grupoDe(lista[j]) !== grupoDe(c)) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    const pos = new Map(lista.map((x, k) => [x.id, k]));
    const cambian = lista.filter((x, k) => x.orden !== k);
    setColores((p) => p.map((x) => (pos.has(x.id) ? { ...x, orden: pos.get(x.id)! } : x)));
    setFilamentos((p) => p.map((f) => (f.id === active ? { ...f, orden_manual: true } : f)));
    const s = supabase();
    const res = await Promise.all([
      ...cambian.map((x) => s.from('colores').update({ orden: pos.get(x.id)! }).eq('id', x.id)),
      s.from('filamentos').update({ orden_manual: true }).eq('id', active)
    ]);
    const err = res.find((r) => r.error)?.error;
    if (err) {
      setError(mensajeDeError(err, 'No se pudo guardar el orden'));
      await refresh();
    }
  }

  async function ordenAutomatico() {
    if (!active) return;
    setFilamentos((p) => p.map((f) => (f.id === active ? { ...f, orden_manual: false } : f)));
    const { error } = await supabase().from('filamentos').update({ orden_manual: false }).eq('id', active);
    if (error) {
      setError(mensajeDeError(error, 'No se pudo volver al orden automático'));
      await refresh();
    }
  }

  async function deleteColor(c: Color) {
    if (!(await confirmar({ mensaje: `¿Eliminar el color "${c.nombre}"?` }))) return;
    const { error } = await supabase().from('colores').delete().eq('id', c.id);
    if (error) setError(mensajeDeError(error, 'No se pudo borrar el color'));
    await refresh();
  }

  // ───────── Render ─────────

  if (authed === false) return <AccesoDenegado />;

  const activeFilamento = filamentos.find((f) => f.id === active);
  const visibleColors = ordenarColores(colores.filter((c) => c.filamento_id === active), filamentos);
  const colorsInSameMaterial = visibleColors;

  return (
    <div>
      {dialogo}
      <AdminCabecera
        titulo="Filamentos y colores"
        acciones={
          <>
          <button type="button" className="btn-primary" onClick={startMatCreate}>
            + Material
          </button>
          </>
        }
      />

      {error && <ErrorBanner>{error}</ErrorBanner>}

      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Cargando…</p>
      ) : filamentos.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>
          Crea un material para empezar.
        </p>
      ) : (
        <div className="filamentos-layout">
          <aside className="filamentos-aside">
            {filamentos.map((f) => (
              <button
                type="button"
                key={f.id}
                onClick={() => setActive(f.id)}
                className={'filamento-pill' + (active === f.id ? ' active' : '')}
              >
                <div className="filamento-pill-name">{f.material}</div>
                <div className="filamento-pill-meta">
                  {colores.filter((c) => c.filamento_id === f.id).length}{' '}
                  {colores.filter((c) => c.filamento_id === f.id).length === 1
                    ? 'color'
                    : 'colores'}
                </div>
              </button>
            ))}
          </aside>

          <section>
            {activeFilamento && (
              <>
                <div
                  style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--r)',
                    padding: 20,
                    marginBottom: 24,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap'
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontFamily: "'Bebas Neue', sans-serif",
                        fontSize: 32,
                        lineHeight: 1
                      }}
                    >
                      {activeFilamento.nombre}
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        color: 'var(--muted)',
                        marginTop: 6
                      }}
                    >
                      {activeFilamento.descripcion || (
                        <em>Sin descripción</em>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => startMatEdit(activeFilamento)}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFilamento(activeFilamento)}
                      style={{ ...btnLink, color: '#dc2626' }}
                    >
                      Borrar
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 16
                  }}
                >
                  <h2
                    style={{
                      fontFamily: "'Bebas Neue', sans-serif",
                      fontSize: 28
                    }}
                  >
                    Colores
                    <span
                      style={{
                        fontFamily: "'IBM Plex Mono', monospace",
                        fontSize: 11,
                        color: 'var(--muted)',
                        marginLeft: 10,
                        letterSpacing: '0.12em'
                      }}
                    >
                      {visibleColors.length}
                    </span>
                  </h2>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={startColorCreate}
                  >
                    + Color
                  </button>
                </div>

                <p className="fil-orden">
                  {activeFilamento?.orden_manual ? (
                    <>
                      Orden a mano.{' '}
                      <button type="button" style={btnLink} onClick={ordenAutomatico}>
                        Volver al orden automático
                      </button>
                    </>
                  ) : (
                    'Se ordenan solos por tipo y tono. Usa las flechas para cambiar alguno a mano.'
                  )}
                </p>

                <div className="color-grid">
                  {visibleColors.map((c, i) => (
                    <Fragment key={c.id}>
                    {grupoDe(c) !== (i > 0 ? grupoDe(visibleColors[i - 1]) : null) && (
                      <h3 className="fil-grupo">{grupoDe(c)}</h3>
                    )}
                    <article
                      className="color-card"
                      {...activable(() => startColorEdit(c), `Editar el color ${c.nombre}`)}
                    >
                      <div
                        className="color-swatch"
                        style={colorPreviewStyle(c)}
                      >
                        <div className="color-tags">
                          {c.oferta && <span className="color-badge">OFERTA</span>}
                          {c.agotado && (
                            <span className="color-badge agotado">AGOTADO</span>
                          )}
                        </div>
                        {c.acabado && (
                          <span className="color-acabado">{acabadoLabel(c.acabado)}</span>
                        )}
                      </div>
                      <div className="color-info">
                        <div className="color-name">{c.nombre}</div>
                        <div className="color-hex">
                          {esMulticolor(c)
                            ? `${paleta(c).length} tonos · ${c.muestra_tipo}`
                            : c.hex}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteColor(c);
                        }}
                        aria-label="Borrar color"
                        className="color-delete"
                      >
                        ×
                      </button>
                      <div className="color-mover">
                        <button
                          type="button"
                          aria-label={`Mover ${c.nombre} antes`}
                          disabled={i === 0 || grupoDe(visibleColors[i - 1]) !== grupoDe(c)}
                          onClick={(e) => {
                            e.stopPropagation();
                            moverColor(c, -1);
                          }}
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          aria-label={`Mover ${c.nombre} después`}
                          disabled={!visibleColors[i + 1] || grupoDe(visibleColors[i + 1]) !== grupoDe(c)}
                          onClick={(e) => {
                            e.stopPropagation();
                            moverColor(c, 1);
                          }}
                        >
                          →
                        </button>
                      </div>
                    </article>
                    </Fragment>
                  ))}
                  {visibleColors.length === 0 && (
                    <p
                      style={{
                        color: 'var(--muted)',
                        gridColumn: '1 / -1',
                        textAlign: 'center',
                        padding: '24px 0'
                      }}
                    >
                      Sin colores. Añade uno con el botón.
                    </p>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* ───────── Material drawer ───────── */}
      <Drawer
        open={!!matDraft}
        onClose={() => setMatDraft(null)}
        error={error}
        dirty={matDirty}
        title={editingMatId ? 'Editar material' : 'Nuevo material'}
        footer={
          <>
            <button
              type="button"
              className="btn-outline"
              onClick={() => setMatDraft(null)}
            >
              Cerrar
            </button>
            <SaveButton onClick={saveMat} state={matSave} dirty={matDirty} />
          </>
        }
      >
        {matDraft && (
          <>
            <Field label="Nombre completo">
              <input
                value={matDraft.nombre}
                onChange={(e) => {
                  setMatDraft({ ...matDraft, nombre: e.target.value });
                  setMatDirty(true);
                }}
                style={inputStyle}
                placeholder="PLA"
              />
            </Field>
            <Field label="Descripción">
              <textarea
                rows={4}
                value={matDraft.descripcion}
                onChange={(e) => {
                  setMatDraft({ ...matDraft, descripcion: e.target.value });
                  setMatDirty(true);
                }}
                style={{ ...inputStyle, resize: 'vertical' }}
              />
            </Field>
            <Field label="Orden" hint="Posición en la lista pública (menor = primero)">
              <input
                type="number"
                value={matDraft.orden}
                onChange={(e) => {
                  setMatDraft({ ...matDraft, orden: parseInt(e.target.value, 10) || 0 });
                  setMatDirty(true);
                }}
                style={inputStyle}
              />
            </Field>
          </>
        )}
      </Drawer>

      {/* ───────── Color drawer ───────── */}
      <Drawer
        open={!!colorDraft}
        onClose={() => setColorDraft(null)}
        error={error}
        dirty={colorDirty}
        title={editingColorId ? 'Editar color' : 'Nuevo color'}
        footer={
          <>
            <button
              type="button"
              className="btn-outline"
              onClick={() => setColorDraft(null)}
            >
              Cerrar
            </button>
            <SaveButton onClick={saveColor} state={colorSave} dirty={colorDirty} />
          </>
        }
      >
        {colorDraft && (
          <>
            <Field label="Color">
              <ColorEditor
                value={{
                  hex: colorDraft.hex,
                  muestra_colores: colorDraft.muestra_colores,
                  muestra_tipo: colorDraft.muestra_tipo
                }}
                acabado={colorDraft.acabado}
                onChange={(next) => {
                  setColorDraft({ ...colorDraft, ...next });
                  setColorDirty(true);
                }}
              />
            </Field>

            <Field label="Nombre">
              <input
                value={colorDraft.nombre}
                onChange={(e) => patchColor('nombre', e.target.value)}
                style={inputStyle}
              />
            </Field>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <Field label="Acabado">
                <select
                  value={colorDraft.acabado ?? ''}
                  onChange={(e) =>
                    patchColor(
                      'acabado',
                      (e.target.value || null) as Acabado | null
                    )
                  }
                  style={inputStyle}
                >
                  <option value="">— Sin acabado —</option>
                  {ACABADOS.map((a) => (
                    <option key={a} value={a}>
                      {acabadoLabel(a)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Color de texto" hint="Sobre el swatch">
                <select
                  value={colorDraft.texto}
                  onChange={(e) =>
                    patchColor('texto', e.target.value as 'black' | 'white')
                  }
                  style={inputStyle}
                >
                  <option value="black">Oscuro</option>
                  <option value="white">Claro</option>
                </select>
              </Field>
            </div>

            <Field label="Etiquetas">
              <div style={{ display: 'grid', gap: 8 }}>
                <label style={checkboxRow}>
                  <input
                    type="checkbox"
                    checked={colorDraft.oferta}
                    onChange={(e) => patchColor('oferta', e.target.checked)}
                  />
                  <span style={{ fontSize: 13 }}>Mostrar etiqueta "OFERTA"</span>
                </label>
                <label style={checkboxRow}>
                  <input
                    type="checkbox"
                    checked={colorDraft.agotado}
                    onChange={(e) => patchColor('agotado', e.target.checked)}
                  />
                  <span style={{ fontSize: 13 }}>
                    Mostrar etiqueta "AGOTADO"
                    <span style={{ display: 'block', color: 'var(--muted)', fontSize: 11 }}>
                      Sigue visible en el muestrario, pero no se puede elegir en el tasador.
                    </span>
                  </span>
                </label>
              </div>
            </Field>

            <Field
              label="Combina con"
              hint="Colores del mismo material que combinan bien"
            >
              <CombinaConPicker
                value={colorDraft.combina_con}
                options={colorsInSameMaterial.filter(
                  (c) => c.id !== editingColorId
                )}
                onChange={(v) => patchColor('combina_con', v)}
              />
            </Field>
          </>
        )}
      </Drawer>
    </div>
  );
}

function CombinaConPicker({
  value,
  options,
  onChange
}: {
  value: string[];
  options: Color[];
  onChange: (v: string[]) => void;
}) {
  const selectedSet = useMemo(() => new Set(value), [value]);

  const toggle = (nombre: string) => {
    if (selectedSet.has(nombre)) {
      onChange(value.filter((v) => v !== nombre));
    } else {
      onChange([...value, nombre]);
    }
  };

  if (options.length === 0) {
    return (
      <div style={{ color: 'var(--muted)', fontSize: 13, fontStyle: 'italic' }}>
        Crea más colores en este material para poder combinarlos.
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
        gap: 6
      }}
    >
      {options.map((c) => {
        const on = selectedSet.has(c.nombre);
        return (
          <button
            type="button"
            key={c.id}
            onClick={() => toggle(c.nombre)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: 6,
              border: '1px solid ' + (on ? 'var(--accent)' : 'var(--border)'),
              background: on ? 'var(--accent-dim)' : 'var(--surface)',
              borderRadius: 'var(--r)',
              cursor: 'pointer',
              transition: 'all 0.15s',
              textAlign: 'left'
            }}
          >
            <span
              style={{
                width: 20,
                height: 20,
                borderRadius: 4,
                ...colorPreviewStyle(c),
                border: '1px solid var(--border)',
                flexShrink: 0
              }}
            />
            <span
              style={{
                fontSize: 11,
                color: 'var(--text)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
            >
              {c.nombre}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const checkboxRow: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 8,
  padding: '10px 12px',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r)',
  background: 'var(--surface)',
  cursor: 'pointer'
};

const btnLink: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: 'var(--text)',
  padding: '8px 16px',
  fontFamily: "'IBM Plex Mono', monospace",
  fontSize: 11,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  cursor: 'pointer'
};
