import { useEffect, useState } from 'react';
import {
  BookOpenCheck,
  Briefcase,
  CalendarPlus,
  Cloud,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  PiggyBank,
  RotateCcw,
  Table2,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { DadesMemoriaView } from './components/DadesMemoriaView';
import { DashboardSummary } from './components/DashboardSummary';
import { DepositsControlView } from './components/DepositsControlView';
import { ImportadorMensual } from './components/ImportadorMensual';
import { MovementsLedgerView } from './components/MovementsLedgerView';
import { PivotTablesView } from './components/PivotTablesView';
import { ProjectesDashboardView } from './components/ProjectesDashboardView';
import { ACCOUNTS, createEmptyState, loadSeedState } from './data/catalog';
import {
  type MultiYearStore,
  createAccountingRepository,
} from './services/accountingRepository';
import { type ParsedFilePreview, exportConsolidatedWorkbook } from './services/excelImporter';
import type {
  AccountingState,
  BranchId,
  DepositControlItem,
  DictionaryEntry,
  MonthKey,
  Movement,
} from './types/accounting';
import { BRANCHES, MONTHS } from './utils/formatters';

type TabKey =
  | 'resumen'
  | 'importar'
  | 'tablas'
  | 'depositos'
  | 'memoria'
  | 'proyectos'
  | 'movimientos';

const repository = createAccountingRepository();

const JANUARY_DEFAULT_DEPOSITS: Record<string, number> = {
  'bcn-diposit-enginyers': 200000,
  'bcn-diposit-bbva': 40000,
  'bcn-diposit-lacaixa': 600000,
  'tgn-diposit-bbva': 60000,
  'lle-diposit-guissona': 100000,
};

function carryDepositsIntoMonth(
  prev: AccountingState,
  nextBalances: AccountingState['accountBalances'],
  seu: BranchId | 'TOTAL',
  mes: MonthKey
) {
  const monthIdx = MONTHS.findIndex((m) => m.key === mes);
  const depositAccounts = prev.deposits.filter(
    (d) => d.estado !== 'Vencido / Cancelado' && (seu === 'TOTAL' || d.seu === seu)
  );

  for (const dep of depositAccounts) {
    const curVal = nextBalances[dep.accountId]?.[mes];
    if (curVal !== null && curVal !== undefined && curVal !== 0) continue;

    let fillVal: number | null = null;
    if (monthIdx > 0) {
      // Buscar el último saldo conocido en meses anteriores
      for (let i = monthIdx - 1; i >= 0; i--) {
        const candidate = nextBalances[dep.accountId]?.[MONTHS[i].key];
        if (candidate !== null && candidate !== undefined) {
          fillVal = candidate;
          break;
        }
      }
    } else if (prev.year === 2026 && JANUARY_DEFAULT_DEPOSITS[dep.accountId]) {
      fillVal = JANUARY_DEFAULT_DEPOSITS[dep.accountId];
    }

    if (fillVal !== null) {
      nextBalances[dep.accountId] = {
        ...(nextBalances[dep.accountId] || {}),
        [mes]: fillVal,
      };
    }
  }
}

export function App() {
  const [store, setStore] = useState<MultiYearStore | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('resumen');
  const [selectedMonth, setSelectedMonth] = useState<MonthKey>('enero');
  const [pivotScope, setPivotScope] = useState<BranchId | 'TOTAL'>('TOTAL');
  const [showFirebaseModal, setShowFirebaseModal] = useState(false);

  useEffect(() => {
    void repository.loadStore(() => createEmptyState(2026)).then((loaded) => {
      setStore(loaded);
    });
  }, []);

  const state = store ? store.years[store.activeYear] : null;

  function updateState(updater: (prev: AccountingState) => AccountingState) {
    setStore((prevStore) => {
      if (!prevStore) return prevStore;
      const current = prevStore.years[prevStore.activeYear];
      if (!current) return prevStore;
      const nextYearState: AccountingState = {
        ...updater(current),
        updatedAt: new Date().toISOString(),
      };
      const nextStore: MultiYearStore = {
        ...prevStore,
        years: {
          ...prevStore.years,
          [prevStore.activeYear]: nextYearState,
        },
      };
      void repository.saveStore(nextStore);
      return nextStore;
    });
  }

  function handleSelectYear(year: number) {
    setStore((prevStore) => {
      if (!prevStore) return prevStore;
      const nextStore: MultiYearStore = {
        ...prevStore,
        activeYear: year,
      };
      void repository.saveStore(nextStore);
      return nextStore;
    });
  }

  function handleCreateNextYear() {
    if (!store || !state) return;
    const allYears = Object.keys(store.years).map(Number);
    const nextYear = Math.max(...allYears) + 1;
    const base = createEmptyState(nextYear);

    // Arrastrar saldos de cierre de diciembre (o último mes con datos) como saldo inicial de enero del nuevo año
    const lastClosedByBranch: Record<BranchId, number> = {
      BCN: 0,
      TGN: 0,
      LLE: 0,
      GI: 0,
    };

    const depositIds = new Set(state.deposits.map((d) => d.accountId));
    const allKnownAccounts = [
      ...ACCOUNTS,
      ...state.deposits
        .filter((d) => !ACCOUNTS.some((a) => a.id === d.accountId))
        .map((d) => ({ id: d.accountId, seu: d.seu, kind: 'deposito' as const })),
    ];

    for (const b of BRANCHES) {
      let branchSum = 0;
      const branchAccs = allKnownAccounts.filter((a) => a.seu === b.id);
      for (const acc of branchAccs) {
        let lastVal = 0;
        for (let i = MONTHS.length - 1; i >= 0; i--) {
          const v = state.accountBalances[acc.id]?.[MONTHS[i].key];
          if (v !== null && v !== undefined) {
            lastVal = v;
            break;
          }
        }
        branchSum += lastVal;
        if (depositIds.has(acc.id) && lastVal > 0) {
          base.accountBalances[acc.id] = {
            ...(base.accountBalances[acc.id] || {}),
            enero: lastVal,
          };
        }
      }
      lastClosedByBranch[b.id] = Math.round(branchSum * 100) / 100;
    }

    base.initialJanuaryBalance = lastClosedByBranch;
    base.deposits = state.deposits.map((d) => ({ ...d }));

    const nextStore: MultiYearStore = {
      activeYear: nextYear,
      years: {
        ...store.years,
        [nextYear]: base,
      },
    };
    setStore(nextStore);
    setSelectedMonth('enero');
    void repository.saveStore(nextStore);
  }

  function handleCommitImport(
    previews: ParsedFilePreview[],
    options: { replaceExistingSource: boolean; updateClosingBalances: boolean }
  ) {
    updateState((prev) => {
      const incomingSummaries = previews.flatMap((p) => p.summaries);
      const incomingMovements = previews.flatMap((p) => p.movements);
      const incomingNames = new Set(incomingSummaries.map((s) => s.fileName.toLowerCase()));
      const incomingAccountMonths = new Set(
        incomingSummaries
          .filter((s) => s.accountId)
          .map((s) => `${s.accountId}::${s.mes}`)
      );

      let movements = prev.movements;
      let importedFiles = prev.importedFiles;

      if (options.replaceExistingSource) {
        movements = movements.filter((m) => !incomingNames.has(m.sourceName.toLowerCase()));
        importedFiles = importedFiles.filter(
          (f) =>
            !incomingNames.has(f.fileName.toLowerCase()) &&
            !(f.accountId && incomingAccountMonths.has(`${f.accountId}::${f.mes}`))
        );
      }

      const accountBalances = { ...prev.accountBalances };
      if (options.updateClosingBalances) {
        const touchedMonths = new Set<MonthKey>();
        for (const s of incomingSummaries) {
          touchedMonths.add(s.mes);
          if (s.accountId && s.saldoFinal !== null) {
            accountBalances[s.accountId] = {
              ...(accountBalances[s.accountId] || {}),
              [s.mes]: s.saldoFinal,
            };
          }
        }
        for (const mes of touchedMonths) {
          carryDepositsIntoMonth(prev, accountBalances, 'TOTAL', mes);
        }
      }

      if (incomingSummaries.length > 0 && !previews[0].isConsolidatedSheet) {
        setSelectedMonth(incomingSummaries[0].mes);
      }

      return {
        ...prev,
        movements: [...movements, ...incomingMovements],
        importedFiles: [...importedFiles, ...incomingSummaries],
        accountBalances,
      };
    });
  }

  function handleUpdateAccountBalance(accountId: string, mes: MonthKey, value: number | null) {
    updateState((prev) => ({
      ...prev,
      accountBalances: {
        ...prev.accountBalances,
        [accountId]: {
          ...(prev.accountBalances[accountId] || {}),
          [mes]: value,
        },
      },
    }));
  }

  function handleUpdateJanuaryInitial(seu: BranchId, value: number) {
    updateState((prev) => ({
      ...prev,
      initialJanuaryBalance: {
        ...prev.initialJanuaryBalance,
        [seu]: value,
      },
    }));
  }

  function handleSyncClosingBalancesFromFiles(seu: BranchId | 'TOTAL', mes: MonthKey) {
    updateState((prev) => {
      const nextBalances = { ...prev.accountBalances };
      const matchingFiles = prev.importedFiles.filter(
        (f) => f.mes === mes && f.accountId && f.saldoFinal !== null && (seu === 'TOTAL' || f.seu === seu)
      );
      for (const f of matchingFiles) {
        if (!f.accountId) continue;
        nextBalances[f.accountId] = {
          ...(nextBalances[f.accountId] || {}),
          [mes]: f.saldoFinal,
        };
      }
      carryDepositsIntoMonth(prev, nextBalances, seu, mes);
      return {
        ...prev,
        accountBalances: nextBalances,
      };
    });
  }

  function handleUpdateDepositMeta(deposit: DepositControlItem) {
    updateState((prev) => ({
      ...prev,
      deposits: prev.deposits.map((d) => (d.id === deposit.id ? deposit : d)),
    }));
  }

  function handleAddDeposit(
    deposit: DepositControlItem,
    initialBalances: Partial<Record<MonthKey, number>>
  ) {
    updateState((prev) => {
      const blank = Object.fromEntries(MONTHS.map((m) => [m.key, null])) as Record<
        MonthKey,
        number | null
      >;
      return {
        ...prev,
        deposits: [...prev.deposits, deposit],
        accountBalances: {
          ...prev.accountBalances,
          [deposit.accountId]: {
            ...blank,
            ...initialBalances,
          },
        },
      };
    });
  }

  function handleUpdateMovement(updated: Movement) {
    updateState((prev) => ({
      ...prev,
      movements: prev.movements.map((m) => (m.id === updated.id ? updated : m)),
    }));
  }

  function handleSaveDictionaryEntries(entries: DictionaryEntry[], replaceAll = false) {
    updateState((prev) => {
      if (replaceAll) {
        return {
          ...prev,
          memoriaDictionary: entries,
        };
      }
      const existing = prev.memoriaDictionary ?? [];
      const map = new Map(existing.map((e) => [e.concepte.trim().toLowerCase(), e]));
      for (const e of entries) {
        map.set(e.concepte.trim().toLowerCase(), e);
      }
      return {
        ...prev,
        memoriaDictionary: [...map.values()],
      };
    });
  }

  function handleAutoFixAllAnomalies() {
    updateState((prev) => ({
      ...prev,
      movements: prev.movements.map((m) => {
        if (m.anomalies.length === 0) return m;
        let fixedData = m.data;
        if (fixedData && /^\d{4}-/.test(fixedData) && !fixedData.startsWith(`${prev.year}-`)) {
          fixedData = `${prev.year}${fixedData.slice(4)}`;
        }
        return {
          ...m,
          data: fixedData,
          mesRaw: m.mes,
          anomalies: [],
        };
      }),
    }));
  }

  function handleClearCurrentYear() {
    if (!store) return;
    const empty = createEmptyState(store.activeYear);
    const nextStore: MultiYearStore = {
      ...store,
      years: {
        ...store.years,
        [store.activeYear]: empty,
      },
    };
    setStore(nextStore);
    setSelectedMonth('enero');
    void repository.saveStore(nextStore);
  }

  function handleLoadBaseExcel2026() {
    if (!store) return;
    const seed = loadSeedState();
    const nextStore: MultiYearStore = {
      activeYear: 2026,
      years: {
        ...store.years,
        2026: seed,
      },
    };
    setStore(nextStore);
    setSelectedMonth('octubre');
    void repository.saveStore(nextStore);
  }

  if (!store || !state) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}>
        Cargando libro contable de AFANOC...
      </div>
    );
  }

  const availableYears = Object.keys(store.years)
    .map(Number)
    .sort((a, b) => a - b);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-badge">AF</div>
            <div>
              <h1 className="brand-title">AFANOC · Contabilidad, Cuadre y Depósitos</h1>
              <p className="brand-sub">
                Ejercicio {state.year} · Histórico multianual y conciliación de 4 sedes (BCN, TGN, LLE, GI)
              </p>
            </div>
          </div>

          <div className="topbar-actions" style={{ flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <select
                aria-label="Seleccionar ejercicio anual"
                className="select-control"
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  color: '#fff',
                  borderColor: 'rgba(255,255,255,0.25)',
                  padding: '5px 10px',
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
                value={store.activeYear}
                onChange={(e) => handleSelectYear(Number(e.target.value))}
              >
                {availableYears.map((y) => (
                  <option key={y} value={y} style={{ color: '#0f172a' }}>
                    Histórico {y}
                  </option>
                ))}
              </select>
              <button
                className="btn btn-dark btn-sm"
                onClick={handleCreateNextYear}
                title="Abrir un nuevo ejercicio anual heredando los saldos de cierre y depósitos activos"
              >
                <CalendarPlus size={14} /> Nuevo año
              </button>
            </div>

            <button
              className="btn btn-dark btn-sm"
              onClick={() => setShowFirebaseModal(true)}
              title="Estado de almacenamiento y guía de paso a Firebase"
            >
              <Cloud size={14} /> Modo Local (Firebase)
            </button>

            <button
              className="btn btn-dark btn-sm"
              onClick={() => exportConsolidatedWorkbook(state)}
            >
              <Download size={14} /> Exportar Excel
            </button>

            <button
              className="btn btn-dark btn-sm"
              onClick={() => {
                if (
                  window.confirm(
                    `¿Vaciar todos los movimientos, ficheros y saldos del ejercicio ${state.year} para empezar desde cero?`
                  )
                ) {
                  handleClearCurrentYear();
                }
              }}
              title="Borrar todos los movimientos y saldos del año actual para probar desde cero"
            >
              <Trash2 size={14} /> Vaciar todo
            </button>

            <button
              className="btn btn-dark btn-sm"
              onClick={() => {
                if (
                  window.confirm(
                    '¿Cargar los datos del Excel base 2026 (5.308 movimientos) en el ejercicio 2026?'
                  )
                ) {
                  handleLoadBaseExcel2026();
                }
              }}
              title="Cargar el libro Excel base de 2026 como referencia"
            >
              <RotateCcw size={14} /> Cargar base 2026
            </button>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Navegación principal">
          <button
            className={`nav-tab ${activeTab === 'resumen' ? 'active' : ''}`}
            onClick={() => setActiveTab('resumen')}
          >
            <LayoutDashboard size={15} /> Resumen Ejecutivo
          </button>
          <button
            className={`nav-tab ${activeTab === 'importar' ? 'active' : ''}`}
            onClick={() => setActiveTab('importar')}
          >
            <UploadCloud size={15} /> Importación Mensual (14 ficheros)
          </button>
          <button
            className={`nav-tab ${activeTab === 'tablas' ? 'active' : ''}`}
            onClick={() => setActiveTab('tablas')}
          >
            <Table2 size={15} /> Tablas Dinámicas y Saldos
          </button>
          <button
            className={`nav-tab ${activeTab === 'depositos' ? 'active' : ''}`}
            onClick={() => setActiveTab('depositos')}
          >
            <PiggyBank size={15} /> Control de Depósitos
          </button>
          <button
            className={`nav-tab ${activeTab === 'memoria' ? 'active' : ''}`}
            onClick={() => setActiveTab('memoria')}
          >
            <BookOpenCheck size={15} /> Dades Memòria
          </button>
          <button
            className={`nav-tab ${activeTab === 'proyectos' ? 'active' : ''}`}
            onClick={() => setActiveTab('proyectos')}
          >
            <Briefcase size={15} /> Proyectos
          </button>
          <button
            className={`nav-tab ${activeTab === 'movimientos' ? 'active' : ''}`}
            onClick={() => setActiveTab('movimientos')}
          >
            <FileSpreadsheet size={15} /> Consolidados ({state.movements.length.toLocaleString('es-ES')})
          </button>
        </nav>
      </header>

      <main className="main-content">
        {activeTab === 'resumen' && (
          <DashboardSummary
            state={state}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            onNavigateTab={setActiveTab}
            onOpenBranchPivot={(branch) => {
              setPivotScope(branch);
              setActiveTab('tablas');
            }}
          />
        )}

        {activeTab === 'importar' && (
          <ImportadorMensual
            state={state}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            onCommitImport={handleCommitImport}
          />
        )}

        {activeTab === 'tablas' && (
          <PivotTablesView
            state={state}
            scope={pivotScope}
            onChangeScope={setPivotScope}
            onUpdateAccountBalance={handleUpdateAccountBalance}
            onUpdateJanuaryInitial={handleUpdateJanuaryInitial}
            onSyncClosingBalancesFromFiles={handleSyncClosingBalancesFromFiles}
          />
        )}

        {activeTab === 'depositos' && (
          <DepositsControlView
            state={state}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            onUpdateAccountBalance={handleUpdateAccountBalance}
            onUpdateDepositMeta={handleUpdateDepositMeta}
            onAddDeposit={handleAddDeposit}
            onAutoReconcileDeposits={(mes) => handleSyncClosingBalancesFromFiles('TOTAL', mes)}
          />
        )}

        {activeTab === 'memoria' && (
          <DadesMemoriaView
            state={state}
            onSaveDictionaryEntries={handleSaveDictionaryEntries}
          />
        )}

        {activeTab === 'proyectos' && <ProjectesDashboardView state={state} />}

        {activeTab === 'movimientos' && (
          <MovementsLedgerView
            movements={state.movements}
            onUpdateMovement={handleUpdateMovement}
            onAutoFixAllAnomalies={handleAutoFixAllAnomalies}
          />
        )}
      </main>

      {showFirebaseModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'grid',
            placeItems: 'center',
            zIndex: 50,
            padding: 16,
          }}
          onClick={() => setShowFirebaseModal(false)}
        >
          <div
            className="card"
            style={{ maxWidth: 620, width: '100%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-header">
              <h3 className="card-title">
                <Cloud size={17} color="var(--primary)" /> Arquitectura Local, Histórico Anual y Firebase
              </h3>
              <button className="btn btn-sm" onClick={() => setShowFirebaseModal(false)}>
                <X size={15} />
              </button>
            </div>
            <div className="card-body" style={{ fontSize: 13.5, lineHeight: 1.55 }}>
              <p style={{ marginTop: 0 }}>
                Cada ejercicio anual se guarda en un histórico independiente (<code>MultiYearStore</code> en{' '}
                <code>src/services/accountingRepository.ts</code>) para que puedas consultar años anteriores sin perder datos al abrir nuevos ejercicios.
              </p>
              <p>
                <strong>Pasos para pasarla a web compartida con Firebase:</strong>
              </p>
              <ol style={{ paddingLeft: 20 }}>
                <li>
                  Crear un proyecto en Firebase Console y activar <strong>Authentication</strong> (acceso restringido al dominio <code>@afanoc.org</code>) y <strong>Cloud Firestore</strong>.
                </li>
                <li>
                  Configurar las variables <code>VITE_FIREBASE_API_KEY</code> y <code>VITE_FIREBASE_PROJECT_ID</code> en <code>src/services/firebaseConfig.ts</code>.
                </li>
                <li>
                  Persistir la colección <code>ejercicios/{'{year}'}</code> en Firestore y desplegar con <code>firebase deploy</code> en Firebase Hosting.
                </li>
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
