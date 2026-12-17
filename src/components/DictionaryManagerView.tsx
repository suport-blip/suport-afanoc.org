import React, { useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  FileUp,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  MEMORIA_GASTOS_CATEGORIES,
  MEMORIA_INGRESOS_CATEGORIES,
  getDefaultDictionary,
  getEffectiveDictionary,
  parseDictionaryFromExcel,
} from '../engine/memoriaEngine';
import type { AccountingState, DictionaryEntry } from '../types/accounting';

interface Props {
  state: AccountingState;
  onSaveDictionaryEntries: (entries: DictionaryEntry[], replaceAll?: boolean) => void;
  onResetDictionary: () => void;
}

const ALL_CATEGORIES = [
  ...MEMORIA_INGRESOS_CATEGORIES,
  ...MEMORIA_GASTOS_CATEGORIES,
];

export const DictionaryManagerView: React.FC<Props> = ({
  state,
  onSaveDictionaryEntries,
  onResetDictionary,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [filterTipo, setFilterTipo] = useState<'ALL' | DictionaryEntry['tipo']>('ALL');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftMemoria, setDraftMemoria] = useState('');
  const [draftTipo, setDraftTipo] = useState<DictionaryEntry['tipo']>('Ingreso');

  const [showAdd, setShowAdd] = useState(false);
  const [newConcepte, setNewConcepte] = useState('');
  const [newMemoria, setNewMemoria] = useState<string>(MEMORIA_INGRESOS_CATEGORIES[0]);
  const [newTipo, setNewTipo] = useState<DictionaryEntry['tipo']>('Ingreso');
  const [feedback, setFeedback] = useState<string | null>(null);

  const entries = useMemo(
    () => getEffectiveDictionary(state.memoriaDictionary),
    [state.memoriaDictionary]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (filterTipo !== 'ALL' && e.tipo !== filterTipo) return false;
      if (q) {
        return (
          e.concepte.toLowerCase().includes(q) ||
          e.memoria.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [entries, search, filterTipo]);

  function startEdit(e: DictionaryEntry) {
    setEditingKey(e.concepte);
    setDraftMemoria(e.memoria || ALL_CATEGORIES[0]);
    setDraftTipo(e.tipo);
  }

  function commitEdit(concepte: string) {
    onSaveDictionaryEntries([
      {
        concepte,
        memoria: draftTipo === 'Excluido' ? '' : draftMemoria,
        tipo: draftTipo,
        sourceYear: 'custom',
      },
    ]);
    setEditingKey(null);
    setFeedback(`Regla actualizada para "${concepte}".`);
  }

  function handleAdd(ev: React.FormEvent) {
    ev.preventDefault();
    if (!newConcepte.trim()) return;
    onSaveDictionaryEntries([
      {
        concepte: newConcepte.trim(),
        memoria: newTipo === 'Excluido' ? '' : newMemoria,
        tipo: newTipo,
        sourceYear: 'custom',
      },
    ]);
    setFeedback(`Regla añadida: "${newConcepte.trim()}".`);
    setNewConcepte('');
    setShowAdd(false);
  }

  function handleDeleteEntry(concepte: string) {
    const next = entries.filter(
      (e) => e.concepte.trim().toLowerCase() !== concepte.trim().toLowerCase()
    );
    onSaveDictionaryEntries(next, true);
    setFeedback(`Regla eliminada: "${concepte}".`);
  }

  async function handleImportExcel(file: File | undefined) {
    if (!file) return;
    const imported = await parseDictionaryFromExcel(file);
    if (imported.length > 0) {
      onSaveDictionaryEntries(imported, true);
      setFeedback(`Diccionario importado de "${file.name}": ${imported.length} reglas.`);
    }
  }

  const defaultCount = getDefaultDictionary().length;

  return (
    <div className="stack-lg">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <BookMarked size={18} color="var(--primary)" /> Diccionario de Conceptos · Memoria ({entries.length} reglas)
            </h2>
            <p className="card-subtitle">
              Consulta, edita o amplía la correlación entre <code>CONCEPTE</code> y <code>CONCEPTE MEMORIA</code>. Los cambios se aplican al instante en <strong>Dades Memòria</strong> y se guardan en tu ejercicio actual.
            </p>
          </div>
          <div className="row-wrap">
            <input
              ref={fileRef}
              type="file"
              accept=".xls,.xlsx"
              style={{ display: 'none' }}
              onChange={(e) => {
                void handleImportExcel(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>
              <FileUp size={14} /> Importar Excel
            </button>
            <button
              className="btn btn-sm"
              onClick={() => {
                onResetDictionary();
                setFeedback(`Restauradas las ${defaultCount} reglas base (2024 + 2023).`);
              }}
            >
              <RotateCcw size={14} /> Restaurar base
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => setShowAdd((v) => !v)}>
              <Plus size={14} /> Añadir regla
            </button>
          </div>
        </div>

        {feedback && (
          <div className="alert-box alert-success" style={{ margin: '12px 18px 0' }}>
            <span>{feedback}</span>
          </div>
        )}

        {showAdd && (
          <form
            onSubmit={handleAdd}
            style={{
              padding: 16,
              borderBottom: '1px solid var(--border)',
              background: '#f8fafc',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 10,
              alignItems: 'flex-end',
            }}
          >
            <div style={{ flex: '1 1 260px' }}>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                CONCEPTE exacto (extracto)
              </div>
              <input
                required
                className="input-control"
                style={{ width: '100%' }}
                placeholder="Ej. I- Campanya Nova 2026"
                value={newConcepte}
                onChange={(e) => setNewConcepte(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Tipo</div>
              <select
                className="select-control"
                value={newTipo}
                onChange={(e) => setNewTipo(e.target.value as DictionaryEntry['tipo'])}
              >
                <option value="Ingreso">Ingreso</option>
                <option value="Gasto">Gasto</option>
                <option value="Excluido">Excluido</option>
              </select>
            </div>
            <div style={{ flex: '1 1 240px' }}>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Concepto Memoria
              </div>
              <select
                className="select-control"
                style={{ width: '100%' }}
                value={newMemoria}
                disabled={newTipo === 'Excluido'}
                onChange={(e) => setNewMemoria(e.target.value)}
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-primary">
              Guardar regla
            </button>
          </form>
        )}

        {/* Buscador */}
        <div
          className="card-body"
          style={{ borderBottom: '1px solid var(--border)', background: '#fafbfd' }}
        >
          <div className="row-wrap">
            <div style={{ position: 'relative', flex: '1 1 260px' }}>
              <Search
                size={15}
                color="#64748b"
                style={{ position: 'absolute', left: 10, top: 10 }}
              />
              <input
                className="input-control"
                style={{ width: '100%', paddingLeft: 32 }}
                placeholder="Buscar por concepto o grupo de memoria..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="select-control"
              value={filterTipo}
              onChange={(e) => setFilterTipo(e.target.value as 'ALL' | DictionaryEntry['tipo'])}
            >
              <option value="ALL">Todos los tipos ({entries.length})</option>
              <option value="Ingreso">Ingreso</option>
              <option value="Gasto">Gasto</option>
              <option value="Excluido">Excluido (0)</option>
            </select>
          </div>
        </div>

        <div className="table-scroll">
          <table className="fin-table">
            <thead>
              <tr>
                <th>CONCEPTE</th>
                <th style={{ textAlign: 'left' }}>CONCEPTE MEMORIA</th>
                <th style={{ textAlign: 'left' }}>INGRESO / GASTO</th>
                <th style={{ textAlign: 'left' }}>Origen</th>
                <th style={{ textAlign: 'left' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => {
                const isEdit = editingKey === e.concepte;
                return (
                  <tr key={e.concepte}>
                    <td>
                      <strong>{e.concepte}</strong>
                    </td>
                    <td style={{ textAlign: 'left' }}>
                      {isEdit ? (
                        <select
                          className="select-control"
                          style={{ padding: '3px 6px', fontSize: 12 }}
                          value={draftMemoria}
                          disabled={draftTipo === 'Excluido'}
                          onChange={(ev) => setDraftMemoria(ev.target.value)}
                        >
                          {ALL_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      ) : e.tipo === 'Excluido' || !e.memoria ? (
                        <span style={{ color: '#94a3b8' }}>— (Excluido / Reparto)</span>
                      ) : (
                        e.memoria
                      )}
                    </td>
                    <td style={{ textAlign: 'left' }}>
                      {isEdit ? (
                        <select
                          className="select-control"
                          style={{ padding: '3px 6px', fontSize: 12 }}
                          value={draftTipo}
                          onChange={(ev) =>
                            setDraftTipo(ev.target.value as DictionaryEntry['tipo'])
                          }
                        >
                          <option value="Ingreso">Ingreso</option>
                          <option value="Gasto">Gasto</option>
                          <option value="Excluido">Excluido</option>
                        </select>
                      ) : (
                        <span
                          className={`badge ${
                            e.tipo === 'Ingreso'
                              ? 'badge-success'
                              : e.tipo === 'Gasto'
                                ? 'badge-danger'
                                : 'badge-neutral'
                          }`}
                        >
                          {e.tipo}
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: 'left' }}>
                      <span className="badge badge-neutral">
                        {e.sourceYear === 'custom' ? 'Editado' : `Dic. ${e.sourceYear ?? 2024}`}
                      </span>
                    </td>
                    <td style={{ textAlign: 'left' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {isEdit ? (
                          <button
                            className="btn btn-sm btn-primary"
                            onClick={() => commitEdit(e.concepte)}
                          >
                            <Check size={12} /> Guardar
                          </button>
                        ) : (
                          <button className="btn btn-sm" onClick={() => startEdit(e)}>
                            Editar
                          </button>
                        )}
                        <button
                          className="btn btn-sm"
                          onClick={() => handleDeleteEntry(e.concepte)}
                          title="Eliminar regla"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
