import * as XLSX from 'xlsx';
import { ACCOUNTS } from '../data/catalog';
import { buildPivotBlocks, computeReconciliation } from '../engine/accountingEngine';
import type {
  AccountingState,
  BranchId,
  ImportedFileSummary,
  MonthKey,
  Movement,
} from '../types/accounting';
import {
  BRANCHES,
  MONTHS,
  detectMonthFromFilename,
  formatExcelDate,
  isInternalTransferCategory,
  normalizeBranch,
  normalizeMonth,
  parseLocalizedNumber,
} from '../utils/formatters';

export interface ParsedFilePreview {
  fileName: string;
  isConsolidatedSheet: boolean;
  movements: Movement[];
  summaries: ImportedFileSummary[];
  anomaliesCount: number;
}

export function matchAccountId(
  seu: BranchId,
  banc: string,
  conte: string,
  fileName: string
): string | null {
  const txt = `${banc} ${conte} ${fileName}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const branchAccounts = ACCOUNTS.filter((a) => a.seu === seu && a.expectedMonthlyFile);

  if (seu === 'BCN') {
    if (txt.includes('caixeta') || txt.includes('caixa petita')) return 'bcn-caixa-petita';
    if (txt.includes('loteria')) return 'bcn-bbva-loteria';
    if (txt.includes('bbva')) return 'bcn-bbva';
    if (txt.includes('enginyers')) return 'bcn-enginyers';
    if (txt.includes('donacions')) return 'bcn-lacaixa-donacions';
    if (txt.includes('la caixa')) return 'bcn-lacaixa';
  } else if (seu === 'TGN') {
    if (txt.includes('caixeta') || txt.includes('caixa petita')) return 'tgn-caixa-petita';
    if (txt.includes('bbva')) return 'tgn-bbva';
    if (txt.includes('la caixa')) return 'tgn-lacaixa';
  } else if (seu === 'LLE') {
    if (txt.includes('caixeta') || txt.includes('caixa petita')) return 'lle-caixa-petita';
    if (txt.includes('guissona')) return 'lle-guissona';
    if (txt.includes('la caixa')) return 'lle-lacaixa';
  } else if (seu === 'GI') {
    if (txt.includes('caixeta') || txt.includes('caixa petita')) return 'gi-caixa-petita';
    if (txt.includes('la caixa')) return 'gi-lacaixa';
  }

  for (const acc of branchAccounts) {
    if (acc.aliases.some((alias) => txt.includes(alias))) return acc.id;
  }
  return null;
}

function normHeaderKey(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function findColumnIndexes(headerRow: unknown[]): Record<string, number> {
  const map: Record<string, number> = {};
  headerRow.forEach((cell, idx) => {
    const k = normHeaderKey(cell);
    if (k === 'sourcename') map.sourceName = idx;
    else if (k === 'banc' || k === 'banco') map.banc = idx;
    else if (k === 'conte' || k === 'compte' || k === 'cuenta') map.conte = idx;
    else if (k === 'mes') map.mes = idx;
    else if (k === 'data' || k === 'fecha') map.data = idx;
    else if (k === 'nodoc' || k === 'doc' || k === 'ndoc') map.noDoc = idx;
    else if (k === 'descripcio' || k === 'descripcion' || k === 'descripcio') map.descripcio = idx;
    else if (k === 'codi' || k === 'codigo') map.codi = idx;
    else if (k === 'concepte' || k === 'concepto') map.concepte = idx;
    else if (k === 'entrada' || k === 'entrades' || k === 'entradas') map.entrada = idx;
    else if (k === 'sortida' || k === 'sortides' || k === 'salida' || k === 'salidas') map.sortida = idx;
    else if (k === 'totales' || k === 'saldo' || k === 'total') map.totales = idx;
    else if (k === 'seu' || k === 'sede' || k === 'column12') map.seu = idx;
  });
  return map;
}

export async function parseAccountingFile(
  file: File,
  targetYear = 2026,
  autoNormalize = true
): Promise<ParsedFilePreview> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });

  // Determinar si es un libro completo con hoja "Consolidados" o un fichero mensual individual
  const consolidatedSheetName = wb.SheetNames.find((s) =>
    s.toLowerCase().includes('consolidado')
  );

  if (consolidatedSheetName) {
    return parseConsolidatedSheet(wb.Sheets[consolidatedSheetName], file.name, targetYear, autoNormalize);
  }

  // En ficheros mensuales (ej. La Caixa Lleida), puede haber hojas previas como "Gráfico1" antes de "MOVIMENTS"
  const movementsSheetName =
    wb.SheetNames.find((s) => s.toLowerCase().includes('moviment')) ?? wb.SheetNames[0];
  return parseSingleMonthlyFile(wb.Sheets[movementsSheetName], file.name, targetYear, autoNormalize);
}

function parseSingleMonthlyFile(
  ws: XLSX.WorkSheet,
  fileName: string,
  targetYear: number,
  autoNormalize: boolean
): ParsedFilePreview {
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  if (rows.length === 0) {
    return {
      fileName,
      isConsolidatedSheet: false,
      movements: [],
      summaries: [],
      anomaliesCount: 0,
    };
  }

  // Buscar fila de cabecera en las primeras 5 filas
  let headerIdx = 0;
  let colMap: Record<string, number> = {};
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    const candidate = findColumnIndexes(rows[i]);
    if (
      candidate.banc !== undefined ||
      candidate.concepte !== undefined ||
      candidate.entrada !== undefined
    ) {
      headerIdx = i;
      colMap = candidate;
      break;
    }
  }

  const offset = colMap.sourceName !== undefined ? 1 : 0;
  const idxBanc = colMap.banc ?? 0 + offset;
  const idxConte = colMap.conte ?? 1 + offset;
  const idxMes = colMap.mes ?? 2 + offset;
  const idxData = colMap.data ?? 3 + offset;
  const idxNoDoc = colMap.noDoc ?? 4 + offset;
  const idxDesc = colMap.descripcio ?? 5 + offset;
  const idxCodi = colMap.codi ?? 6 + offset;
  const idxConcepte = colMap.concepte ?? 7 + offset;
  const idxEntrada = colMap.entrada ?? 8 + offset;
  const idxSortida = colMap.sortida ?? 9 + offset;
  const idxTotales = colMap.totales ?? 10 + offset;
  const idxSeu = colMap.seu ?? 11 + offset;

  // Regla AFANOC: en la primera línea (cabecera) columna TOTALES está el saldo inicial
  const headerRow = rows[headerIdx] || [];
  let saldoInicial = parseLocalizedNumber(headerRow[idxTotales]);
  let saldoFinal: number | null = null;
  let runningSaldo: number | null = saldoInicial;

  const fileMonth = detectMonthFromFilename(fileName);
  let detectedSeu: BranchId | null = null;
  let detectedMes: MonthKey | null = fileMonth;
  let detectedBanc = '';
  let detectedConte = '';

  const fileAnomalies = new Set<string>();
  const movements: Movement[] = [];
  const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.every((c) => String(c ?? '').trim() === '')) continue;

    const banc = String(row[idxBanc] ?? '').trim();
    const conte = String(row[idxConte] ?? '').trim();
    const mesRaw = String(row[idxMes] ?? '').trim();
    const dataRaw = row[idxData];
    const noDoc = String(row[idxNoDoc] ?? '').trim();
    const descripcio = String(row[idxDesc] ?? '').trim();
    const codi = String(row[idxCodi] ?? '').trim();
    const concepte = String(row[idxConcepte] ?? '').trim();
    const entrada = parseLocalizedNumber(row[idxEntrada]) ?? 0;
    const sortida = parseLocalizedNumber(row[idxSortida]) ?? 0;
    const totales = parseLocalizedNumber(row[idxTotales]);
    const seuRaw = String(row[idxSeu] ?? '').trim();

    // Saltar posible fila de totales agregados al final del extracto si no tiene concepto/fecha ni es movimiento
    if (
      !banc &&
      !descripcio &&
      !concepte &&
      (entrada === 0 && sortida === 0) &&
      totales !== null
    ) {
      saldoFinal = totales;
      continue;
    }

    if (totales !== null) {
      saldoFinal = totales;
      runningSaldo = totales;
    } else if (runningSaldo !== null && (entrada !== 0 || sortida !== 0)) {
      // Si la columna K tiene fórmula no evaluada o #VALUE!, recalculamos el saldo acumulado K(n-1) + ENTRADA - SORTIDA
      runningSaldo = Math.round((runningSaldo + entrada - sortida) * 100) / 100;
    }

    if (descripcio.toUpperCase().includes('SENSE MOVIMENTS') && entrada === 0 && sortida === 0) {
      if (saldoInicial === null && totales !== null) {
        saldoInicial = totales;
        runningSaldo = totales;
      }
      continue;
    }

    if (!detectedBanc && banc && banc.toLowerCase() !== 'banc') detectedBanc = banc;
    if (!detectedConte && conte && conte.toLowerCase() !== 'conte') detectedConte = conte;
    if (!detectedSeu && seuRaw && seuRaw.toLowerCase() !== 'seu') {
      detectedSeu = normalizeBranch(seuRaw, fileName);
    }

    const rowAnoms: string[] = [];
    const parsedDate = formatExcelDate(dataRaw);
    let isoDate = parsedDate.iso;
    if (parsedDate.year && parsedDate.year !== targetYear) {
      rowAnoms.push(`Año ${parsedDate.year} detectado en lugar de ${targetYear}`);
      fileAnomalies.add(`Fecha con año ${parsedDate.year} (corregible a ${targetYear})`);
      if (autoNormalize && isoDate.startsWith(`${parsedDate.year}-`)) {
        isoDate = `${targetYear}${isoDate.slice(4)}`;
      }
    }

    if (mesRaw && mesRaw !== mesRaw.toLowerCase()) {
      rowAnoms.push(`Mes en mayúsculas/mixto: "${mesRaw}"`);
      fileAnomalies.add(`Formato de mes irregular ("${mesRaw}")`);
    }

    const normMesRow = normalizeMonth(mesRaw, fileMonth ?? 'enero');
    if (fileMonth && mesRaw && normMesRow !== fileMonth) {
      rowAnoms.push(`Mes en fila "${mesRaw}" no coincide con fichero (${fileMonth})`);
      fileAnomalies.add(`Mes en fila ("${mesRaw}") distinto del fichero (${fileMonth})`);
    }
    const finalRowMes = autoNormalize && fileMonth ? fileMonth : normMesRow;
    if (!detectedMes) detectedMes = finalRowMes;

    if (!concepte && (entrada > 0 || sortida > 0)) {
      rowAnoms.push('Movimiento sin CONCEPTE asignado');
      fileAnomalies.add('Movimientos sin CONCEPTE');
    }

    const finalSeu = normalizeBranch(seuRaw, fileName);

    movements.push({
      id: `imp_${uid}_${r}`,
      sourceName: fileName,
      banc: banc || detectedBanc,
      conte: conte || detectedConte,
      mesRaw: autoNormalize ? finalRowMes : mesRaw || finalRowMes,
      mes: finalRowMes,
      data: isoDate,
      noDoc,
      descripcio,
      codi,
      concepte: concepte || (entrada > 0 ? 'INGRESOS' : '(sin concepto)'),
      entrada: Math.round(entrada * 100) / 100,
      sortida: Math.round(sortida * 100) / 100,
      totales: totales ?? runningSaldo,
      seuRaw: seuRaw || BRANCHES.find((b) => b.id === finalSeu)?.fullName || finalSeu,
      seu: finalSeu,
      isInternalTransfer: isInternalTransferCategory(codi, concepte),
      anomalies: autoNormalize ? rowAnoms.filter((a) => !a.includes('mayúsculas') && !a.includes('Año')) : rowAnoms,
    });
  }

  // Si no había saldo en cabecera pero hay movimientos con saldo acumulado, inferir saldo inicial del primer movimiento
  if (saldoInicial === null && movements.length > 0 && movements[0].totales !== null) {
    saldoInicial =
      Math.round((movements[0].totales - movements[0].entrada + movements[0].sortida) * 100) / 100;
  }

  const computedFinal = saldoFinal ?? runningSaldo ?? saldoInicial;

  const branch = detectedSeu ?? normalizeBranch('', fileName);
  const month = detectedMes ?? fileMonth ?? 'enero';
  const accountId = matchAccountId(branch, detectedBanc, detectedConte, fileName);
  const accountLabel =
    ACCOUNTS.find((a) => a.id === accountId)?.label || detectedBanc || fileName;

  const summary: ImportedFileSummary = {
    id: `file_${uid}`,
    fileName,
    seu: branch,
    mes: month,
    accountId,
    accountLabel,
    saldoInicial,
    saldoFinal: computedFinal,
    movementsCount: movements.length,
    anomalies: [...fileAnomalies],
    importedAt: new Date().toISOString(),
  };

  return {
    fileName,
    isConsolidatedSheet: false,
    movements,
    summaries: [summary],
    anomaliesCount: fileAnomalies.size,
  };
}

function parseConsolidatedSheet(
  ws: XLSX.WorkSheet,
  fileName: string,
  targetYear: number,
  autoNormalize: boolean
): ParsedFilePreview {
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  const bySource = new Map<string, unknown[][]>();

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const src = String(row?.[0] ?? '').trim();
    if (!src) continue;
    if (!bySource.has(src)) bySource.set(src, []);
    bySource.get(src)!.push(row);
  }

  const allMovements: Movement[] = [];
  const allSummaries: ImportedFileSummary[] = [];
  let totalAnomalies = 0;

  for (const [srcName, blockRows] of bySource.entries()) {
    const virtualSheet = XLSX.utils.aoa_to_sheet(blockRows.map((r) => r.slice(1)));
    const parsed = parseSingleMonthlyFile(virtualSheet, srcName, targetYear, autoNormalize);
    allMovements.push(...parsed.movements);
    allSummaries.push(...parsed.summaries);
    totalAnomalies += parsed.anomaliesCount;
  }

  return {
    fileName,
    isConsolidatedSheet: true,
    movements: allMovements,
    summaries: allSummaries,
    anomaliesCount: totalAnomalies,
  };
}

export function exportConsolidatedWorkbook(state: AccountingState): void {
  const wb = XLSX.utils.book_new();

  // 1. Hoja 8 Consolidados normalizada
  const consHeader = [
    'Source.Name',
    'BANC',
    'CONTE',
    'MES',
    'DATA',
    'No. DOC',
    'DESCRIPCIÓ',
    'CODI',
    'CONCEPTE',
    'ENTRADA',
    'SORTIDA',
    'TOTALES',
    'SEU',
  ];
  const consRows = [
    consHeader,
    ...state.movements.map((m) => [
      m.sourceName,
      m.banc,
      m.conte,
      m.mes,
      m.data,
      m.noDoc,
      m.descripcio,
      m.codi,
      m.concepte,
      m.entrada || '',
      m.sortida || '',
      m.totales ?? '',
      m.seuRaw,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(consRows), '8 Consolidados');

  // 2. Hojas TABLA BCN, TGN, LLE, GI y TOTAL
  const scopes: (BranchId | 'TOTAL')[] = ['BCN', 'TGN', 'LLE', 'GI', 'TOTAL'];
  for (const sc of scopes) {
    const blocks = buildPivotBlocks(state.movements, sc);
    const recon = computeReconciliation(state, sc);
    const aoa: (string | number)[][] = [];
    const monthHeaders = MONTHS.map((m) => m.label);

    aoa.push(['SEDE', sc === 'TOTAL' ? 'GLOBAL AFANOC' : BRANCHES.find((b) => b.id === sc)!.fullName]);
    aoa.push([]);

    for (const blk of blocks) {
      aoa.push([blk.title, ...monthHeaders, 'Total general']);
      for (const row of blk.rows) {
        aoa.push([row.concepte, ...MONTHS.map((m) => row.byMonth[m.key]), row.total]);
      }
      aoa.push(['Total general', ...MONTHS.map((m) => blk.monthlyTotals[m.key]), blk.grandTotal]);
      aoa.push([]);
    }

    aoa.push(['CUADRE DE SALDOS Y DEPÓSITOS', ...monthHeaders]);
    for (const acc of recon.accounts) {
      aoa.push([
        acc.account.seuPrefixLabel,
        ...MONTHS.map((m) => acc.monthly[m.key] ?? 0),
      ]);
    }
    aoa.push(['Total saldo caixes', ...MONTHS.map((m) => recon.months[m.key].totalSaldoCaixes)]);
    aoa.push(['SALDO INICIAL', ...MONTHS.map((m) => recon.months[m.key].saldoInicial)]);
    aoa.push(['SALDO TOTAL', ...MONTHS.map((m) => recon.months[m.key].saldoTotalCalculado)]);
    aoa.push(['QUADRE', ...MONTHS.map((m) => recon.months[m.key].quadre)]);

    const sheetTitle = sc === 'TOTAL' ? 'TABLA TOTAL' : `TABLA ${sc}`;
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheetTitle);
  }

  // 3. Hoja Control de Depósitos
  const depRows: (string | number)[][] = [
    ['Sede', 'Depósito', 'Entidad', 'Estado', 'Vencimiento', ...MONTHS.map((m) => m.label), 'Notas'],
    ...state.deposits.map((d) => [
      d.seu,
      d.nombre,
      d.entidad,
      d.estado,
      d.vencimiento,
      ...MONTHS.map((m) => state.accountBalances[d.accountId]?.[m.key] ?? 0),
      d.notas,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(depRows), 'Control Depósitos');

  XLSX.writeFile(wb, `AFANOC_Contabilidad_${state.year}_Conciliado.xlsx`);
}
