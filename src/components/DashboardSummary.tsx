import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Landmark,
  PiggyBank,
  UploadCloud,
} from 'lucide-react';
import {
  computeReconciliation,
  getDepositsTotalByMonth,
  getMonthlyImportCoverage,
} from '../engine/accountingEngine';
import type { AccountingState, BranchId, MonthKey } from '../types/accounting';
import { BRANCHES, MONTHS, formatEuro } from '../utils/formatters';

interface Props {
  state: AccountingState;
  selectedMonth: MonthKey;
  onSelectMonth: (m: MonthKey) => void;
  onNavigateTab: (tab: 'resumen' | 'importar' | 'tablas' | 'depositos' | 'movimientos') => void;
  onOpenBranchPivot: (branch: BranchId) => void;
}

export const DashboardSummary: React.FC<Props> = ({
  state,
  selectedMonth,
  onSelectMonth,
  onNavigateTab,
  onOpenBranchPivot,
}) => {
  const totalRecon = computeReconciliation(state, 'TOTAL');
  const monthRec = totalRecon.months[selectedMonth];
  const depositsTotals = getDepositsTotalByMonth(state);
  const depositsMonthTotal = depositsTotals[selectedMonth] ?? 0;
  const coverage = getMonthlyImportCoverage(state, selectedMonth);

  const monthLabel = MONTHS.find((m) => m.key === selectedMonth)?.label ?? selectedMonth;

  const branchCards = BRANCHES.map((b) => {
    const rec = computeReconciliation(state, b.id).months[selectedMonth];
    const dep = getDepositsTotalByMonth(state, b.id)[selectedMonth] ?? 0;
    return { branch: b, rec, dep };
  });

  const totalAnomalies = state.movements.reduce(
    (sum, m) => sum + (m.anomalies.length > 0 ? 1 : 0),
    0
  );

  return (
    <div className="stack-lg">
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Resumen Ejecutivo y Estado de Conciliación ({state.year})</h2>
            <p className="card-subtitle">
              Control global de entradas, salidas, saldos bancarios, depósitos y cuadre de las 4 sedes.
            </p>
          </div>
          <div className="row-wrap">
            <label htmlFor="dash-month" style={{ fontSize: 13, fontWeight: 600 }}>
              Mes analizado:
            </label>
            <select
              id="dash-month"
              className="select-control"
              value={selectedMonth}
              onChange={(e) => onSelectMonth(e.target.value as MonthKey)}
            >
              {MONTHS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label} {state.year}
                </option>
              ))}
            </select>
            <button className="btn btn-primary" onClick={() => onNavigateTab('importar')}>
              <UploadCloud size={15} /> Importar ficheros del mes
            </button>
          </div>
        </div>
      </div>

      {/* KPIs principales */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Saldo Cajas + Depósitos ({monthLabel})</div>
          <div className="kpi-value">{formatEuro(monthRec.totalSaldoCaixes)}</div>
          <div className="kpi-meta">
            Incluye {formatEuro(depositsMonthTotal)} en depósitos a plazo
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Saldo Total Calculado ({monthLabel})</div>
          <div className="kpi-value">{formatEuro(monthRec.saldoTotalCalculado)}</div>
          <div className="kpi-meta">
            Inicial ({formatEuro(monthRec.saldoInicial)}) + {formatEuro(monthRec.entradesComputables)} -{' '}
            {formatEuro(monthRec.sortidesComputables)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Cuadre Global ({monthLabel})</div>
          <div
            className="kpi-value"
            style={{
              color:
                monthRec.status === 'cuadrado'
                  ? 'var(--success)'
                  : monthRec.status === 'descuadre_seus'
                    ? 'var(--warn)'
                    : 'var(--danger)',
            }}
          >
            {formatEuro(monthRec.quadre)}
          </div>
          <div className="kpi-meta">
            {monthRec.status === 'cuadrado'
              ? 'Cuadrado exacto (entre bancs / SEUS excluidos)'
              : monthRec.diagnostic}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Cobertura Ficheros ({monthLabel})</div>
          <div className="kpi-value">
            {coverage.uploadedCount} / {coverage.expectedCount}
          </div>
          <div className="kpi-meta">
            {state.movements.length.toLocaleString('es-ES')} movimientos totales en Consolidados
          </div>
        </div>
      </div>

      {/* Regla contable y alertas */}
      <div className="alert-box alert-info">
        <Landmark size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Regla de conciliación aplicada:</strong> Para calcular <code>SALDO TOTAL</code> y{' '}
          <code>QUADRE</code> se excluyen automáticamente todos los movimientos de{' '}
          <em>I- ENTRADA ENTRE BANCS</em>, <em>D- SORTIDA ENTRE BANCS</em>,{' '}
          <em>I- Entrada entre bancs SEUS</em> y <em>D- Sortida entre bancs SEUS</em>. En{' '}
          <strong>{monthLabel}</strong> se muestran aparte {formatEuro(monthRec.entradaBancsExcluida + monthRec.entradaSeusExcluida)}{' '}
          de entradas internas y {formatEuro(monthRec.sortidaBancsExcluida + monthRec.sortidaSeusExcluida)} de salidas internas.
        </div>
      </div>

      {totalAnomalies > 0 && (
        <div className="alert-box alert-warn">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1 }}>
            <strong>Incidencias detectadas en Consolidados:</strong> Hay {totalAnomalies} filas con
            avisos (ej. años 2025 o desajuste entre mes de fila y nombre del fichero). Puedes
            revisarlas y corregirlas en el libro de movimientos.
          </div>
          <button className="btn btn-sm" onClick={() => onNavigateTab('movimientos')}>
            Revisar movimientos <ArrowRight size={13} />
          </button>
        </div>
      )}

      {/* Tarjetas por Sede */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
          gap: 14,
        }}
      >
        {branchCards.map(({ branch, rec, dep }) => (
          <div key={branch.id} className="card">
            <div className="card-header">
              <div className="card-title">
                <Building2 size={16} color="var(--navy-soft)" />
                {branch.fullName} ({branch.label})
              </div>
              {rec.status === 'cuadrado' ? (
                <span className="badge badge-success">
                  <CheckCircle2 size={12} /> Cuadrado
                </span>
              ) : rec.status === 'descuadre_seus' ? (
                <span className="badge badge-warn">Traspaso SEUS</span>
              ) : rec.status === 'pendiente' ? (
                <span className="badge badge-neutral">Pendiente</span>
              ) : (
                <span className="badge badge-danger">Descuadre {formatEuro(rec.quadre)}</span>
              )}
            </div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>Total saldo caixes + depósitos:</span>
                <strong className="tabular">{formatEuro(rec.totalSaldoCaixes)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>Depósitos mensuales activos:</span>
                <span className="tabular">{formatEuro(dep)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>Entradas / Salidas netas:</span>
                <span className="tabular">
                  +{formatEuro(rec.entradesComputables)} / -{formatEuro(rec.sortidesComputables)}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--muted)' }}>SALDO TOTAL calculado:</span>
                <strong className="tabular">{formatEuro(rec.saldoTotalCalculado)}</strong>
              </div>
              <p style={{ margin: '4px 0 6px', fontSize: 12, color: 'var(--muted)' }}>
                {rec.diagnostic}
              </p>
              <button
                className="btn btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => onOpenBranchPivot(branch.id)}
              >
                Abrir Tabla Dinámica {branch.label} <ArrowRight size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Matriz rápida de cuadre anual */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">
              <PiggyBank size={16} /> Control Anual de Cuadre y Depósitos (Enero – Diciembre)
            </h3>
            <p className="card-subtitle">
              Haz clic en cualquier mes para inspeccionar su detalle o importar los 14 ficheros correspondientes.
            </p>
          </div>
          <button className="btn btn-sm" onClick={() => onNavigateTab('depositos')}>
            Ir a Control de Depósitos <ArrowRight size={13} />
          </button>
        </div>
        <div className="table-scroll">
          <table className="fin-table">
            <thead>
              <tr>
                <th>Indicador Global</th>
                {MONTHS.map((m) => (
                  <th
                    key={m.key}
                    style={{ cursor: 'pointer', textDecoration: m.key === selectedMonth ? 'underline' : 'none' }}
                    onClick={() => onSelectMonth(m.key)}
                  >
                    {m.shortLabel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Total Depósitos (5 activos)</td>
                {MONTHS.map((m) => (
                  <td key={m.key}>{formatEuro(depositsTotals[m.key])}</td>
                ))}
              </tr>
              <tr>
                <td>Total Saldo Caixes (19 cuentas)</td>
                {MONTHS.map((m) => (
                  <td key={m.key}>{formatEuro(totalRecon.months[m.key].totalSaldoCaixes)}</td>
                ))}
              </tr>
              <tr>
                <td>SALDO TOTAL (según fórmula)</td>
                {MONTHS.map((m) => (
                  <td key={m.key}>{formatEuro(totalRecon.months[m.key].saldoTotalCalculado)}</td>
                ))}
              </tr>
              <tr className="row-highlight">
                <td>QUADRE GLOBAL</td>
                {MONTHS.map((m) => {
                  const mr = totalRecon.months[m.key];
                  const color =
                    mr.status === 'cuadrado'
                      ? 'var(--success)'
                      : mr.status === 'pendiente'
                        ? 'var(--muted)'
                        : 'var(--danger)';
                  return (
                    <td key={m.key} style={{ color }}>
                      {mr.status === 'pendiente' ? '—' : formatEuro(mr.quadre)}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td>Ficheros consolidados</td>
                {MONTHS.map((m) => {
                  const cov = getMonthlyImportCoverage(state, m.key);
                  return (
                    <td key={m.key}>
                      <span
                        className={`badge ${
                          cov.uploadedCount === cov.expectedCount
                            ? 'badge-success'
                            : cov.uploadedCount > 0
                              ? 'badge-warn'
                              : 'badge-neutral'
                        }`}
                      >
                        {cov.uploadedCount}/{cov.expectedCount}
                      </span>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
