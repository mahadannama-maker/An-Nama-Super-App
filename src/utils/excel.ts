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

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

export async function parseExcelFile(file: File): Promise<Record<string, unknown>[]> {
  if (file.name.toLowerCase().endsWith('.csv')) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];
    const headers = parseCsvLine(lines[0]);
    return lines.slice(1).map((line) => {
      const cells = parseCsvLine(line);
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
