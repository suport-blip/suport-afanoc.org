import { ACCOUNTS, EXPECTED_MONTHLY_ACCOUNTS } from '../data/catalog';
import type {
  AccountDefinition,
  AccountingState,
  BranchId,
  ImportedFileSummary,
  MonthKey,
  Movement,
  PivotSection,
} from '../types/accounting';
import { BRANCHES, MONTHS } from '../utils/formatters';

export interface PivotRow {
  concepte: string;
  byMonth: Record<MonthKey, number>;
  total: number;
}

export interface PivotBlock {
  section: PivotSection;
  title: string;
  subtitle: string;
  excludedFromReconciliation: boolean;
  rows: PivotRow[];
  monthlyTotals: Record<MonthKey, number>;
  grandTotal: number;
}

export interface MonthReconciliation {
  mes: MonthKey;
  totalSaldoCaixes: number;
  hasAnyClosingBalance: boolean;
  saldoInicial: number;
  entradesComputables: number;
  sortidesComputables: number;
  entradaBancsExcluida: number;
  sortidaBancsExcluida: number;
  entradaSeusExcluida: number;
  sortidaSeusExcluida: number;
  saldoTotalCalculado: number;
  quadre: number;
  status: 'cuadrado' | 'descuadre_seus' | 'descuadre' | 'pendiente';
  diagnostic: string;
}

export interface BranchReconciliationResult {
  scope: BranchId | 'TOTAL';
  accounts: {
    account: AccountDefinition & { seuPrefixLabel: string };
    monthly: Record<MonthKey, number | null>;
  }[];
  months: Record<MonthKey, MonthReconciliation>;
}

function emptyMonthRecord(): Record<MonthKey, number> {
  return {
    enero: 0,
    febrero: 0,
    marzo: 0,
    abril: 0,
    mayo: 0,
    junio: 0,
    julio: 0,
    agosto: 0,
    septiembre: 0,
    octubre: 0,
    noviembre: 0,
    diciembre: 0,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function classifyPivotSection(m: Movement): PivotSection | null {
  const cLower = m.concepte.toLowerCase();
  if (m.isInternalTransfer) {
    if (cLower.includes('entrada') || m.entrada > 0) return 'ENTRADA_BANCS';
    if (cLower.includes('sortida') || m.sortida > 0) return 'SORTIDA_BANCS';
  }
  if (m.entrada > 0 && m.sortida === 0) return 'ENTRADES';
  if (m.sortida > 0 && m.entrada === 0) return 'SORTIDES';
  if (cLower.startsWith('i-') || cLower === 'ingresos') return 'ENTRADES';
  if (cLower.startsWith('d-')) return 'SORTIDES';
  if (m.entrada > 0) return 'ENTRADES';
  if (m.sortida > 0) return 'SORTIDES';
  return null;
}

export function buildPivotBlocks(movements: Movement[], scope: BranchId | 'TOTAL'): PivotBlock[] {
  const filtered = scope === 'TOTAL' ? movements : movements.filter((m) => m.seu === scope);

  const maps: Record<PivotSection, Map<string, Record<MonthKey, number>>> = {
    ENTRADES: new Map(),
    ENTRADA_BANCS: new Map(),
    SORTIDA_BANCS: new Map(),
    SORTIDES: new Map(),
  };

  for (const m of filtered) {
    const section = classifyPivotSection(m);
    if (!section) continue;
    const concepte = m.concepte.trim() || '(sin concepto)';
    const amount = section === 'ENTRADES' || section === 'ENTRADA_BANCS' ? m.entrada : m.sortida;
    if (!amount) continue;

    if (!maps[section].has(concepte)) {
      maps[section].set(concepte, emptyMonthRecord());
    }
    const rec = maps[section].get(concepte)!;
    rec[m.mes] = round2(rec[m.mes] + amount);
  }

  const meta: Record<PivotSection, { title: string; subtitle: string; excluded: boolean }> = {
    ENTRADES: {
      title: 'ENTRADES',
      subtitle: 'Ingresos computables en el cálculo de SALDO TOTAL (excluye transferencias entre bancos y sedes)',
      excluded: false,
    },
    ENTRADA_BANCS: {
      title: 'ENTRADA BANCS',
      subtitle: 'Traspasos internos de entrada (entre bancs / SEUS) — excluidos de SALDO TOTAL',
      excluded: true,
    },
    SORTIDA_BANCS: {
      title: 'SORTIDA BANCS',
      subtitle: 'Traspasos internos de salida (entre bancs / SEUS) — excluidos de SALDO TOTAL',
      excluded: true,
    },
    SORTIDES: {
      title: 'SORTIDES',
      subtitle: 'Gastos y pagos computables en el cálculo de SALDO TOTAL (excluye transferencias entre bancos y sedes)',
      excluded: false,
    },
  };

  return (['ENTRADES', 'ENTRADA_BANCS', 'SORTIDA_BANCS', 'SORTIDES'] as PivotSection[]).map((sec) => {
    const sectionMap = maps[sec];
    const monthlyTotals = emptyMonthRecord();
    const rows: PivotRow[] = [];

    for (const [concepte, byMonth] of [...sectionMap.entries()].sort((a, b) =>
      a[0].localeCompare(b[0], 'es', { sensitivity: 'base' })
    )) {
      let rowTotal = 0;
      for (const m of MONTHS) {
        rowTotal = round2(rowTotal + byMonth[m.key]);
        monthlyTotals[m.key] = round2(monthlyTotals[m.key] + byMonth[m.key]);
      }
      rows.push({ concepte, byMonth, total: rowTotal });
    }

    let grandTotal = 0;
    for (const m of MONTHS) grandTotal = round2(grandTotal + monthlyTotals[m.key]);

    return {
      section: sec,
      title: meta[sec].title,
      subtitle: meta[sec].subtitle,
      excludedFromReconciliation: meta[sec].excluded,
      rows,
      monthlyTotals,
      grandTotal,
    };
  });
}

function getAllAccountsWithDynamicDeposits(state: AccountingState): AccountDefinition[] {
  const knownIds = new Set(ACCOUNTS.map((a) => a.id));
  const extraDeposits: AccountDefinition[] = state.deposits
    .filter((d) => !knownIds.has(d.accountId))
    .map((d) => ({
      id: d.accountId,
      seu: d.seu,
      label: d.nombre,
      kind: 'deposito',
      aliases: [d.nombre.toLowerCase()],
      expectedMonthlyFile: false,
    }));
  return [...ACCOUNTS, ...extraDeposits];
}

export function computeReconciliation(
  state: AccountingState,
  scope: BranchId | 'TOTAL'
): BranchReconciliationResult {
  const allAccounts = getAllAccountsWithDynamicDeposits(state);
  const scopeAccounts = (scope === 'TOTAL'
    ? allAccounts
    : allAccounts.filter((a) => a.seu === scope)
  ).map((acc) => {
    const prefixMap: Record<BranchId, string> = {
      GI: 'G- ',
      LLE: 'Ll- ',
      TGN: 'Ta- ',
      BCN: 'Ba- ',
    };
    return {
      account: {
        ...acc,
        seuPrefixLabel: scope === 'TOTAL' ? `${prefixMap[acc.seu]}${acc.label}` : acc.label,
      },
      monthly: Object.fromEntries(
        MONTHS.map((m) => [m.key, state.accountBalances[acc.id]?.[m.key] ?? null])
      ) as Record<MonthKey, number | null>,
    };
  });

  // Orden en TABLA TOTAL igual al Excel: GI, LLE, TGN, BCN
  if (scope === 'TOTAL') {
    const order: BranchId[] = ['GI', 'LLE', 'TGN', 'BCN'];
    scopeAccounts.sort((a, b) => order.indexOf(a.account.seu) - order.indexOf(b.account.seu));
  }

  const filteredMovs =
    scope === 'TOTAL' ? state.movements : state.movements.filter((m) => m.seu === scope);

  const monthsOut = {} as Record<MonthKey, MonthReconciliation>;
  let prevTotalSaldoCaixes =
    scope === 'TOTAL'
      ? round2(
          BRANCHES.reduce((acc, b) => acc + (state.initialJanuaryBalance[b.id] || 0), 0)
        )
      : state.initialJanuaryBalance[scope];

  for (const m of MONTHS) {
    let totalSaldoCaixes = 0;
    let hasAnyClosingBalance = false;
    for (const row of scopeAccounts) {
      const val = row.monthly[m.key];
      if (val !== null && val !== undefined) {
        totalSaldoCaixes = round2(totalSaldoCaixes + val);
        hasAnyClosingBalance = true;
      }
    }

    const monthMovs = filteredMovs.filter((mv) => mv.mes === m.key);
    let entradesComputables = 0;
    let sortidesComputables = 0;
    let entradaBancsExcluida = 0;
    let sortidaBancsExcluida = 0;
    let entradaSeusExcluida = 0;
    let sortidaSeusExcluida = 0;

    for (const mv of monthMovs) {
      if (mv.isInternalTransfer) {
        const lower = mv.concepte.toLowerCase();
        if (lower.includes('seus')) {
          entradaSeusExcluida = round2(entradaSeusExcluida + mv.entrada);
          sortidaSeusExcluida = round2(sortidaSeusExcluida + mv.sortida);
        } else {
          entradaBancsExcluida = round2(entradaBancsExcluida + mv.entrada);
          sortidaBancsExcluida = round2(sortidaBancsExcluida + mv.sortida);
        }
      } else {
        entradesComputables = round2(entradesComputables + mv.entrada);
        sortidesComputables = round2(sortidesComputables + mv.sortida);
      }
    }

    const saldoInicial = prevTotalSaldoCaixes;
    const saldoTotalCalculado = round2(saldoInicial + entradesComputables - sortidesComputables);
    const quadre = round2(totalSaldoCaixes - saldoTotalCalculado);

    const netSeus = round2(entradaSeusExcluida - sortidaSeusExcluida);
    const netBancs = round2(entradaBancsExcluida - sortidaBancsExcluida);

    let status: MonthReconciliation['status'] = 'cuadrado';
    let diagnostic = 'Cuadre exacto (0,00 €).';

    if (!hasAnyClosingBalance && monthMovs.length === 0) {
      status = 'pendiente';
      diagnostic = 'Sin movimientos ni saldos de cierre cargados.';
    } else if (!hasAnyClosingBalance) {
      status = 'descuadre';
      diagnostic = 'Faltan los saldos de cierre de bancos, cajas y depósitos para este mes.';
    } else if (Math.abs(quadre) < 0.02) {
      status = 'cuadrado';
      diagnostic = 'Saldos bancarios + depósitos coinciden con SALDO TOTAL contable.';
    } else if (Math.abs(quadre - netSeus) < 0.05 && Math.abs(netSeus) > 0.01) {
      status = 'descuadre_seus';
      diagnostic = `Diferencia explicada por traspasos entre sedes (Entre bancs SEUS neto: ${netSeus.toLocaleString('es-ES')} €). El global entre las 4 sedes compensa a 0,00 €.`;
    } else if (Math.abs(quadre - netBancs) < 0.05 && Math.abs(netBancs) > 0.01) {
      status = 'descuadre';
      diagnostic = `Desajuste por traspasos internos sin contrapartida o depósito pendiente de reflejar (Entre bancs neto: ${netBancs.toLocaleString('es-ES')} €).`;
    } else {
      status = 'descuadre';
      diagnostic = `Diferencia de ${quadre.toLocaleString('es-ES')} € entre Total saldo caixes y SALDO TOTAL. Verifica saldos de cierre o depósitos del mes.`;
    }

    monthsOut[m.key] = {
      mes: m.key,
      totalSaldoCaixes,
      hasAnyClosingBalance,
      saldoInicial,
      entradesComputables,
      sortidesComputables,
      entradaBancsExcluida,
      sortidaBancsExcluida,
      entradaSeusExcluida,
      sortidaSeusExcluida,
      saldoTotalCalculado,
      quadre,
      status,
      diagnostic,
    };

    prevTotalSaldoCaixes = totalSaldoCaixes;
  }

  return {
    scope,
    accounts: scopeAccounts,
    months: monthsOut,
  };
}

export interface MonthlyCoverageItem {
  account: AccountDefinition;
  file: ImportedFileSummary | null;
}

export function getMonthlyImportCoverage(
  state: AccountingState,
  mes: MonthKey
): {
  items: MonthlyCoverageItem[];
  uploadedCount: number;
  expectedCount: number;
} {
  const monthFiles = state.importedFiles.filter((f) => f.mes === mes);
  const items = EXPECTED_MONTHLY_ACCOUNTS.map((account) => {
    const file = monthFiles.find((f) => f.accountId === account.id) ?? null;
    return { account, file };
  });
  return {
    items,
    uploadedCount: items.filter((i) => i.file !== null).length,
    expectedCount: EXPECTED_MONTHLY_ACCOUNTS.length,
  };
}

export function getDepositLinkedMovements(movements: Movement[]): Movement[] {
  return movements.filter((m) => {
    const s = `${m.descripcio} ${m.concepte} ${m.banc}`.toLowerCase();
    return (
      s.includes('plazo') ||
      s.includes('diposit') ||
      s.includes('dipòsit') ||
      s.includes('deposito') ||
      s.includes('depósito') ||
      s.includes('ahorro a plazo')
    );
  });
}

export function getDepositsTotalByMonth(state: AccountingState, seu?: BranchId): Record<MonthKey, number> {
  const out = emptyMonthRecord();
  const depositAccounts = getAllAccountsWithDynamicDeposits(state).filter(
    (a) => a.kind === 'deposito' && (!seu || a.seu === seu)
  );
  for (const m of MONTHS) {
    let sum = 0;
    for (const acc of depositAccounts) {
      sum += state.accountBalances[acc.id]?.[m.key] ?? 0;
    }
    out[m.key] = round2(sum);
  }
  return out;
}
