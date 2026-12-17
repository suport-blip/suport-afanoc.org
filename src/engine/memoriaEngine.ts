import * as XLSX from 'xlsx';
import rawDict from '../data/memoriaDictionary.json';
import type {
  AccountingState,
  BranchId,
  DictionaryEntry,
  MonthKey,
  Movement,
} from '../types/accounting';

export const MEMORIA_INGRESOS_CATEGORIES = [
  'Socios y socias',
  'Fondos privados y donaciones',
  'Fondos propios',
  'Fondos públicos',
] as const;

export const MEMORIA_GASTOS_CATEGORIES = [
  'Gestión y administración',
  'Proyecto La Casa dels Xuklis',
  'Proyectos AFANOC',
  'Proyectos comunicación y sensibilización',
] as const;

export const PERSONAL_CONCEPTS = [
  'D- Personal Finiquitos',
  'D- Personal IRPF mod. 115/111',
  'D- Personal Nomines',
  'D- Personal Seguretat Socia',
] as const;

function normKey(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function getDefaultDictionary(): DictionaryEntry[] {
  const map = new Map<string, DictionaryEntry>();
  // Primero 2023 (fallback), luego 2024 (prioritario, coincide con nomenclatura I-/D- actual)
  for (const item of rawDict.dict2023) {
    const tipo =
      item.tipo === 'Ingreso' || item.tipo === 'Gasto' ? item.tipo : 'Excluido';
    const key = normKey(item.concepte);
    if (!map.has(key)) {
      map.set(key, {
        concepte: item.concepte.trim(),
        memoria: item.memoria.trim(),
        tipo,
        sourceYear: 2023,
      });
    }
  }
  for (const item of rawDict.dict2024) {
    const tipo =
      item.tipo === 'Ingreso' || item.tipo === 'Gasto' ? item.tipo : 'Excluido';
    const key = normKey(item.concepte);
    map.set(key, {
      concepte: item.concepte.trim(),
      memoria: item.memoria.trim(),
      tipo,
      sourceYear: 2024,
    });
  }
  return [...map.values()];
}

export function buildDictionaryLookup(
  customEntries?: DictionaryEntry[]
): Map<string, DictionaryEntry> {
  const lookup = new Map<string, DictionaryEntry>();
  for (const entry of getDefaultDictionary()) {
    lookup.set(normKey(entry.concepte), entry);
  }
  if (customEntries) {
    for (const entry of customEntries) {
      lookup.set(normKey(entry.concepte), entry);
    }
  }
  return lookup;
}

export function getEffectiveDictionary(
  customEntries?: DictionaryEntry[]
): DictionaryEntry[] {
  return [...buildDictionaryLookup(customEntries).values()].sort((a, b) =>
    a.concepte.localeCompare(b.concepte, 'es')
  );
}

export async function parseDictionaryFromExcel(file: File): Promise<DictionaryEntry[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName =
    wb.SheetNames.find((s) => s.toLowerCase().includes('dic')) ?? wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], {
    header: 1,
    defval: '',
  });

  const result: DictionaryEntry[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    // Bloque izquierdo (A, B, C)
    const cLeft = String(r[0] ?? '').trim();
    const mLeft = r[1] && r[1] !== 0 ? String(r[1]).trim() : '';
    const tLeft = String(r[2] ?? '').trim();
    if (cLeft && cLeft.toUpperCase() !== 'CONCEPTE') {
      result.push({
        concepte: cLeft,
        memoria: mLeft,
        tipo: tLeft === 'Ingreso' || tLeft === 'Gasto' ? tLeft : 'Excluido',
        sourceYear: 2023,
      });
    }
    // Bloque derecho (E, F, G)
    const cRight = String(r[4] ?? '').trim();
    const mRight = r[5] && r[5] !== 0 ? String(r[5]).trim() : '';
    const tRight = String(r[6] ?? '').trim();
    if (cRight && cRight.toUpperCase() !== 'CONCEPTE') {
      result.push({
        concepte: cRight,
        memoria: mRight,
        tipo: tRight === 'Ingreso' || tRight === 'Gasto' ? tRight : 'Excluido',
        sourceYear: 2024,
      });
    }
  }
  return result;
}

export interface MemoriaPivotRow {
  concepteMemoria: string;
  entrada: number;
  sortida: number;
}

export interface PersonalSplitRow {
  concepte: string;
  BCN: number;
  GI: number;
  LLE: number;
  TGN: number;
  total: number;
}

export interface DadesMemoriaResult {
  pivotRows: MemoriaPivotRow[];
  totalPivotEntrada: number;
  totalPivotSortida: number;
  ingresosResumen: { label: string; amount: number }[];
  totalMemoriaIngresos: number;
  gastosResumen: { label: string; amount: number }[];
  totalMemoriaGastosSinPersonal: number;
  personalRows: PersonalSplitRow[];
  personalTotalsByBranch: Record<BranchId, number>;
  totalPersonal: number;
  totalMemoriaGastosConPersonal: number;
  unmappedConcepts: { concepte: string; entrada: number; sortida: number; count: number }[];
}

export function computeDadesMemoria(
  state: AccountingState,
  branchFilter: BranchId | 'ALL' = 'ALL',
  monthFilter: MonthKey | 'ALL' = 'ALL'
): DadesMemoriaResult {
  const lookup = buildDictionaryLookup(state.memoriaDictionary);

  const filtered = state.movements.filter((m) => {
    if (branchFilter !== 'ALL' && m.seu !== branchFilter) return false;
    if (monthFilter !== 'ALL' && m.mes !== monthFilter) return false;
    return true;
  });

  const pivotMap = new Map<string, { entrada: number; sortida: number }>();
  const personalMap = new Map<string, PersonalSplitRow>();
  for (const p of PERSONAL_CONCEPTS) {
    personalMap.set(normKey(p), {
      concepte: p,
      BCN: 0,
      GI: 0,
      LLE: 0,
      TGN: 0,
      total: 0,
    });
  }
  const unmappedMap = new Map<
    string,
    { concepte: string; entrada: number; sortida: number; count: number }
  >();

  for (const m of filtered) {
    const cleanConcept = m.concepte.trim();
    const k = normKey(cleanConcept);

    // ¿Es una partida de Personal a repartir?
    if (personalMap.has(k)) {
      const pRow = personalMap.get(k)!;
      pRow[m.seu] = round2(pRow[m.seu] + m.sortida);
      pRow.total = round2(pRow.total + m.sortida);
      continue;
    }

    const dict = lookup.get(k);
    if (!dict) {
      if (!m.isInternalTransfer && (m.entrada > 0 || m.sortida > 0)) {
        const cur = unmappedMap.get(k) ?? {
          concepte: cleanConcept,
          entrada: 0,
          sortida: 0,
          count: 0,
        };
        cur.entrada = round2(cur.entrada + m.entrada);
        cur.sortida = round2(cur.sortida + m.sortida);
        cur.count += 1;
        unmappedMap.set(k, cur);
      }
      continue;
    }

    // Excluir conceptos marcados con 0 / Excluido (entre bancs, diposits banc, etc.)
    if (!dict.memoria || dict.tipo === 'Excluido') continue;

    const bucket = pivotMap.get(dict.memoria) ?? { entrada: 0, sortida: 0 };
    bucket.entrada = round2(bucket.entrada + m.entrada);
    bucket.sortida = round2(bucket.sortida + m.sortida);
    pivotMap.set(dict.memoria, bucket);
  }

  const pivotRows: MemoriaPivotRow[] = [...pivotMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'es'))
    .map(([concepteMemoria, vals]) => ({
      concepteMemoria,
      entrada: vals.entrada,
      sortida: vals.sortida,
    }));

  const totalPivotEntrada = round2(pivotRows.reduce((s, r) => s + r.entrada, 0));
  const totalPivotSortida = round2(pivotRows.reduce((s, r) => s + r.sortida, 0));

  const ingresosResumen = MEMORIA_INGRESOS_CATEGORIES.map((cat) => ({
    label: cat,
    amount: pivotMap.get(cat)?.entrada ?? 0,
  }));
  const totalMemoriaIngresos = round2(ingresosResumen.reduce((s, r) => s + r.amount, 0));

  const gastosResumen = MEMORIA_GASTOS_CATEGORIES.map((cat) => ({
    label: cat,
    amount: pivotMap.get(cat)?.sortida ?? 0,
  }));
  const totalMemoriaGastosSinPersonal = round2(gastosResumen.reduce((s, r) => s + r.amount, 0));

  const personalRows = [...personalMap.values()];
  const personalTotalsByBranch: Record<BranchId, number> = {
    BCN: round2(personalRows.reduce((s, r) => s + r.BCN, 0)),
    GI: round2(personalRows.reduce((s, r) => s + r.GI, 0)),
    LLE: round2(personalRows.reduce((s, r) => s + r.LLE, 0)),
    TGN: round2(personalRows.reduce((s, r) => s + r.TGN, 0)),
  };
  const totalPersonal = round2(personalRows.reduce((s, r) => s + r.total, 0));
  const totalMemoriaGastosConPersonal = round2(totalMemoriaGastosSinPersonal + totalPersonal);

  return {
    pivotRows,
    totalPivotEntrada,
    totalPivotSortida,
    ingresosResumen,
    totalMemoriaIngresos,
    gastosResumen,
    totalMemoriaGastosSinPersonal,
    personalRows,
    personalTotalsByBranch,
    totalPersonal,
    totalMemoriaGastosConPersonal,
    unmappedConcepts: [...unmappedMap.values()].sort((a, b) =>
      a.concepte.localeCompare(b.concepte, 'es')
    ),
  };
}

export interface ProjectLine {
  label: string;
  amount: number;
}

export interface ProjectCardData {
  id: string;
  title: string;
  subtitle: string;
  ingresos: ProjectLine[];
  totalIngresos: number;
  despeses: ProjectLine[];
  totalDespeses: number;
  benefici: number;
  mode: 'resultado' | 'solo_ingresos' | 'solo_gastos';
}

function sumConcepts(
  movements: Movement[],
  concepts: string[],
  field: 'entrada' | 'sortida'
): number {
  const keys = new Set(concepts.map(normKey));
  let total = 0;
  for (const m of movements) {
    if (keys.has(normKey(m.concepte))) {
      total += m[field];
    }
  }
  return round2(total);
}

export function computeProjectesDashboard(
  state: AccountingState,
  branchFilter: BranchId | 'ALL' = 'ALL',
  monthFilter: MonthKey | 'ALL' = 'ALL'
): ProjectCardData[] {
  const movs = state.movements.filter((m) => {
    if (branchFilter !== 'ALL' && m.seu !== branchFilter) return false;
    if (monthFilter !== 'ALL' && m.mes !== monthFilter) return false;
    return true;
  });

  const gorraIn: ProjectLine[] = [
    { label: 'I- CAMPANYA GORRA', amount: sumConcepts(movs, ['I- CAMPANYA GORRA'], 'entrada') },
    {
      label: 'I- Campanya Gorra en curs actual',
      amount: sumConcepts(movs, ['I- Campanya Gorra en curs actual'], 'entrada'),
    },
    {
      label: 'I- CAMPANYA GORRA NOVA',
      amount: sumConcepts(movs, ['I- CAMPANYA GORRA NOVA'], 'entrada'),
    },
    {
      label: 'I- Campanya Gorra Breda',
      amount: sumConcepts(movs, ['I- Campanya Gorra Breda'], 'entrada'),
    },
    {
      label: 'I- Campanya Gorra Reus',
      amount: sumConcepts(movs, ['I- Campanya Gorra Reus'], 'entrada'),
    },
    {
      label: 'I- Campanya Gorra Molins / Alpicat',
      amount: sumConcepts(
        movs,
        ['I- Campanya Gorra Molins', 'I- Campanya Gorra Alpicat'],
        'entrada'
      ),
    },
  ].filter((l, idx) => idx < 4 || l.amount > 0);

  const gorraOut: ProjectLine[] = [
    { label: 'D- Compra gorra', amount: sumConcepts(movs, ['D- Compra gorra'], 'sortida') },
    {
      label: 'D- Produccio events Gorra',
      amount: sumConcepts(movs, ['D- Produccio events Gorra'], 'sortida'),
    },
  ];
  const gorraTotIn = round2(gorraIn.reduce((s, l) => s + l.amount, 0));
  const gorraTotOut = round2(gorraOut.reduce((s, l) => s + l.amount, 0));

  const rpxIn: ProjectLine[] = [
    {
      label: 'I- Campanya Rock pels Xuklis',
      amount: sumConcepts(movs, ['I- Campanya Rock pels Xuklis'], 'entrada'),
    },
  ];
  const rpxOut: ProjectLine[] = [
    {
      label: 'D- Produccio events RPX',
      amount: sumConcepts(movs, ['D- Produccio events RPX'], 'sortida'),
    },
  ];
  const rpxTotIn = rpxIn[0].amount;
  const rpxTotOut = rpxOut[0].amount;

  const marxIn: ProjectLine[] = [
    { label: 'I- Marxandatge venda', amount: sumConcepts(movs, ['I- Marxandatge venda'], 'entrada') },
  ];
  const marxOut: ProjectLine[] = [
    {
      label: 'D- Marxandatge pagament',
      amount: sumConcepts(movs, ['D- Marxandatge pagament'], 'sortida'),
    },
  ];
  const marxTotIn = marxIn[0].amount;
  const marxTotOut = marxOut[0].amount;

  const donSubConcepts = [
    'I- Donacions empreses',
    'I- Donacions personals i Fundacions',
    'I- Donacions Plataformes',
    'I- Subvenció Ajuntament Barcelona',
    'I- Subvenció Ajuntament Lleida',
    'I- Subvenció Ajuntament Tarragona',
    'I- Subvenció Ajuntaments resta',
    'I- subvencio Ajut ICO CatSalut',
    'I- Subvenció Diputació Barcelona',
    'I- Subvencio Generalitat Drets Socials',
    'I- Subvenció Generalitat Salut',
    'I- Subvenció Diputació Girona',
    'I- Subvenció Diputació Lleida',
    'I- Subvenció Diputació Tarragona',
    'I- Subvenció Federación Española',
    'I- Subvencio la Caixa',
    'I- Subvencio Fundació Once (Cocemfe)',
  ];
  const donSubIn: ProjectLine[] = donSubConcepts
    .map((c) => ({ label: c, amount: sumConcepts(movs, [c], 'entrada') }))
    .filter((l) => l.amount > 0);
  const donSubTotIn = round2(donSubIn.reduce((s, l) => s + l.amount, 0));

  const xuklisOut: ProjectLine[] = [
    {
      label: 'COMPRA DE MATERIALS',
      amount: sumConcepts(movs, ['D- AFANOC Compra de materials'], 'sortida'),
    },
    {
      label: 'CONTRACTES DE MANTENIMENT',
      amount: sumConcepts(movs, ['D- AFANOC Contractes de manteniment'], 'sortida'),
    },
    { label: 'AIGUA', amount: sumConcepts(movs, ['D- AFANOC Aigua'], 'sortida') },
    { label: 'LLUM', amount: sumConcepts(movs, ['D- AFANOC Llum'], 'sortida') },
    { label: 'GAS', amount: sumConcepts(movs, ['D- AFANOC Gas'], 'sortida') },
    {
      label: 'OBRES I REPARACIONS',
      amount: sumConcepts(movs, ['D- AFANOC obres i reparacions'], 'sortida'),
    },
    {
      label: 'REPOSICIONS I COMPRES DE MOBILIARI',
      amount: sumConcepts(movs, ['D- AFANOC Reposicions i compres de mobiliari'], 'sortida'),
    },
    {
      label: 'TELÈFON OFICINA + MÒBILS',
      amount: sumConcepts(
        movs,
        ['D- AFANOC Telèfon oficina', 'D- AFANOC Telèfon Mòbils'],
        'sortida'
      ),
    },
    {
      label: 'TALLER CASA XUKLIS',
      amount: sumConcepts(movs, ['D- Tallers Casa Xuklis'], 'sortida'),
    },
  ];
  const xuklisTotOut = round2(xuklisOut.reduce((s, l) => s + l.amount, 0));

  const extOutConcepts = [
    'D- Assegurances/riscos laborals/Auditoria/Advocat',
    'D- Comunicacio',
    'D- Gestoria',
    'D- Informatica',
    'D- Oficina Materials/compres',
    'D- Publicitat campanyes/AFANOC',
    'D- Renting furgoneta',
    'D- SUPERVISIO',
    'D- Transports/Trameses',
  ];
  const extOut: ProjectLine[] = extOutConcepts.map((c) => ({
    label: c,
    amount: sumConcepts(movs, [c], 'sortida'),
  }));
  const extTotOut = round2(extOut.reduce((s, l) => s + l.amount, 0));

  const impIn: ProjectLine[] = [
    'I- Campanya Hard Core Hits Càncer',
    "I- Campanya Implica't",
    'I- Campanya Sant Jordi',
    'I- Campanya Transperfect',
  ].map((c) => ({ label: c, amount: sumConcepts(movs, [c], 'entrada') }));
  const impOut: ProjectLine[] = [
    'D- Produccio events implicat o AFANOC',
    'D- Producció Sant Jordi',
  ].map((c) => ({ label: c, amount: sumConcepts(movs, [c], 'sortida') }));
  const impTotIn = round2(impIn.reduce((s, l) => s + l.amount, 0));
  const impTotOut = round2(impOut.reduce((s, l) => s + l.amount, 0));

  const hospOut: ProjectLine[] = [
    'D- Tallers Hospital VH',
    'D- Reflexoterapia',
  ].map((c) => ({ label: c, amount: sumConcepts(movs, [c], 'sortida') }));
  const hospTotOut = round2(hospOut.reduce((s, l) => s + l.amount, 0));

  return [
    {
      id: 'gorra',
      title: 'CAMPANYA GORRA',
      subtitle: "Posa't la Gorra (totes les edicions)",
      ingresos: gorraIn,
      totalIngresos: gorraTotIn,
      despeses: gorraOut,
      totalDespeses: gorraTotOut,
      benefici: round2(gorraTotIn - gorraTotOut),
      mode: 'resultado',
    },
    {
      id: 'rpx',
      title: 'CAMPANYA RPX',
      subtitle: 'Rock pels Xuklis',
      ingresos: rpxIn,
      totalIngresos: rpxTotIn,
      despeses: rpxOut,
      totalDespeses: rpxTotOut,
      benefici: round2(rpxTotIn - rpxTotOut),
      mode: 'resultado',
    },
    {
      id: 'marxandatge',
      title: 'Marxandatge',
      subtitle: 'Venta y pago de merchandising',
      ingresos: marxIn,
      totalIngresos: marxTotIn,
      despeses: marxOut,
      totalDespeses: marxTotOut,
      benefici: round2(marxTotIn - marxTotOut),
      mode: 'resultado',
    },
    {
      id: 'implicats',
      title: 'IMPLICATS',
      subtitle: "Campañas solidarias externas (Implica't, Hard Core, Sant Jordi, Transperfect)",
      ingresos: impIn,
      totalIngresos: impTotIn,
      despeses: impOut,
      totalDespeses: impTotOut,
      benefici: round2(impTotIn - impTotOut),
      mode: 'resultado',
    },
    {
      id: 'donacions-subvencions',
      title: 'Donacions / Subvencions',
      subtitle: 'Donaciones privadas, fondos públicos y fundaciones',
      ingresos: donSubIn,
      totalIngresos: donSubTotIn,
      despeses: [],
      totalDespeses: 0,
      benefici: donSubTotIn,
      mode: 'solo_ingresos',
    },
    {
      id: 'casa-xuklis',
      title: 'CASA XUKLIS',
      subtitle: 'Mantenimiento, suministros, obras y talleres Casa dels Xuklis',
      ingresos: [],
      totalIngresos: 0,
      despeses: xuklisOut,
      totalDespeses: xuklisTotOut,
      benefici: round2(-xuklisTotOut),
      mode: 'solo_gastos',
    },
    {
      id: 'empreses-externes',
      title: 'EMPRESES EXTERNES',
      subtitle: 'Servicios externos, gestoría, informática, seguros y comunicación',
      ingresos: [],
      totalIngresos: 0,
      despeses: extOut,
      totalDespeses: extTotOut,
      benefici: round2(-extTotOut),
      mode: 'solo_gastos',
    },
    {
      id: 'hospitals',
      title: 'HOSPITALS',
      subtitle: 'Talleres Hospital Vall d’Hebron y reflexoterapia',
      ingresos: [],
      totalIngresos: 0,
      despeses: hospOut,
      totalDespeses: hospTotOut,
      benefici: round2(-hospTotOut),
      mode: 'solo_gastos',
    },
  ];
}
