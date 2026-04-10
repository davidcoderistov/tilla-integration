import { Injectable, Logger } from '@nestjs/common';
import * as XLSX from 'xlsx';

export interface ParsedSeaport {
  portName: string;
  locode: string;
  latitude: number;
  longitude: number;
  timezoneOlson: string | null;
  countryIso: string | null;
}

export interface ParseResult {
  records: ParsedSeaport[];
  totalRows: number;
  invalidRows: number;
}

@Injectable()
export class SpreadsheetParserService {
  private readonly logger = new Logger(SpreadsheetParserService.name);

  /** Parse an Excel buffer into seaport records. Skips rows missing mandatory fields. */
  parse(buffer: Buffer): ParseResult {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new Error('Spreadsheet contains no sheets');
    }

    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName]);
    this.logger.log(`Parsing sheet "${sheetName}" with ${rows.length} row(s)`);

    const records: ParsedSeaport[] = [];
    const skippedRowNumbers: number[] = [];

    for (let i = 0; i < rows.length; i++) {
      const raw = this.normalizeKeys(rows[i]);
      const record = this.mapRow(raw);
      if (record) {
        records.push(record);
      } else {
        skippedRowNumbers.push(i + 2); // +2 for header row + 0-index
      }
    }

    if (skippedRowNumbers.length > 0) {
      this.logger.warn(
        `Skipped ${skippedRowNumbers.length} invalid row(s): ` +
        `${skippedRowNumbers.slice(0, 10).join(', ')}${skippedRowNumbers.length > 10 ? '...' : ''}`,
      );
    }

    this.logger.log(`Parsed ${records.length} valid seaport record(s)`);
    return { records, totalRows: rows.length, invalidRows: skippedRowNumbers.length };
  }

  private normalizeKeys(row: Record<string, unknown>): Record<string, unknown> {
    const normalized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      const normKey = key.trim().toLowerCase().replace(/[\s_-]+/g, '');
      // The real spreadsheet has both "unLocCode" and "unloccode" columns that collapse
      // to the same normalized key. Keep the first non-empty value.
      const existing = normalized[normKey];
      if (existing !== undefined && existing !== '' && (value === '' || value === undefined)) {
        continue;
      }
      normalized[normKey] = value;
    }
    return normalized;
  }

  private mapRow(row: Record<string, unknown>): ParsedSeaport | null {
    const portName = this.findString(row, ['portname', 'port_name', 'name']);
    const rawLocode = this.findString(row, ['unloccode', 'locode', 'unlocode', 'portcode', 'code']);
    const latitude = this.findNumber(row, ['latitude', 'lat']);
    const longitude = this.findNumber(row, ['longitude', 'lon', 'lng', 'long']);

    if (!portName || !rawLocode || latitude === null || longitude === null) {
      return null;
    }

    // UN/LOCODEs are uppercase by convention (e.g. "USLAX", "NLRTM")
    const locode = rawLocode.toUpperCase();

    return {
      portName,
      locode,
      latitude,
      longitude,
      timezoneOlson: this.findString(row, ['timezoneolson', 'apptimezone', 'timezone', 'tz', 'olson']),
      countryIso: this.findString(row, ['countryiso', 'country', 'countrycode', 'iso']),
    };
  }

  private findString(row: Record<string, unknown>, candidates: string[]): string | null {
    for (const key of candidates) {
      const val = row[key];
      if (typeof val === 'string' && val.trim().length > 0) {
        return val.trim();
      }
    }
    return null;
  }

  private findNumber(row: Record<string, unknown>, candidates: string[]): number | null {
    for (const key of candidates) {
      const val = row[key];
      if (typeof val === 'number' && !isNaN(val)) {
        return val;
      }
      if (typeof val === 'string') {
        const parsed = parseFloat(val);
        if (!isNaN(parsed)) return parsed;
      }
    }
    return null;
  }
}
