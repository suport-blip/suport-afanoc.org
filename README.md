# AFANOC · Contabilidad, Cuadre y Control de Depósitos

Aplicación web local en castellano diseñada a partir del libro `Fitxer_base_contabilitat_2026.xlsx`, preparada para migrar posteriormente a **Firebase (Hosting + Firestore + Authentication)**.

## Funcionalidades principales

- **Importación Mensual (~14 ficheros por mes):** carga múltiple `.xls` / `.xlsx` (individuales o libro consolidado). Extrae el **saldo inicial de la 1.ª línea** y el **saldo final de la última línea hábil**, normaliza meses/años y comprueba la cobertura mensual de las 14 cuentas y cajas de Barcelona, Tarragona, Lleida y Girona.
- **Tablas Dinámicas y Cuadre Final:** réplica de las pestañas `TABLA TOTAL`, `TABLA BCN`, `TABLA TGN`, `TABLA LLE` y `TABLA GI` con bloques `ENTRADES`, `ENTRADA BANCS`, `SORTIDA BANCS`, `SORTIDES` y bloque inferior de saldos y `QUADRE` (`Total saldo caixes - SALDO TOTAL`), excluyendo automáticamente los movimientos `ENTRE BANCS` y `ENTRE BANCS SEUS`.
- **Control Mensual de Depósitos:** seguimiento por sede de los 5 depósitos activos (y alta de nuevos depósitos) conectado directamente al `Total saldo caixes` de cada tabla.
- **Libro Consolidado y Exportación:** búsqueda, filtros, edición inline de conceptos y exportación limpia a `.xlsx`.

## Ejecución en local

```powershell
npm install
npm run dev
```
