import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Filter, Search, Sparkles } from 'lucide-react';
import type { BranchId, MonthKey, Movement } from '../types/accounting';
import { BRANCHES, MONTHS, formatEuro, isInternalTransferCategory } from '../utils/formatters';

interface Props {
  movements: Movement[];
  onUpdateMovement: (updated: Movement) => void;
  onAutoFixAllAnomalies: () => void;
}

const PAGE_SIZE = 80;

export const MovementsLedgerView: React.FC<Props> = ({
  movements,
  onUpdateMovement,
  onAutoFixAllAnomalies,
}) => {
  const [search, setSearch] = useState('');
  const [filterSeu, setFilterSeu] = useState<BranchId | 'ALL'>('ALL');
  const [filterMes, setFilterMes] = useState<MonthKey | 'ALL'>('ALL');
  const [filterInternal, setFilterInternal] = useState<'ALL' | 'COMPUTABLE' | 'EXCLUDED'>('ALL');
  const [onlyAnomalies, setOnlyAnomalies] = useState(false);
  const [page, setPage] = useState(1);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftConcepte, setDraftConcepte] = useState('');
  const [draftCodi, setDraftCodi] = useState('');
  const [draftMes, setDraftMes] = useState<MonthKey>('enero');

  const uniqueConcepts = useMemo(
    () =>
      Array.from(new Set(movements.map((m) => m.concepte).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'es')
      ),
    [movements]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (filterSeu !== 'ALL' && m.seu !== filterSeu) return false;
      if (filterMes !== 'ALL' && m.mes !== filterMes) return false;
      if (filterInternal === 'COMPUTABLE' && m.isInternalTransfer) return false;
      if (filterInternal === 'EXCLUDED' && !m.isInternalTransfer) return false;
      if (onlyAnomalies && m.anomalies.length === 0) return false;
      if (q) {
        const hay = `${m.sourceName} ${m.banc} ${m.descripcio} ${m.concepte} ${m.codi}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movements, search, filterSeu, filterMes, filterInternal, onlyAnomalies]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const anomaliesCount = movements.filter((m) => m.anomalies.length > 0).length;

  const totals = useMemo(() => {
    let ent = 0;
    let sor = 0;
    for (const m of filtered) {
      ent += m.entrada;
      sor += m.sortida;
    }
    return {
      ent: Math.round(ent * 100) / 100,
      sor: Math.round(sor * 100) / 100,
    };
  }, [filtered]);

  function beginEdit(m: Movement) {
    setEditingId(m.id);
    setDraftConcepte(m.concepte);
    setDraftCodi(m.codi);
    setDraftMes(m.mes);
  }

  function saveEdit(m: Movement) {
    onUpdateMovement({
      ...m,
      concepte: draftConcepte,
      codi: draftCodi,
      mes: draftMes,
      mesRaw: draftMes,
      isInternalTransfer: isInternalTransferCategory(draftCodi, draftConcepte),
      anomalies: [],
    });
    setEditingId(null);
  }

  return (
    <div className="stack-lg">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Libro Consolidado de Movimientos (Hoja Consolidados)</h2>
            <p className="card-subtitle">
              {filtered.length.toLocaleString('es-ES')} de {movements.length.toLocaleString('es-ES')} movimientos · Entradas filtradas:{' '}
              <strong>{formatEuro(totals.ent)}</strong> · Salidas filtradas: <strong>{formatEuro(totals.sor)}</strong>
            </p>
          </div>
          {anomaliesCount > 0 && (
            <button className="btn btn-primary btn-sm" onClick={onAutoFixAllAnomalies}>
              <Sparkles size={14} /> Normalizar {anomaliesCount} anomalías (fechas/meses)
            </button>
          )}
        </div>

        {/* Barra de filtros */}
        <div
          className="card-body"
          style={{ borderBottom: '1px solid var(--border)', background: '#fafbfd' }}
        >
          <div className="row-wrap">
            <div style={{ position: 'relative', flex: '1 1 240px' }}>
              <Search
                size={15}
                color="#64748b"
                style={{ position: 'absolute', left: 10, top: 10 }}
              />
              <input
                className="input-control"
                style={{ width: '100%', paddingLeft: 32 }}
                placeholder="Buscar por fichero, banco, descripción, código o concepto..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <select
              className="select-control"
              value={filterSeu}
              onChange={(e) => {
                setFilterSeu(e.target.value as BranchId | 'ALL');
                setPage(1);
              }}
            >
              <option value="ALL">Todas las sedes</option>
              {BRANCHES.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.id} · {b.fullName}
                </option>
              ))}
            </select>

            <select
              className="select-control"
              value={filterMes}
              onChange={(e) => {
                setFilterMes(e.target.value as MonthKey | 'ALL');
                setPage(1);
              }}
            >
              <option value="ALL">Todos los meses</option>
              {MONTHS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              className="select-control"
              value={filterInternal}
              onChange={(e) => {
                setFilterInternal(e.target.value as 'ALL' | 'COMPUTABLE' | 'EXCLUDED');
                setPage(1);
              }}
            >
              <option value="ALL">Todos los tipos</option>
              <option value="COMPUTABLE">Solo computables en SALDO TOTAL</option>
              <option value="EXCLUDED">Solo Entre Bancs / SEUS (excluidos)</option>
            </select>

            <label
              style={{
                fontSize: 13,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={onlyAnomalies}
                onChange={(e) => {
                  setOnlyAnomalies(e.target.checked);
                  setPage(1);
                }}
              />
              <Filter size={13} /> Solo anomalías ({anomaliesCount})
            </label>
          </div>
        </div>

        <datalist id="conceptes-catalog">
          {uniqueConcepts.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>

        <div className="table-scroll">
          <table className="fin-table">
            <thead>
              <tr>
                <th>Fichero origen (Source.Name)</th>
                <th style={{ textAlign: 'left' }}>Sede</th>
                <th style={{ textAlign: 'left' }}>Mes</th>
                <th style={{ textAlign: 'left' }}>Fecha</th>
                <th style={{ textAlign: 'left' }}>Cód.</th>
                <th style={{ textAlign: 'left' }}>Descripción</th>
                <th style={{ textAlign: 'left' }}>Concepto (CONCEPTE)</th>
                <th>Entrada</th>
                <th>Salida</th>
                <th>Saldo</th>
                <th style={{ textAlign: 'left' }}>Regla / Acción</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((m) => {
                const isEditing = editingId === m.id;
                return (
                  <tr key={m.id}>
                    <td title={m.sourceName}>{m.sourceName}</td>
                    <td style={{ textAlign: 'left' }}>{m.seu}</td>
                    <td style={{ textAlign: 'left', textTransform: 'capitalize' }}>
                      {isEditing ? (
                        <select
                          className="select-control"
                          style={{ padding: '2px 6px', fontSize: 12 }}
                          value={draftMes}
                          onChange={(e) => setDraftMes(e.target.value as MonthKey)}
                        >
                          {MONTHS.map((mo) => (
                            <option key={mo.key} value={mo.key}>
                              {mo.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        m.mes
                      )}
                    </td>
                    <td style={{ textAlign: 'left' }}>{m.data || '—'}</td>
                    <td style={{ textAlign: 'left' }}>
                      {isEditing ? (
                        <input
                          className="input-control"
                          style={{ width: 70, padding: '2px 6px', fontSize: 12 }}
                          value={draftCodi}
                          onChange={(e) => setDraftCodi(e.target.value)}
                        />
                      ) : (
                        m.codi || '—'
                      )}
                    </td>
                    <td
                      style={{
                        textAlign: 'left',
                        maxWidth: 260,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title={m.descripcio}
                    >
                      {m.descripcio || '—'}
                    </td>
                    <td style={{ textAlign: 'left' }}>
                      {isEditing ? (
                        <input
                          list="conceptes-catalog"
                          className="input-control"
                          style={{ width: 220, padding: '2px 6px', fontSize: 12 }}
                          value={draftConcepte}
                          onChange={(e) => setDraftConcepte(e.target.value)}
                        />
                      ) : (
                        m.concepte
                      )}
                    </td>
                    <td style={{ color: m.entrada ? 'var(--success)' : '#94a3b8' }}>
                      {m.entrada ? formatEuro(m.entrada) : '—'}
                    </td>
                    <td style={{ color: m.sortida ? 'var(--danger)' : '#94a3b8' }}>
                      {m.sortida ? formatEuro(m.sortida) : '—'}
                    </td>
                    <td>{formatEuro(m.totales)}</td>
                    <td style={{ textAlign: 'left' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {m.isInternalTransfer && (
                          <span className="badge badge-warn">Excluido cuadre</span>
                        )}
                        {m.anomalies.length > 0 && (
                          <span
                            className="badge badge-danger"
                            title={m.anomalies.join(' · ')}
                          >
                            <AlertTriangle size={11} /> Aviso
                          </span>
                        )}
                        {isEditing ? (
                          <button className="btn btn-sm btn-primary" onClick={() => saveEdit(m)}>
                            <Check size={12} /> Guardar
                          </button>
                        ) : (
                          <button className="btn btn-sm" onClick={() => beginEdit(m)}>
                            Editar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Paginación */}
        <div
          className="card-header"
          style={{ borderTop: '1px solid var(--border)', borderBottom: 'none' }}
        >
          <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
            Página {safePage} de {totalPages}
          </span>
          <div className="row-wrap">
            <button
              className="btn btn-sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Anterior
            </button>
            <button
              className="btn btn-sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
