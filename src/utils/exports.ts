import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { BusinessSettings } from '../domain/types';

export function exportToCsv(filename: string, rows: Record<string, unknown>[]): void {
  if (rows.length === 0) return;
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(worksheet);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportToExcel(filename: string, sheetName: string, rows: Record<string, unknown>[]): void {
  if (rows.length === 0) return;
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportToJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  downloadBlob(blob, filename.endsWith('.json') ? filename : `${filename}.json`);
}

export function exportTableToPdf(options: {
  title: string;
  subtitle?: string;
  filename: string;
  columns: string[];
  rows: Array<Array<string | number>>;
  settings: BusinessSettings;
  metaLines?: string[];
}): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const { title, subtitle, filename, columns, rows, settings, metaLines } = options;

  // Steel-blue header bar
  doc.setFillColor(43, 91, 132);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 54, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(settings.companyName || 'LEO WarehouseX', 32, 26);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${settings.legalName} • ${settings.city}, ${settings.state} • ${settings.phone}`, 32, 42);

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 32, 78);

  let startY = 92;
  if (subtitle) {
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(subtitle, 32, startY);
    startY += 14;
  }
  if (metaLines && metaLines.length > 0) {
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    for (const line of metaLines) {
      doc.text(line, 32, startY);
      startY += 12;
    }
  }

  autoTable(doc, {
    startY: startY + 6,
    head: [columns],
    body: rows,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [43, 91, 132], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 32, right: 32, bottom: 40 },
    didDrawPage: (data) => {
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        settings.printSettings.footerNote || 'Powered by Legendary One • Demonstration document',
        32,
        pageHeight - 18
      );
      doc.text(
        `Page ${data.pageNumber} • Generated ${new Date().toLocaleString('en-IN')}`,
        doc.internal.pageSize.getWidth() - 190,
        pageHeight - 18
      );
    },
  });

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
