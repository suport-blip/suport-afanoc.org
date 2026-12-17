import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FolderCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { getMonthlyImportCoverage } from '../engine/accountingEngine';
import { type ParsedFilePreview, parseAccountingFile } from '../services/excelImporter';
import type { AccountingState, MonthKey } from '../types/accounting';
import { BRANCHES, MONTHS, formatEuro } from '../utils/formatters';

interface Props {
  state: AccountingState;
  selectedMonth: MonthKey;
  onSelectMonth: (m: MonthKey) => void;
  onCommitImport: (
    previews: ParsedFilePreview[],
    options: { replaceExistingSource: boolean; updateClosingBalances: boolean }
  ) => void;
}

export const ImportadorMensual: React.FC<Props> = ({
  state,
  selectedMonth,
  onSelectMonth,
  onCommitImport,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [autoNormalize, setAutoNormalize] = useState(true);
  const [replaceExistingSource, setReplaceExistingSource] = useState(true);
  const [updateClosingBalances, setUpdateClosingBalances] = useState(true);
  const [previews, setPreviews] = useState<ParsedFilePreview[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const coverage = getMonthlyImportCoverage(state, selectedMonth);
  const monthLabel = MONTHS.find((m) => m.key === selectedMonth)?.label ?? selectedMonth;

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const files = Array.from(fileList).filter((f) => /\.(xlsx?|csv)$/i.test(f.name));
      if (files.length === 0) {
        setErrorMsg('Solo se admiten ficheros Excel (.xls o .xlsx).');
        setLoading(false);
        return;
      }
      const parsed: ParsedFilePreview[] = [];
      for (const f of files) {
        const res = await parseAccountingFile(f, state.year, autoNormalize);
        parsed.push(res);
      }
      setPreviews((prev) => [...prev, ...parsed]);
    } catch (err) {
      setErrorMsg(
        `No se pudieron leer algunos ficheros: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setLoading(false);
    }
  }

  function handleConfirmImport() {
    if (previews.length === 0) return;
    const totalFiles = previews.reduce((acc, p) => acc + p.summaries.length, 0);
    const totalMovs = previews.reduce((acc, p) => acc + p.movements.length, 0);
    onCommitImport(previews, { replaceExistingSource, updateClosingBalances });
    setPreviews([]);
    setSuccessMsg(
      `Importación completada: ${totalFiles} fichero(s) y ${totalMovs} movimiento(s) añadidos a Consolidados.`
    );
  }

  const allSummaries = previews.flatMap((p) => p.summaries);

  return (
    <div className="stack-lg">
      {/* Zona de carga múltiple */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <UploadCloud size={18} color="var(--primary)" /> Importación Mensual a Consolidados (hasta 14 ficheros por mes)
            </h2>
            <p className="card-subtitle">
              Sube simultáneamente los extractos de las 4 sedes (BCN, TGN, LLE, GI) o un libro completo con hoja Consolidados. Se lee automáticamente el <strong>saldo inicial de la 1.ª línea</strong> y el <strong>saldo final de la última línea hábil</strong>.
            </p>
          </div>
          <div className="row-wrap">
            <label style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <input
                type="checkbox"
                checked={autoNormalize}
                onChange={(e) => setAutoNormalize(e.target.checked)}
              />
              Normalizar mes y año al importar
            </label>
          </div>
        </div>

        <div className="card-body">
          <div
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".xls,.xlsx"
              style={{ display: 'none' }}
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <FileSpreadsheet size={34} color="var(--primary)" style={{ marginBottom: 8 }} />
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>
              {loading
                ? 'Analizando ficheros Excel...'
                : 'Arrastra aquí los ~14 ficheros Excel del mes o haz clic para seleccionarlos'}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
              Compatible con archivos individuales <code>.xls</code> / <code>.xlsx</code> de cada banco/caja o un libro consolidado completo.
            </div>
          </div>

          {errorMsg && (
            <div className="alert-box alert-warn" style={{ marginTop: 14 }}>
              <AlertTriangle size={17} />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="alert-box alert-success" style={{ marginTop: 14 }}>
              <CheckCircle2 size={17} />
              <span>{successMsg}</span>
            </div>
          )}

          {previews.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <div className="card-header" style={{ paddingLeft: 0, paddingRight: 0 }}>
                <div>
                  <h3 className="card-title">
                    Vista previa antes de consolidar ({allSummaries.length} fichero(s),{' '}
                    {previews.reduce((s, p) => s + p.movements.length, 0)} movimientos)
                  </h3>
                  <p className="card-subtitle">
                    Comprueba sede, mes, saldo inicial (1.ª fila) y saldo final (última fila útil) detectados.
                  </p>
                </div>
                <div className="row-wrap">
                  <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <input
                      type="checkbox"
                      checked={replaceExistingSource}
                      onChange={(e) => setReplaceExistingSource(e.target.checked)}
                    />
                    Reemplazar si el fichero ya existía
                  </label>
                  <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <input
                      type="checkbox"
                      checked={updateClosingBalances}
                      onChange={(e) => setUpdateClosingBalances(e.target.checked)}
                    />
                    Actualizar saldos de cierre en tablas
                  </label>
                  <button className="btn btn-sm" onClick={() => setPreviews([])}>
                    <Trash2 size={13} /> Descartar cola
                  </button>
                  <button className="btn btn-primary" onClick={handleConfirmImport}>
                    <CheckCircle2 size={15} /> Añadir a Consolidados
                  </button>
                </div>
              </div>

              <div className="table-scroll" style={{ marginTop: 10 }}>
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th>Fichero (Source.Name)</th>
                      <th style={{ textAlign: 'left' }}>Sede</th>
                      <th style={{ textAlign: 'left' }}>Mes</th>
                      <th style={{ textAlign: 'left' }}>Cuenta vinculada</th>
                      <th>Movs.</th>
                      <th>Saldo Inicial (1.ª)</th>
                      <th>Saldo Final (Última)</th>
                      <th style={{ textAlign: 'left' }}>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allSummaries.map((s) => (
                      <tr key={s.id}>
                        <td>{s.fileName}</td>
                        <td style={{ textAlign: 'left' }}>{s.seu}</td>
                        <td style={{ textAlign: 'left', textTransform: 'capitalize' }}>{s.mes}</td>
                        <td style={{ textAlign: 'left' }}>{s.accountLabel}</td>
                        <td>{s.movementsCount}</td>
                        <td>{formatEuro(s.saldoInicial)}</td>
                        <td>
                          <strong>{formatEuro(s.saldoFinal)}</strong>
                        </td>
                        <td style={{ textAlign: 'left' }}>
                          {s.anomalies.length === 0 ? (
                            <span className="badge badge-success">Listo</span>
                          ) : (
                            <span className="badge badge-warn" title={s.anomalies.join(' · ')}>
                              {s.anomalies[0]}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Checklist de los 14 ficheros del mes */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">
              <FolderCheck size={17} /> Checklist de los 14 Ficheros Mensuales — {monthLabel} {state.year}
            </h3>
            <p className="card-subtitle">
              Control por sede de las cuentas bancarias y cajas pequeñas esperadas cada mes ({coverage.uploadedCount} de {coverage.expectedCount} cargados).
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
          </div>
        </div>

        <div className="table-scroll">
          <table className="fin-table">
            <thead>
              <tr>
                <th>Cuenta / Caja esperada</th>
                <th style={{ textAlign: 'left' }}>Sede</th>
                <th style={{ textAlign: 'left' }}>Fichero importado en Consolidados</th>
                <th>Movs.</th>
                <th>Saldo Inicial</th>
                <th>Saldo Final (Última línea)</th>
                <th style={{ textAlign: 'left' }}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {coverage.items.map(({ account, file }) => {
                const branchName = BRANCHES.find((b) => b.id === account.seu)?.fullName ?? account.seu;
                return (
                  <tr key={account.id}>
                    <td>
                      <strong>{account.label}</strong>
                    </td>
                    <td style={{ textAlign: 'left' }}>{branchName}</td>
                    <td style={{ textAlign: 'left', color: file ? 'var(--ink)' : 'var(--muted)' }}>
                      {file ? file.fileName : 'Pendiente de subir'}
                    </td>
                    <td>{file ? file.movementsCount : '—'}</td>
                    <td>{file ? formatEuro(file.saldoInicial) : '—'}</td>
                    <td>{file ? <strong>{formatEuro(file.saldoFinal)}</strong> : '—'}</td>
                    <td style={{ textAlign: 'left' }}>
                      {file ? (
                        file.anomalies.length > 0 ? (
                          <span className="badge badge-warn" title={file.anomalies.join(' · ')}>
                            Cargado con avisos
                          </span>
                        ) : (
                          <span className="badge badge-success">Importado</span>
                        )
                      ) : (
                        <span className="badge badge-neutral">Pendiente</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
