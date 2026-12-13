import ExcelJS from 'exceljs';
import { Reporte } from './tipos';

const FORMATOS: Record<string, string> = {
  numero: '#,##0.###',
  dinero: '"$" #,##0',
  fecha: 'dd/mm/yyyy',
  fechaHora: 'dd/mm/yyyy hh:mm',
};

export async function generarExcel(r: Reporte): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'MIZU';
  libro.created = new Date();
  const hoja = libro.addWorksheet(r.titulo.slice(0, 31), { views: [{ state: 'frozen', ySplit: 4 }] });

  const ultimaCol = r.columnas.length;
  hoja.mergeCells(1, 1, 1, ultimaCol);
  hoja.getCell(1, 1).value = `${r.empresa ?? 'MIZU'} - ${r.titulo}`;
  hoja.getCell(1, 1).font = { bold: true, size: 14, color: { argb: 'FF0B5394' } };
  hoja.mergeCells(2, 1, 2, ultimaCol);
  hoja.getCell(2, 1).value = r.subtitulo ?? '';
  hoja.getCell(2, 1).font = { italic: true, color: { argb: 'FF555555' } };

  const encabezado = hoja.getRow(4);
  r.columnas.forEach((c, i) => {
    const celda = encabezado.getCell(i + 1);
    celda.value = c.titulo;
    celda.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B5394' } };
    celda.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    hoja.getColumn(i + 1).width = c.ancho ?? Math.max(12, c.titulo.length + 4);
    if (c.formato && FORMATOS[c.formato]) hoja.getColumn(i + 1).numFmt = FORMATOS[c.formato];
  });
  encabezado.height = 22;

  for (const fila of r.filas) {
    hoja.addRow(r.columnas.map((c) => valorCelda(fila[c.clave], c.formato)));
  }
  if (r.totales) {
    const fila = hoja.addRow(r.columnas.map((c) => valorCelda(r.totales![c.clave], c.formato)));
    fila.font = { bold: true };
    fila.eachCell((c) => (c.border = { top: { style: 'thin' } }));
  }
  hoja.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + r.filas.length, column: ultimaCol } };

  return Buffer.from(await libro.xlsx.writeBuffer());
}

function valorCelda(v: unknown, formato?: string) {
  if (v === null || v === undefined) return null;
  if ((formato === 'fecha' || formato === 'fechaHora') && (typeof v === 'string' || v instanceof Date)) {
    const d = new Date(v);
    // Las fechas puras (@db.Date) vienen a medianoche UTC; se muestran tal cual
    return formato === 'fecha' ? new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())) : new Date(d.getTime() - 5 * 3600000);
  }
  if (typeof v === 'object' && v !== null && 'toNumber' in v) return (v as { toNumber: () => number }).toNumber();
  return v as ExcelJS.CellValue;
}
