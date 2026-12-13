import PdfPrinter from 'pdfmake';
import type { TDocumentDefinitions, TableCell } from 'pdfmake/interfaces';
import { Reporte } from './tipos';

// Fuentes estándar PDF (no requieren archivos .ttf)
const impresora = new PdfPrinter({
  Helvetica: {
    normal: 'Helvetica',
    bold: 'Helvetica-Bold',
    italics: 'Helvetica-Oblique',
    bolditalics: 'Helvetica-BoldOblique',
  },
});

const moneda = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const numero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 3 });

export function formatear(v: unknown, formato?: string): string {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'object' && 'toNumber' in (v as object)) v = (v as { toNumber: () => number }).toNumber();
  switch (formato) {
    case 'dinero':
      return moneda.format(Number(v));
    case 'numero':
      return numero.format(Number(v));
    case 'fecha':
      return new Date(v as string).toISOString().slice(0, 10).split('-').reverse().join('/');
    case 'fechaHora':
      return new Date(v as string).toLocaleString('es-CO', { timeZone: 'America/Bogota' });
    default:
      return String(v);
  }
}

export function generarPdf(r: Reporte): Promise<Buffer> {
  const numericas = new Set(['numero', 'dinero']);
  const cuerpo: TableCell[][] = [
    r.columnas.map((c) => ({ text: c.titulo, style: 'encabezado', alignment: numericas.has(c.formato ?? '') ? 'right' : 'left' })),
    ...r.filas.map((f) =>
      r.columnas.map((c) => ({ text: formatear(f[c.clave], c.formato), alignment: numericas.has(c.formato ?? '') ? 'right' : 'left' }) as TableCell),
    ),
  ];
  if (r.totales) {
    cuerpo.push(
      r.columnas.map((c) => ({
        text: formatear(r.totales![c.clave], c.formato),
        bold: true,
        alignment: numericas.has(c.formato ?? '') ? 'right' : 'left',
      })),
    );
  }

  const definicion: TDocumentDefinitions = {
    pageSize: 'LETTER',
    pageOrientation: r.columnas.length > 6 ? 'landscape' : 'portrait',
    pageMargins: [28, 60, 28, 40],
    defaultStyle: { font: 'Helvetica', fontSize: 8 },
    header: {
      margin: [28, 18, 28, 0],
      columns: [
        { text: [{ text: `${r.empresa ?? 'MIZU'}\n`, bold: true, fontSize: 11, color: '#0b5394' }, { text: r.titulo, fontSize: 10 }] },
        { text: r.subtitulo ?? '', alignment: 'right', fontSize: 8, color: '#555555' },
      ],
    },
    footer: (pagina, total) => ({
      margin: [28, 10, 28, 0],
      columns: [
        { text: `Generado: ${new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })}`, fontSize: 7, color: '#777777' },
        { text: `Página ${pagina} de ${total}`, alignment: 'right', fontSize: 7, color: '#777777' },
      ],
    }),
    content: [
      r.filas.length
        ? {
            table: { headerRows: 1, widths: r.columnas.map(() => 'auto'), body: cuerpo },
            layout: {
              fillColor: (i: number) => (i === 0 ? '#0b5394' : i % 2 === 0 ? '#f2f6fb' : null),
              hLineColor: () => '#d0d7e2',
              vLineColor: () => '#d0d7e2',
            },
          }
        : { text: 'No hay datos para los filtros seleccionados.', italics: true },
    ],
    styles: { encabezado: { bold: true, color: '#ffffff' } },
  };

  return new Promise((resolve, reject) => {
    const doc = impresora.createPdfKitDocument(definicion);
    const partes: Buffer[] = [];
    doc.on('data', (c: Buffer) => partes.push(c));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);
    doc.end();
  });
}
