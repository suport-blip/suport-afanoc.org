import React, { useState } from 'react';
import { Briefcase, TrendingDown, TrendingUp } from 'lucide-react';
import { computeProjectesDashboard } from '../engine/memoriaEngine';
import type { AccountingState, BranchId, MonthKey } from '../types/accounting';
import { BRANCHES, MONTHS, formatEuro } from '../utils/formatters';

interface Props {
  state: AccountingState;
}

export const ProjectesDashboardView: React.FC<Props> = ({ state }) => {
  const [branchFilter, setBranchFilter] = useState<BranchId | 'ALL'>('ALL');
  const [monthFilter, setMonthFilter] = useState<MonthKey | 'ALL'>('ALL');

  const cards = computeProjectesDashboard(state, branchFilter, monthFilter);

  const totalIngresosProyectos = cards.reduce((s, c) => s + c.totalIngresos, 0);
  const totalDespesesProyectos = cards.reduce((s, c) => s + c.totalDespeses, 0);
  const resultadoNetoProyectos = totalIngresosProyectos - totalDespesesProyectos;

  return (
    <div className="stack-lg">
      {/* Cabecera y filtros */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Briefcase size={18} color="var(--primary)" /> Cuadro de Mando por Proyectos ({state.year})
            </h2>
            <p className="card-subtitle">
              Desglose de ingresos, gastos y beneficio neto por campaña y área (réplica de la pestaña <code>Projectes</code>).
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
          </div>
        </div>
      </div>

      {/* KPIs globales de proyectos */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total Ingresos Proyectos y Donaciones</div>
          <div className="kpi-value" style={{ color: 'var(--success)' }}>
            {formatEuro(totalIngresosProyectos)}
          </div>
          <div className="kpi-meta">Campañas, Marxandatge, Donaciones y Subvenciones</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Gastos Directos Proyectos</div>
          <div className="kpi-value" style={{ color: 'var(--danger)' }}>
            {formatEuro(totalDespesesProyectos)}
          </div>
          <div className="kpi-meta">Campañas, Casa Xuklis, Empresas Externas y Hospitales</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Resultado Neto (sin Personal)</div>
          <div
            className="kpi-value"
            style={{ color: resultadoNetoProyectos >= 0 ? 'var(--success)' : 'var(--danger)' }}
          >
            {formatEuro(resultadoNetoProyectos)}
          </div>
          <div className="kpi-meta">Ingresos menos gastos de los 8 bloques de proyecto</div>
        </div>
      </div>

      {/* Tarjetas de los 8 proyectos */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {cards.map((card) => (
          <div key={card.id} className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">{card.title}</h3>
                <p className="card-subtitle">{card.subtitle}</p>
              </div>
              {card.mode === 'resultado' && (
                <span
                  className={`badge ${card.benefici >= 0 ? 'badge-success' : 'badge-danger'}`}
                >
                  {card.benefici >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  Benefici: {formatEuro(card.benefici)}
                </span>
              )}
              {card.mode === 'solo_ingresos' && (
                <span className="badge badge-success">
                  Ingresos: {formatEuro(card.totalIngresos)}
                </span>
              )}
              {card.mode === 'solo_gastos' && (
                <span className="badge badge-danger">
                  Despeses: {formatEuro(card.totalDespeses)}
                </span>
              )}
            </div>

            <div className="table-scroll">
              <table className="fin-table">
                <tbody>
                  {card.ingresos.length > 0 && (
                    <>
                      <tr>
                        <th colSpan={2} style={{ textAlign: 'left', color: 'var(--success)' }}>
                          INGRESSOS
                        </th>
                      </tr>
                      {card.ingresos.map((line) => (
                        <tr key={line.label}>
                          <td title={line.label}>{line.label}</td>
                          <td>{formatEuro(line.amount)}</td>
                        </tr>
                      ))}
                      <tr className="row-total">
                        <td>Total Ingressos</td>
                        <td style={{ color: 'var(--success)' }}>
                          {formatEuro(card.totalIngresos)}
                        </td>
                      </tr>
                    </>
                  )}

                  {card.despeses.length > 0 && (
                    <>
                      <tr>
                        <th colSpan={2} style={{ textAlign: 'left', color: 'var(--danger)' }}>
                          DESPESES
                        </th>
                      </tr>
                      {card.despeses.map((line) => (
                        <tr key={line.label}>
                          <td title={line.label}>{line.label}</td>
                          <td>{formatEuro(line.amount)}</td>
                        </tr>
                      ))}
                      <tr className="row-total">
                        <td>Total Despeses</td>
                        <td style={{ color: 'var(--danger)' }}>
                          {formatEuro(card.totalDespeses)}
                        </td>
                      </tr>
                    </>
                  )}

                  {card.mode === 'resultado' && (
                    <tr className="row-highlight">
                      <td>Benefici ({card.title})</td>
                      <td
                        style={{
                          color: card.benefici >= 0 ? 'var(--success)' : 'var(--danger)',
                        }}
                      >
                        {formatEuro(card.benefici)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
