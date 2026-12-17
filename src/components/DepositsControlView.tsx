import React, { useState } from 'react';
import { AlertCircle, ArrowLeftRight, CheckCircle2, PiggyBank, Plus, RefreshCw } from 'lucide-react';
import {
  getDepositLinkedMovements,
  getDepositsTotalByMonth,
} from '../engine/accountingEngine';
import type { AccountingState, BranchId, DepositControlItem, MonthKey } from '../types/accounting';
import { BRANCHES, MONTHS, formatEuro, parseLocalizedNumber } from '../utils/formatters';

interface Props {
  state: AccountingState;
  selectedMonth: MonthKey;
  onSelectMonth: (m: MonthKey) => void;
  onUpdateAccountBalance: (accountId: string, mes: MonthKey, value: number | null) => void;
  onUpdateDepositMeta: (deposit: DepositControlItem) => void;
  onAddDeposit: (deposit: DepositControlItem, initialBalances: Partial<Record<MonthKey, number>>) => void;
  onAutoReconcileDeposits: (mes: MonthKey) => void;
}

export const DepositsControlView: React.FC<Props> = ({
  state,
  selectedMonth,
  onSelectMonth,
  onUpdateAccountBalance,
  onUpdateDepositMeta,
  onAddDeposit,
  onAutoReconcileDeposits,
}) => {
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Nuevo depósito
  const [newSeu, setNewSeu] = useState<BranchId>('BCN');
  const [newNombre, setNewNombre] = useState('');
  const [newEntidad, setNewEntidad] = useState('');
  const [newImporte, setNewImporte] = useState('');
  const [newVenc, setNewVenc] = useState('2026-12-31');
  const [newNotas, setNewNotas] = useState('');

  const globalMonthly = getDepositsTotalByMonth(state);
  const linkedMovements = getDepositLinkedMovements(state.movements);
  const monthLabel = MONTHS.find((m) => m.key === selectedMonth)?.label ?? selectedMonth;

  function startEdit(key: string, val: number | null) {
    setEditingCell(key);
    setEditingText(val !== null && val !== undefined ? String(val) : '');
  }

  function commitCell(accountId: string, mes: MonthKey) {
    const parsed = parseLocalizedNumber(editingText);
    onUpdateAccountBalance(accountId, mes, parsed);
    setEditingCell(null);
  }

  function handleCreateDeposit(e: React.FormEvent) {
    e.preventDefault();
    if (!newNombre.trim()) return;
    const slug = `${newSeu.toLowerCase()}-diposit-${Date.now().toString(36)}`;
    const amount = parseLocalizedNumber(newImporte) ?? 0;
    const item: DepositControlItem = {
      id: `dep-${Date.now().toString(36)}`,
      accountId: slug,
      seu: newSeu,
      nombre: newNombre.trim(),
      entidad: newEntidad.trim() || 'Entidad bancaria',
      estado: 'Activo',
      vencimiento: newVenc,
      notas: newNotas.trim(),
    };
    const initialBalances: Partial<Record<MonthKey, number>> = {};
    if (amount > 0) {
      const startIdx = MONTHS.findIndex((m) => m.key === selectedMonth);
      MONTHS.forEach((m, idx) => {
        if (idx >= startIdx) initialBalances[m.key] = amount;
      });
    }
    onAddDeposit(item, initialBalances);
    setNewNombre('');
    setNewEntidad('');
    setNewImporte('');
    setNewNotas('');
    setShowNewForm(false);
  }

  return (
    <div className="stack-lg">
      {/* KPIs de Depósitos */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Depósitos ({monthLabel})</div>
          <div className="kpi-value">{formatEuro(globalMonthly[selectedMonth])}</div>
          <div className="kpi-meta">{state.deposits.length} depósitos registrados en el ejercicio</div>
        </div>
        {BRANCHES.filter((b) => b.id !== 'GI').map((b) => {
          const branchTotals = getDepositsTotalByMonth(state, b.id);
          return (
            <div key={b.id} className="kpi-card">
              <div className="kpi-label">Depósitos {b.fullName} ({monthLabel})</div>
              <div className="kpi-value">{formatEuro(branchTotals[selectedMonth])}</div>
              <div className="kpi-meta">
                {state.deposits.filter((d) => d.seu === b.id).length} depósito(s) en sede {b.label}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabla mensual editable de todos los depósitos */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <PiggyBank size={18} color="var(--primary)" /> Seguimiento Mensual de Depósitos por Sede ({state.year})
            </h2>
            <p className="card-subtitle">
              Control centralizado de los depósitos incorporados en las tablas dinámicas de cada sede. Cualquier cambio aquí actualiza automáticamente <code>Total saldo caixes</code> y <code>QUADRE</code>.
            </p>
          </div>
          <div className="row-wrap">
            <select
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
            <button
              className="btn"
              onClick={() => {
                onAutoReconcileDeposits(selectedMonth);
                setSyncFeedback(
                  `Depósitos y saldos de ${monthLabel} actualizados e integrados en el cuadre.`
                );
              }}
              title="Arrastra los depósitos activos del mes anterior (o base de enero) y sincroniza los saldos bancarios de los ficheros importados"
            >
              <RefreshCw size={15} /> Cuadrar depósitos y saldos ({monthLabel})
            </button>
            <button className="btn btn-primary" onClick={() => setShowNewForm((s) => !s)}>
              <Plus size={15} /> Nuevo depósito
            </button>
          </div>
        </div>

        {syncFeedback && (
          <div className="alert-box alert-success" style={{ margin: '12px 18px 0' }}>
            <CheckCircle2 size={16} />
            <span>{syncFeedback}</span>
          </div>
        )}

        {showNewForm && (
          <form
            onSubmit={handleCreateDeposit}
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
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Sede</div>
              <select
                className="select-control"
                value={newSeu}
                onChange={(e) => setNewSeu(e.target.value as BranchId)}
              >
                {BRANCHES.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.id} · {b.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Nombre del depósito</div>
              <input
                required
                className="input-control"
                placeholder="Ej. Dipòsit 2 La Caixa"
                value={newNombre}
                onChange={(e) => setNewNombre(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Entidad</div>
              <input
                className="input-control"
                placeholder="Ej. CaixaBank"
                value={newEntidad}
                onChange={(e) => setNewEntidad(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Importe inicial desde {monthLabel} (€)
              </div>
              <input
                className="input-control"
                placeholder="Ej. 100000"
                value={newImporte}
                onChange={(e) => setNewImporte(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Vencimiento</div>
              <input
                type="date"
                className="input-control"
                value={newVenc}
                onChange={(e) => setNewVenc(e.target.value)}
              />
            </div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Notas</div>
              <input
                className="input-control"
                style={{ width: '100%' }}
                placeholder="Condiciones, renovaciones..."
                value={newNotas}
                onChange={(e) => setNewNotas(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Guardar depósito
            </button>
          </form>
        )}

        <div className="table-scroll">
          <table className="fin-table">
            <thead>
              <tr>
                <th>Depósito (Sede)</th>
                <th style={{ textAlign: 'left' }}>Entidad</th>
                <th style={{ textAlign: 'left' }}>Estado</th>
                {MONTHS.map((m) => (
                  <th key={m.key}>{m.shortLabel}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.deposits.map((dep) => {
                const balances = state.accountBalances[dep.accountId] || {};
                return (
                  <tr key={dep.id}>
                    <td>
                      <strong>{dep.nombre}</strong>{' '}
                      <span className="badge badge-neutral">{dep.seu}</span>
                    </td>
                    <td style={{ textAlign: 'left' }}>{dep.entidad}</td>
                    <td style={{ textAlign: 'left' }}>
                      <select
                        className="select-control"
                        style={{ padding: '3px 6px', fontSize: 12 }}
                        value={dep.estado}
                        onChange={(e) =>
                          onUpdateDepositMeta({
                            ...dep,
                            estado: e.target.value as DepositControlItem['estado'],
                          })
                        }
                      >
                        <option value="Activo">Activo</option>
                        <option value="Renovado">Renovado</option>
                        <option value="Vencido / Cancelado">Vencido / Cancelado</option>
                      </select>
                    </td>
                    {MONTHS.map((m, idx) => {
                      const val = balances[m.key] ?? null;
                      const prevVal = idx > 0 ? balances[MONTHS[idx - 1].key] ?? null : null;
                      const changed =
                        val !== null && prevVal !== null && Math.abs(val - prevVal) > 0.01;
                      const cellKey = `dep:${dep.accountId}:${m.key}`;
                      return (
                        <td
                          key={m.key}
                          onClick={() => editingCell !== cellKey && startEdit(cellKey, val)}
                          style={{
                            cursor: 'pointer',
                            background: changed ? '#fef3c7' : undefined,
                          }}
                          title={
                            changed
                              ? `Variación respecto a ${MONTHS[idx - 1].label}: ${formatEuro((val ?? 0) - (prevVal ?? 0))}`
                              : 'Haz clic para editar saldo mensual del depósito'
                          }
                        >
                          {editingCell === cellKey ? (
                            <input
                              autoFocus
                              className="cell-input"
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onBlur={() => commitCell(dep.accountId, m.key)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitCell(dep.accountId, m.key);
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
                <td>Total Depósitos AFANOC</td>
                <td colSpan={2} />
                {MONTHS.map((m) => (
                  <td key={m.key}>{formatEuro(globalMonthly[m.key])}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Fichas y notas de vencimiento */}
        <div className="card-body" style={{ borderTop: '1px solid var(--border)' }}>
          <strong style={{ fontSize: 13 }}>Observaciones y vencimientos de depósitos:</strong>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: 10,
              marginTop: 10,
            }}
          >
            {state.deposits.map((dep) => (
              <div
                key={dep.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: 10,
                  background: '#fafbfd',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <strong style={{ fontSize: 13 }}>
                    {dep.seu} · {dep.nombre}
                  </strong>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>Vence: {dep.vencimiento}</span>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                  {dep.notas || 'Sin observaciones registradas.'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Movimientos bancarios detectados relacionados con depósitos */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">
              <ArrowLeftRight size={17} /> Movimientos en Consolidados Vinculados a Depósitos (Plazo / Ahorro a Plazo)
            </h3>
            <p className="card-subtitle">
              Movimientos detectados automáticamente en los extractos bancarios que corresponden a constituciones o vencimientos de depósitos (<code>AHORRO A PLAZO</code>, <code>CONST.AHORRO PLAZO</code>, etc.).
            </p>
          </div>
          <span className="badge badge-teal">{linkedMovements.length} movimientos detectados</span>
        </div>

        {linkedMovements.length === 0 ? (
          <div className="card-body" style={{ color: 'var(--muted)', fontSize: 13 }}>
            <AlertCircle size={15} /> No se han detectado movimientos bancarios etiquetados con términos de depósito.
          </div>
        ) : (
          <div className="table-scroll">
            <table className="fin-table">
              <thead>
                <tr>
                  <th>Descripción bancaria</th>
                  <th style={{ textAlign: 'left' }}>Sede</th>
                  <th style={{ textAlign: 'left' }}>Mes</th>
                  <th style={{ textAlign: 'left' }}>Fecha</th>
                  <th style={{ textAlign: 'left' }}>Banco</th>
                  <th style={{ textAlign: 'left' }}>Concepto</th>
                  <th>Entrada</th>
                  <th>Salida</th>
                </tr>
              </thead>
              <tbody>
                {linkedMovements.map((m) => (
                  <tr key={m.id}>
                    <td title={m.descripcio}>{m.descripcio || '—'}</td>
                    <td style={{ textAlign: 'left' }}>{m.seu}</td>
                    <td style={{ textAlign: 'left', textTransform: 'capitalize' }}>{m.mes}</td>
                    <td style={{ textAlign: 'left' }}>{m.data || '—'}</td>
                    <td style={{ textAlign: 'left' }}>{m.banc}</td>
                    <td style={{ textAlign: 'left' }}>{m.concepte}</td>
                    <td style={{ color: m.entrada ? 'var(--success)' : '#94a3b8' }}>
                      {m.entrada ? formatEuro(m.entrada) : '—'}
                    </td>
                    <td style={{ color: m.sortida ? 'var(--danger)' : '#94a3b8' }}>
                      {m.sortida ? formatEuro(m.sortida) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
