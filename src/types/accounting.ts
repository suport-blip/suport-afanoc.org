export type BranchId = 'BCN' | 'TGN' | 'LLE' | 'GI';

export type MonthKey =
  | 'enero'
  | 'febrero'
  | 'marzo'
  | 'abril'
  | 'mayo'
  | 'junio'
  | 'julio'
  | 'agosto'
  | 'septiembre'
  | 'octubre'
  | 'noviembre'
  | 'diciembre';

export type PivotSection =
  | 'ENTRADES'
  | 'ENTRADA_BANCS'
  | 'SORTIDA_BANCS'
  | 'SORTIDES';

export interface Movement {
  id: string;
  sourceName: string;
  banc: string;
  conte: string;
  mesRaw: string;
  mes: MonthKey;
  data: string;
  noDoc: string;
  descripcio: string;
  codi: string;
  concepte: string;
  entrada: number;
  sortida: number;
  totales: number | null;
  seuRaw: string;
  seu: BranchId;
  /**
   * Indica si el movimiento corresponde a transferencias internas entre bancos
   * o entre sedes (I- ENTRADA ENTRE BANCS, D- SORTIDA ENTRE BANCS,
   * I- Entrada entre bancs SEUS, D- Sortida entre bancs SEUS).
   * Por regla contable de AFANOC, NO se contabilizan en ENTRADES/SORTIDES
   * para calcular SALDO TOTAL en el cuadre final.
   */
  isInternalTransfer: boolean;
  anomalies: string[];
}

export interface AccountDefinition {
  id: string;
  seu: BranchId;
  label: string;
  kind: 'caja' | 'banco' | 'deposito';
  /** Nombres esperados de BANC/CONTE o patrones del nombre de fichero */
  aliases: string[];
  /** Si se espera un fichero mensual entre los ~14 ficheros del mes */
  expectedMonthlyFile: boolean;
}

export type BalanceMap = Record<string, Record<MonthKey, number | null>>;

export interface DepositControlItem {
  id: string;
  accountId: string;
  seu: BranchId;
  nombre: string;
  entidad: string;
  estado: 'Activo' | 'Vencido / Cancelado' | 'Renovado';
  vencimiento: string;
  notas: string;
}

export interface ImportedFileSummary {
  id: string;
  fileName: string;
  seu: BranchId;
  mes: MonthKey;
  accountId: string | null;
  accountLabel: string;
  saldoInicial: number | null;
  saldoFinal: number | null;
  movementsCount: number;
  anomalies: string[];
  importedAt: string;
}

export interface DictionaryEntry {
  concepte: string;
  memoria: string;
  tipo: 'Ingreso' | 'Gasto' | 'Excluido';
  sourceYear?: 2023 | 2024 | 'custom';
}

export interface AccountingState {
  year: number;
  movements: Movement[];
  /** Saldos iniciales de enero por sede (y sobreescrituras manuales) */
  initialJanuaryBalance: Record<BranchId, number>;
  /** Saldos de cierre mensuales por accountId (`accountId -> mes -> saldo`) */
  accountBalances: BalanceMap;
  /** Metadatos de control mensual de depósitos */
  deposits: DepositControlItem[];
  /** Registro de ficheros importados */
  importedFiles: ImportedFileSummary[];
  /** Diccionario personalizado de Concepte -> Concepte Memòria */
  memoriaDictionary?: DictionaryEntry[];
  /** Fecha de última modificación */
  updatedAt: string;
}
