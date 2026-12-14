import { readSheet } from 'read-excel-file/browser';
import writeXlsxFile, { type Row, type Value } from 'write-excel-file/browser';

function toCellValue(val: unknown): Value {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean' || val instanceof Date) return val;
  return String(val);
}

export async function exportToExcel(rows: Record<string, unknown>[], filename: string, sheetName = 'Data') {
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  if (!rows.length) {
    await writeXlsxFile([[{ value: 'Tidak ada data', type: String }]], {
      sheet: sheetName,
    }).toFile(safeName);
    return;
  }

  const keys = Object.keys(rows[0]);
  const headerRow: Row = keys.map((k) => ({
    value: k,
    fontWeight: 'bold' as const,
  }));

  const dataRows: Row[] = rows.map((row) =>
    keys.map((k) => ({
      value: toCellValue(row[k]),
    }))
  );

  await writeXlsxFile([headerRow, ...dataRows], {
    sheet: sheetName,
  }).toFile(safeName);
}

function parseCsvRecords(text: string): string[][] {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cur.trim());
      cur = '';
    } else if (ch === '\r' && clean[i + 1] === '\n') {
      row.push(cur.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      cur = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cur.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
  }

  if (cur.length > 0 || row.length > 0) {
    row.push(cur.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  return rows;
}

export async function parseExcelFile(file: File): Promise<Record<string, unknown>[]> {
  if (file.name.toLowerCase().endsWith('.csv')) {
    const text = await file.text();
    const parsedRows = parseCsvRecords(text);
    if (parsedRows.length < 2) return [];
    const headers = parsedRows[0];
    return parsedRows.slice(1).map((cells) => {
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = cells[idx] ?? '';
      });
      return obj;
    });
  }

  const sheetRows = await readSheet(file);
  if (!sheetRows || sheetRows.length < 2) return [];

  const headers = sheetRows[0].map((cell) => String(cell ?? '').trim());
  return sheetRows.slice(1).map((row) => {
    const obj: Record<string, unknown> = {};
    headers.forEach((header, idx) => {
      if (header) {
        obj[header] = row[idx] ?? '';
      }
    });
    return obj;
  });
}
