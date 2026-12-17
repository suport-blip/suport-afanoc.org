import seedWorkbook from './seedWorkbook.json';
import type {
  AccountDefinition,
  AccountingState,
  BalanceMap,
  DepositControlItem,
  ImportedFileSummary,
  Movement,
} from '../types/accounting';

export const ACCOUNTS: AccountDefinition[] = [
  // Barcelona (6 ficheros mensuales + 3 depósitos = 9 filas)
  {
    id: 'bcn-caixa-petita',
    seu: 'BCN',
    label: 'Caixa petita',
    kind: 'caja',
    aliases: ['caixeta', 'caixa petita bcn'],
    expectedMonthlyFile: true,
  },
  {
    id: 'bcn-bbva',
    seu: 'BCN',
    label: 'BBVA/CX',
    kind: 'banco',
    aliases: ['bbva 2026', 'bbva .xls', 'bbva cx'],
    expectedMonthlyFile: true,
  },
  {
    id: 'bcn-bbva-loteria',
    seu: 'BCN',
    label: 'BBVA/CX donacions /loteria',
    kind: 'banco',
    aliases: ['bbva loteria', 'bbva/cx donacions'],
    expectedMonthlyFile: true,
  },
  {
    id: 'bcn-lacaixa',
    seu: 'BCN',
    label: 'La Caixa',
    kind: 'banco',
    aliases: ['la caixa afanoc'],
    expectedMonthlyFile: true,
  },
  {
    id: 'bcn-lacaixa-donacions',
    seu: 'BCN',
    label: 'La Caixa Donacions',
    kind: 'banco',
    aliases: ['la caixa donacions'],
    expectedMonthlyFile: true,
  },
  {
    id: 'bcn-enginyers',
    seu: 'BCN',
    label: "Caixa d'Enginyers",
    kind: 'banco',
    aliases: ['enginyers'],
    expectedMonthlyFile: true,
  },
  {
    id: 'bcn-diposit-enginyers',
    seu: 'BCN',
    label: "Diposit 1 Caixa d'Enginyers",
    kind: 'deposito',
    aliases: ['diposit 1 enginyers'],
    expectedMonthlyFile: false,
  },
  {
    id: 'bcn-diposit-bbva',
    seu: 'BCN',
    label: 'Diposit 1 BBVA/CX',
    kind: 'deposito',
    aliases: ['diposit 1 bbva'],
    expectedMonthlyFile: false,
  },
  {
    id: 'bcn-diposit-lacaixa',
    seu: 'BCN',
    label: 'Diposit La Caixa',
    kind: 'deposito',
    aliases: ['diposit la caixa'],
    expectedMonthlyFile: false,
  },

  // Tarragona (3 ficheros mensuales + 1 depósito = 4 filas)
  {
    id: 'tgn-caixa-petita',
    seu: 'TGN',
    label: 'Caixa petita',
    kind: 'caja',
    aliases: ['caixeta tarragona'],
    expectedMonthlyFile: true,
  },
  {
    id: 'tgn-bbva',
    seu: 'TGN',
    label: 'BBVA/CX',
    kind: 'banco',
    aliases: ['bbva tarragona'],
    expectedMonthlyFile: true,
  },
  {
    id: 'tgn-lacaixa',
    seu: 'TGN',
    label: 'La Caixa',
    kind: 'banco',
    aliases: ['la caixa tarragona'],
    expectedMonthlyFile: true,
  },
  {
    id: 'tgn-diposit-bbva',
    seu: 'TGN',
    label: 'Diposit 1 BBVA/CX',
    kind: 'deposito',
    aliases: ['diposit tgn bbva'],
    expectedMonthlyFile: false,
  },

  // Lleida (3 ficheros mensuales + 1 depósito = 4 filas)
  {
    id: 'lle-caixa-petita',
    seu: 'LLE',
    label: 'Caixa petita',
    kind: 'caja',
    aliases: ['caixeta lleida'],
    expectedMonthlyFile: true,
  },
  {
    id: 'lle-guissona',
    seu: 'LLE',
    label: 'Caixa Guissona',
    kind: 'banco',
    aliases: ['guissona lleida', 'guissona'],
    expectedMonthlyFile: true,
  },
  {
    id: 'lle-lacaixa',
    seu: 'LLE',
    label: 'La Caixa',
    kind: 'banco',
    aliases: ['la caixa lleida'],
    expectedMonthlyFile: true,
  },
  {
    id: 'lle-diposit-guissona',
    seu: 'LLE',
    label: 'Dipòsit Caixa Guissona',
    kind: 'deposito',
    aliases: ['diposit caixa guissona'],
    expectedMonthlyFile: false,
  },

  // Girona (2 ficheros mensuales + 0 depósitos = 2 filas)
  {
    id: 'gi-caixa-petita',
    seu: 'GI',
    label: 'Caixa petita',
    kind: 'caja',
    aliases: ['caixeta girona'],
    expectedMonthlyFile: true,
  },
  {
    id: 'gi-lacaixa',
    seu: 'GI',
    label: 'La Caixa',
    kind: 'banco',
    aliases: ['la caixa afanoc girona', 'la caixa girona'],
    expectedMonthlyFile: true,
  },
];

export const EXPECTED_MONTHLY_ACCOUNTS = ACCOUNTS.filter((a) => a.expectedMonthlyFile);

export const INITIAL_DEPOSITS: DepositControlItem[] = [
  {
    id: 'dep-bcn-eng',
    accountId: 'bcn-diposit-enginyers',
    seu: 'BCN',
    nombre: "Diposit 1 Caixa d'Enginyers",
    entidad: "Caixa d'Enginyers",
    estado: 'Activo',
    vencimiento: '2026-12-31',
    notas: 'Depósito a plazo fijo sede Barcelona (200.000 € estables Ene–Oct).',
  },
  {
    id: 'dep-bcn-bbva',
    accountId: 'bcn-diposit-bbva',
    seu: 'BCN',
    nombre: 'Diposit 1 BBVA/CX',
    entidad: 'BBVA',
    estado: 'Activo',
    vencimiento: '2026-12-31',
    notas: 'Depósito sede Barcelona (40.000 € estables Ene–Oct).',
  },
  {
    id: 'dep-bcn-lacaixa',
    accountId: 'bcn-diposit-lacaixa',
    seu: 'BCN',
    nombre: 'Diposit La Caixa',
    entidad: 'CaixaBank / La Caixa',
    estado: 'Activo',
    vencimiento: '2026-12-31',
    notas: 'Reducción de 600.000 € a 400.000 € en septiembre por vencimiento parcial (200.000 € en AHORRO A PLAZO). Revisar constitución en octubre.',
  },
  {
    id: 'dep-tgn-bbva',
    accountId: 'tgn-diposit-bbva',
    seu: 'TGN',
    nombre: 'Diposit 1 BBVA/CX',
    entidad: 'BBVA',
    estado: 'Activo',
    vencimiento: '2026-12-31',
    notas: 'Depósito sede Tarragona (60.000 € estables Ene–Nov).',
  },
  {
    id: 'dep-lle-guissona',
    accountId: 'lle-diposit-guissona',
    seu: 'LLE',
    nombre: 'Dipòsit Caixa Guissona',
    entidad: 'Caixa Guissona',
    estado: 'Activo',
    vencimiento: '2026-12-31',
    notas: 'Depósito sede Lleida (100.000 € estables Ene–Nov).',
  },
];

export function createEmptyState(year = 2026): AccountingState {
  const emptyBalances: BalanceMap = {};
  for (const acc of ACCOUNTS) {
    emptyBalances[acc.id] = {
      enero: null,
      febrero: null,
      marzo: null,
      abril: null,
      mayo: null,
      junio: null,
      julio: null,
      agosto: null,
      septiembre: null,
      octubre: null,
      noviembre: null,
      diciembre: null,
    };
  }

  return {
    year,
    movements: [],
    initialJanuaryBalance:
      year === 2026
        ? {
            BCN: 1233948.02,
            TGN: 273105.46,
            LLE: 292444.38,
            GI: 11413.96,
          }
        : {
            BCN: 0,
            TGN: 0,
            LLE: 0,
            GI: 0,
          },
    accountBalances: emptyBalances,
    deposits: INITIAL_DEPOSITS.map((d) => ({ ...d })),
    importedFiles: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadSeedState(): AccountingState {
  const raw = seedWorkbook as unknown as {
    year: number;
    movements: Movement[];
    initialJanuaryBalance: AccountingState['initialJanuaryBalance'];
    accountBalances: BalanceMap;
    importedFiles: ImportedFileSummary[];
  };

  return {
    year: raw.year,
    movements: raw.movements,
    initialJanuaryBalance: { ...raw.initialJanuaryBalance },
    accountBalances: JSON.parse(JSON.stringify(raw.accountBalances)) as BalanceMap,
    deposits: INITIAL_DEPOSITS.map((d) => ({ ...d })),
    importedFiles: raw.importedFiles.map((f) => ({ ...f })),
    updatedAt: new Date().toISOString(),
  };
}
