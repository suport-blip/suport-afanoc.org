import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Info,
  PiggyBank,
  RefreshCw,
} from 'lucide-react';
import { buildPivotBlocks, computeReconciliation } from '../engine/accountingEngine';
import type { AccountingState, BranchId, MonthKey } from '../types/accounting';
import { BRANCHES, MONTHS, formatEuro, parseLocalizedNumber } from '../utils/formatters';

interface Props {
  state: AccountingState;
  scope: BranchId | 'TOTAL';
  onChangeScope: (s: BranchId | 'TOTAL') => void;
  onUpdateAccountBalance: (accountId: string, mes: MonthKey, value: number | null) => void;
  onUpdateJanuaryInitial: (seu: BranchId, value: number) => void;
  onSyncClosingBalancesFromFiles: (seu: BranchId | 'TOTAL', mes: MonthKey) => void;
}

export const PivotTablesView: React.FC<Props> = ({
  state,
  scope,
  onChangeScope,
  onUpdateAccountBalance,
  onUpdateJanuaryInitial,
  onSyncClosingBalancesFromFiles,
}) => {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [syncMonth, setSyncMonth] = useState<MonthKey>('noviembre');
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  const blocks = buildPivotBlocks(state.movements, scope);
  const recon = computeReconciliation(state, scope);

  const toggleBlock = (key: string) =>
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));

  function startEdit(key: string, currentVal: number | null) {
    setEditingCell(key);
    setEditingText(currentVal !== null && currentVal !== undefined ? String(currentVal) : '');
  }

  function commitAccountEdit(accountId: string, mes: MonthKey) {
    const parsed = parseLocalizedNumber(editingText);
    onUpdateAccountBalance(accountId, mes, parsed);
    setEditingCell(null);
  }

  function commitInitialEdit(seu: BranchId) {
    const parsed = parseLocalizedNumber(editingText);
    if (parsed !== null) {
      onUpdateJanuaryInitial(seu, parsed);
    }
    setEditingCell(null);
  }

  return (
    <div className="stack-lg">
      {/* Selector de Sede / Total */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Tablas Dinámicas y Cuadre Final —{' '}
              {scope === 'TOTAL'
                ? 'GLOBAL (TABLA TOTAL)'
                : `${BRANCHES.find((b) => b.id === scope)?.fullName} (TABLA ${scope})`}
            </h2>
            <p className="card-subtitle">
              Réplica de las tablas dinámicas de Excel sin errores <code>#REF!</code>. Las secciones{' '}
              <strong>ENTRADA BANCS</strong> y <strong>SORTIDA BANCS</strong> (entre bancs / SEUS) se muestran a título informativo y <strong>no se contabilizan</strong> en <code>SALDO TOTAL</code>.
            </p>
          </div>
          <div className="pill-group" role="tablist" aria-label="Seleccionar sede">
            <button
              className={`pill-btn ${scope === 'TOTAL' ? 'active' : ''}`}
              onClick={() => onChangeScope('TOTAL')}
            >
              TABLA TOTAL
            </button>
            {BRANCHES.map((b) => (
              <button
                key={b.id}
                className={`pill-btn ${scope === b.id ? 'active' : ''}`}
                onClick={() => onChangeScope(b.id)}
              >
                {b.id} · {b.fullName}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bloque 5 arriba o abajo: lo ponemos al final igual que Excel, pero añadimos botón de acceso rápido */}
      <div className="alert-box alert-info" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Info size={17} />
          <span>
            ¿Quieres ir directo a la comprobación de <strong>Saldos Finales, Depósitos y Quadre</strong>? Está al final de las tablas dinámicas o puedes sincronizar los saldos bancarios de cualquier mes desde los ficheros importados.
          </span>
        </div>
        <a href="#bloque-saldos-cuadre" className="btn btn-sm btn-primary" style={{ textDecoration: 'none' }}>
          Ir a Saldos y Quadre
        </a>
      </div>

      {/* Bloques dinámicos 1..4 */}
      {blocks.map((blk) => {
        const isClosed = !!collapsed[blk.section];
        return (
          <div key={blk.section} className="card">
            <div
              className="card-header"
              style={{ cursor: 'pointer', userSelect: 'none' }}
              onClick={() => toggleBlock(blk.section)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {isClosed ? <ChevronRight size={17} /> : <ChevronDown size={17} />}
                <div>
                  <h3 className="card-title">
                    {blk.title}
                    {blk.excludedFromReconciliation ? (
                      <span className="badge badge-warn">No contabilizada en cuadre</span>
                    ) : (
                      <span className="badge badge-teal">Computa en SALDO TOTAL</span>
                    )}
                  </h3>
                  <p className="card-subtitle">{blk.subtitle}</p>
                </div>
              </div>
              <div className="tabular" style={{ fontWeight: 700, fontSize: 14 }}>
                Total general: {formatEuro(blk.grandTotal)}
              </div>
            </div>

            {!isClosed && (
              <div className="table-scroll">
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th>Etiquetas de fila (CONCEPTE)</th>
                      {MONTHS.map((m) => (
                        <th key={m.key}>{m.shortLabel}</th>
                      ))}
                      <th>Total general</th>
                    </tr>
                  </thead>
                  <tbody>
                    {blk.rows.length === 0 ? (
                      <tr>
                        <td colSpan={14} style={{ textAlign: 'center', color: 'var(--muted)', padding: 16 }}>
                          Sin movimientos en este bloque para la sede seleccionada.
                        </td>
                      </tr>
                    ) : (
                      blk.rows.map((row) => (
                        <tr key={row.concepte}>
                          <td title={row.concepte}>{row.concepte}</td>
                          {MONTHS.map((m) => (
                            <td key={m.key} style={{ color: row.byMonth[m.key] ? 'var(--ink)' : '#cbd5e1' }}>
                              {row.byMonth[m.key] ? formatEuro(row.byMonth[m.key]) : '—'}
                            </td>
                          ))}
                          <td style={{ fontWeight: 700 }}>{formatEuro(row.total)}</td>
                        </tr>
                      ))
                    )}
                    <tr className="row-total">
                      <td>Total general ({blk.title})</td>
                      {MONTHS.map((m) => (
                        <td key={m.key}>{formatEuro(blk.monthlyTotals[m.key])}</td>
                      ))}
                      <td>{formatEuro(blk.grandTotal)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}

      {/* Bloque 5: Saldos finales de cuentas, depósitos y QUADRE */}
      <div id="bloque-saldos-cuadre" className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">
              <PiggyBank size={17} color="var(--primary)" /> Saldos Finales de Cajas, Bancos, Depósitos y Cuadre ({scope})
            </h3>
            <p className="card-subtitle">
              {scope === 'TOTAL'
                ? 'Vista agregada de las 19 cuentas y depósitos de GI, LLE, TGN y BCN. Selecciona una sede concreta para editar saldos celda a celda.'
                : 'Haz clic en cualquier celda de saldo (o depósito) para editarla, o sincroniza los saldos bancarios desde la última línea útil de los ficheros importados.'}
            </p>
          </div>
          <div className="row-wrap">
            <select
              className="select-control"
              value={syncMonth}
              onChange={(e) => setSyncMonth(e.target.value as MonthKey)}
            >
              {MONTHS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
            <button
              className="btn btn-sm"
              onClick={() => onSyncClosingBalancesFromFiles(scope, syncMonth)}
              title="Rellena los saldos de cierre bancarios/cajas usando la última línea útil (TOTALES) de los ficheros importados de ese mes"
            >
              <RefreshCw size={14} /> Sincronizar saldos de {MONTHS.find((m) => m.key === syncMonth)?.label} desde ficheros
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="fin-table">
            <thead>
              <tr>
                <th>Cuenta / Caja / Depósito</th>
                {MONTHS.map((m) => (
                  <th key={m.key}>{m.shortLabel}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recon.accounts.map(({ account, monthly }) => {
                const isDeposit = account.kind === 'deposito';
                return (
                  <tr key={account.id} className={isDeposit ? 'row-deposit' : undefined}>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {account.seuPrefixLabel}
                        {isDeposit && <span className="badge badge-warn">Depósito</span>}
                      </span>
                    </td>
                    {MONTHS.map((m) => {
                      const cellKey = `${account.id}:${m.key}`;
                      const val = monthly[m.key];
                      const canEdit = scope !== 'TOTAL';
                      return (
                        <td
                          key={m.key}
                          onClick={() => {
                            if (canEdit && editingCell !== cellKey) {
                              startEdit(cellKey, val);
                            }
                          }}
                          style={{ cursor: canEdit ? 'pointer' : 'default' }}
                          title={canEdit ? 'Haz clic para editar saldo' : 'Edita desde la pestaña de su sede'}
                        >
                          {editingCell === cellKey ? (
                            <input
                              autoFocus
                              className="cell-input"
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onBlur={() => commitAccountEdit(account.id, m.key)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitAccountEdit(account.id, m.key);
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                            />
                          ) : (
                            <span style={{ color: val === null ? '#94a3b8' : 'var(--ink)' }}>
                              {formatEuro(val)}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}

              <tr className="row-total">
                <td>Total saldo caixes (incl. depósitos)</td>
                {MONTHS.map((m) => (
                  <td key={m.key}>{formatEuro(recon.months[m.key].totalSaldoCaixes)}</td>
                ))}
              </tr>

              <tr>
                <td>SALDO INICIAL</td>
                {MONTHS.map((m) => {
                  const isJanEditable = m.key === 'enero' && scope !== 'TOTAL';
                  const cellKey = `init:${scope}:${m.key}`;
                  const val = recon.months[m.key].saldoInicial;
                  return (
                    <td
                      key={m.key}
                      onClick={() => {
                        if (isJanEditable && editingCell !== cellKey) {
                          startEdit(cellKey, val);
                        }
                      }}
                      style={{ cursor: isJanEditable ? 'pointer' : 'default' }}
                      title={
                        isJanEditable
                          ? 'Saldo inicial de enero editable'
                          : 'Encadenado al Total saldo caixes del mes anterior'
                      }
                    >
                      {editingCell === cellKey && scope !== 'TOTAL' ? (
                        <input
                          autoFocus
                          className="cell-input"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onBlur={() => commitInitialEdit(scope)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitInitialEdit(scope);
                            if (e.key === 'Escape') setEditingCell(null);
                          }}
                        />
                      ) : (
                        formatEuro(val)
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td>SALDO TOTAL (Inicial + Entradas - Salidas)</td>
                {MONTHS.map((m) => (
                  <td key={m.key}>{formatEuro(recon.months[m.key].saldoTotalCalculado)}</td>
                ))}
              </tr>

              <tr className="row-highlight">
                <td>QUADRE (Total saldo caixes - SALDO TOTAL)</td>
                {MONTHS.map((m) => {
                  const rec = recon.months[m.key];
                  const color =
                    rec.status === 'cuadrado'
                      ? 'var(--success)'
                      : rec.status === 'descuadre_seus'
                        ? 'var(--warn)'
                        : rec.status === 'pendiente'
                          ? 'var(--muted)'
                          : 'var(--danger)';
                  return (
                    <td key={m.key} style={{ color }} title={rec.diagnostic}>
                      {rec.status === 'pendiente' ? '—' : formatEuro(rec.quadre)}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Diagnóstico mensual */}
        <div className="card-body" style={{ borderTop: '1px solid var(--border)', background: '#fafbfd' }}>
          <strong style={{ fontSize: 13 }}>Diagnóstico de incidencias y traspasos SEUS detectados:</strong>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {MONTHS.map((m) => recon.months[m.key])
              .filter((r) => r.status === 'descuadre' || r.status === 'descuadre_seus')
              .map((r) => (
                <div key={r.mes} style={{ fontSize: 12.5, display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span
                    className={`badge ${
                      r.status === 'descuadre_seus' ? 'badge-warn' : 'badge-danger'
                    }`}
                    style={{ textTransform: 'capitalize', minWidth: 85, justifyContent: 'center' }}
                  >
                    {r.mes}
                  </span>
                  <span>{r.diagnostic}</span>
                </div>
              ))}
            {MONTHS.every(
              (m) =>
                recon.months[m.key].status === 'cuadrado' ||
                recon.months[m.key].status === 'pendiente'
            ) && (
              <div style={{ fontSize: 12.5, color: 'var(--success)' }}>
                Todos los meses con datos presentan cuadre exacto (0,00 €).
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
