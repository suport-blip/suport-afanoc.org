import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  FileUp,
  Users,
} from 'lucide-react';
import {
  MEMORIA_GASTOS_CATEGORIES,
  MEMORIA_INGRESOS_CATEGORIES,
  computeDadesMemoria,
  parseDictionaryFromExcel,
} from '../engine/memoriaEngine';
import type {
  AccountingState,
  BranchId,
  DictionaryEntry,
  MonthKey,
} from '../types/accounting';
import { BRANCHES, MONTHS, formatEuro } from '../utils/formatters';

interface Props {
  state: AccountingState;
  onSaveDictionaryEntries: (entries: DictionaryEntry[], replaceAll?: boolean) => void;
}

const ALL_MEMORIA_CATEGORIES = [
  ...MEMORIA_INGRESOS_CATEGORIES,
  ...MEMORIA_GASTOS_CATEGORIES,
];

export const DadesMemoriaView: React.FC<Props> = ({
  state,
  onSaveDictionaryEntries,
}) => {
  const dictInputRef = useRef<HTMLInputElement | null>(null);
  const [branchFilter, setBranchFilter] = useState<BranchId | 'ALL'>('ALL');
  const [monthFilter, setMonthFilter] = useState<MonthKey | 'ALL'>('ALL');
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [draftMap, setDraftMap] = useState<Record<string, { memoria: string; tipo: DictionaryEntry['tipo'] }>>({});

  const data = computeDadesMemoria(state, branchFilter, monthFilter);

  async function handleUploadDict(file: File | undefined) {
    if (!file) return;
    const entries = await parseDictionaryFromExcel(file);
    if (entries.length > 0) {
      onSaveDictionaryEntries(entries, true);
      setImportMsg(
        `Diccionario actualizado desde "${file.name}": ${entries.length} correlaciones cargadas.`
      );
    }
  }

  function handleAssignUnmapped(concepte: string) {
    const draft = draftMap[concepte];
    if (!draft) return;
    onSaveDictionaryEntries([
      {
        concepte,
        memoria: draft.tipo === 'Excluido' ? '' : draft.memoria,
        tipo: draft.tipo,
        sourceYear: 'custom',
      },
    ]);
  }

  return (
    <div className="stack-lg">
      {/* Cabecera y filtros */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <BookOpenCheck size={18} color="var(--primary)" /> Cuadro de Mando · Dades Memòria ({state.year})
            </h2>
            <p className="card-subtitle">
              Agrupación automática de los movimientos de <code>Consolidados</code> según el diccionario de conceptos (2024 + 2023 + personalizados).
            </p>
          </div>
          <div className="row-wrap">
            <select
              className="select-control"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value as BranchId | 'ALL')}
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
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value as MonthKey | 'ALL')}
            >
              <option value="ALL">Todo el año</option>
              {MONTHS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
            <input
              ref={dictInputRef}
              type="file"
              accept=".xls,.xlsx"
              style={{ display: 'none' }}
              onChange={(e) => {
                void handleUploadDict(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button className="btn" onClick={() => dictInputRef.current?.click()}>
              <FileUp size={15} /> Importar Diccionario (Excel)
            </button>
          </div>
        </div>
      </div>

      {importMsg && (
        <div className="alert-box alert-success">
          <CheckCircle2 size={16} />
          <span>{importMsg}</span>
        </div>
      )}

      {/* KPIs resumen */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Memòria Anual Ingressos</div>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            {formatEuro(data.totalMemoriaIngresos)}
          </div>
          <div className="kpi-meta">4 bloques de financiación e ingresos</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Memòria Anual Gastos (sin Personal)</div>
          <div className="kpi-value">{formatEuro(data.totalMemoriaGastosSinPersonal)}</div>
          <div className="kpi-meta">4 bloques de proyectos y gestión</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Importes Personal a Repartir</div>
          <div className="kpi-value">{formatEuro(data.totalPersonal)}</div>
          <div className="kpi-meta">Nóminas, Seg. Social, IRPF y Finiquitos</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Total Gastos Memòria (con Personal)</div>
          <div className="kpi-value" style={{ color: 'var(--navy)' }}>
            {formatEuro(data.totalMemoriaGastosConPersonal)}
          </div>
          <div className="kpi-meta">
            Diferencia ingresos - gastos: {formatEuro(data.totalMemoriaIngresos - data.totalMemoriaGastosConPersonal)}
          </div>
        </div>
      </div>

      {/* Bloques principales replicando Dades Memoria */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* Resumen Dinámico por Concepte Memòria */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Tabla Dinámica · Concepte Memòria</h3>
          </div>
          <div className="table-scroll">
            <table className="fin-table">
              <thead>
                <tr>
                  <th>Etiquetas de fila</th>
                  <th>Suma de ENTRADA</th>
                  <th>Suma de SORTIDA</th>
                </tr>
              </thead>
              <tbody>
                {data.pivotRows.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', color: 'var(--muted)', padding: 16 }}>
                      Sin movimientos mapeados para este filtro.
                    </td>
                  </tr>
                ) : (
                  data.pivotRows.map((row) => (
                    <tr key={row.concepteMemoria}>
                      <td>{row.concepteMemoria}</td>
                      <td>{row.entrada ? formatEuro(row.entrada) : '—'}</td>
                      <td>{row.sortida ? formatEuro(row.sortida) : '—'}</td>
                    </tr>
                  ))
                )}
                <tr className="row-total">
                  <td>Total general</td>
                  <td>{formatEuro(data.totalPivotEntrada)}</td>
                  <td>{formatEuro(data.totalPivotSortida)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Cuadro Memòria Anual Ingressos + Gastos */}
        <div className="stack-lg">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Memòria anual ingressos</h3>
              <strong className="tabular" style={{ color: 'var(--success)' }}>
                {formatEuro(data.totalMemoriaIngresos)}
              </strong>
            </div>
            <div className="table-scroll">
              <table className="fin-table">
                <tbody>
                  {data.ingresosResumen.map((item) => (
                    <tr key={item.label}>
                      <td>{item.label}</td>
                      <td>{formatEuro(item.amount)}</td>
                    </tr>
                  ))}
                  <tr className="row-total">
                    <td>Total Memòria anual ingressos</td>
                    <td>{formatEuro(data.totalMemoriaIngresos)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Memòria anual gastos</h3>
              <strong className="tabular">{formatEuro(data.totalMemoriaGastosSinPersonal)}</strong>
            </div>
            <div className="table-scroll">
              <table className="fin-table">
                <tbody>
                  {data.gastosResumen.map((item) => (
                    <tr key={item.label}>
                      <td>{item.label}</td>
                      <td>{formatEuro(item.amount)}</td>
                    </tr>
                  ))}
                  <tr className="row-total">
                    <td>Total Gastos (sin Personal)</td>
                    <td>{formatEuro(data.totalMemoriaGastosSinPersonal)}</td>
                  </tr>
                  <tr className="row-highlight">
                    <td>Total Gastos + Personal a repartir</td>
                    <td>{formatEuro(data.totalMemoriaGastosConPersonal)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Importes de Personal a repartir por sede */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">
              <Users size={16} /> Importes a repartir en los diferentes conceptos de la memoria (Personal por Sede)
            </h3>
            <p className="card-subtitle">
              Partidas de personal excluidas del diccionario directo para su reparto entre proyectos de memoria.
            </p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="fin-table">
            <thead>
              <tr>
                <th>Concepto de Personal</th>
                <th>Barcelona</th>
                <th>Girona</th>
                <th>Lleida</th>
                <th>Tarragona</th>
                <th>Total general</th>
              </tr>
            </thead>
            <tbody>
              {data.personalRows.map((row) => (
                <tr key={row.concepte}>
                  <td>{row.concepte}</td>
                  <td>{formatEuro(row.BCN)}</td>
                  <td>{formatEuro(row.GI)}</td>
                  <td>{formatEuro(row.LLE)}</td>
                  <td>{formatEuro(row.TGN)}</td>
                  <td>
                    <strong>{formatEuro(row.total)}</strong>
                  </td>
                </tr>
              ))}
              <tr className="row-total">
                <td>Total general Personal</td>
                <td>{formatEuro(data.personalTotalsByBranch.BCN)}</td>
                <td>{formatEuro(data.personalTotalsByBranch.GI)}</td>
                <td>{formatEuro(data.personalTotalsByBranch.LLE)}</td>
                <td>{formatEuro(data.personalTotalsByBranch.TGN)}</td>
                <td>{formatEuro(data.totalPersonal)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Conceptos sin mapear */}
      {data.unmappedConcepts.length > 0 && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <AlertTriangle size={16} color="var(--warn)" /> Conceptos sin correlación en el diccionario ({data.unmappedConcepts.length})
              </h3>
              <p className="card-subtitle">
                Asigna cada concepto a su grupo de Memoria o márcalo como Excluido para que se integre automáticamente.
              </p>
            </div>
          </div>
          <div className="table-scroll">
            <table className="fin-table">
              <thead>
                <tr>
                  <th>CONCEPTE</th>
                  <th>Movs.</th>
                  <th>Entrada</th>
                  <th>Salida</th>
                  <th style={{ textAlign: 'left' }}>Concepte Memòria</th>
                  <th style={{ textAlign: 'left' }}>Tipo</th>
                  <th style={{ textAlign: 'left' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {data.unmappedConcepts.map((u) => {
                  const defaultTipo: DictionaryEntry['tipo'] =
                    u.entrada >= u.sortida ? 'Ingreso' : 'Gasto';
                  const cur = draftMap[u.concepte] ?? {
                    memoria:
                      defaultTipo === 'Ingreso'
                        ? MEMORIA_INGRESOS_CATEGORIES[0]
                        : MEMORIA_GASTOS_CATEGORIES[0],
                    tipo: defaultTipo,
                  };
                  return (
                    <tr key={u.concepte}>
                      <td>{u.concepte}</td>
                      <td>{u.count}</td>
                      <td>{formatEuro(u.entrada)}</td>
                      <td>{formatEuro(u.sortida)}</td>
                      <td style={{ textAlign: 'left' }}>
                        <select
                          className="select-control"
                          style={{ padding: '3px 6px', fontSize: 12 }}
                          value={cur.memoria}
                          disabled={cur.tipo === 'Excluido'}
                          onChange={(e) =>
                            setDraftMap((prev) => ({
                              ...prev,
                              [u.concepte]: { ...cur, memoria: e.target.value },
                            }))
                          }
                        >
                          {ALL_MEMORIA_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ textAlign: 'left' }}>
                        <select
                          className="select-control"
                          style={{ padding: '3px 6px', fontSize: 12 }}
                          value={cur.tipo}
                          onChange={(e) =>
                            setDraftMap((prev) => ({
                              ...prev,
                              [u.concepte]: {
                                ...cur,
                                tipo: e.target.value as DictionaryEntry['tipo'],
                              },
                            }))
                          }
                        >
                          <option value="Ingreso">Ingreso</option>
                          <option value="Gasto">Gasto</option>
                          <option value="Excluido">Excluido</option>
                        </select>
                      </td>
                      <td style={{ textAlign: 'left' }}>
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() => handleAssignUnmapped(u.concepte)}
                        >
                          Asignar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
