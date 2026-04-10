import { Injectable, Logger } from '@nestjs/common';
import { AzureBlobService } from '../azure/azure-blob.service';
import { SpreadsheetParserService, type ParsedSeaport } from './spreadsheet-parser.service';
import { PrismaService } from '../prisma/prisma.service';

export interface SyncStats {
  processedCount: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  message: string;
}

@Injectable()
export class EtlService {
  private readonly logger = new Logger(EtlService.name);

  constructor(
    private readonly azureBlobService: AzureBlobService,
    private readonly spreadsheetParser: SpreadsheetParserService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Sync pipeline: list blobs > pick newest > download > parse > dedup > upsert.
   * Returns insert/update/skip counts.
   */
  async syncSeaports(): Promise<SyncStats> {
    this.logger.log('Starting seaport sync...');

    // 1. Discover and pick the latest spreadsheet
    const blobs = await this.azureBlobService.listSpreadsheets();
    if (blobs.length === 0) {
      return {
        processedCount: 0,
        insertedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        message: 'No spreadsheet files found in blob container',
      };
    }

    const latest = blobs[0]; // already sorted newest-first
    this.logger.log(
      `Selected "${latest.name}" (modified ${latest.lastModified.toISOString()}, ${latest.size} bytes)`,
    );

    // 2. Download
    const buffer = await this.azureBlobService.downloadBlob(latest.name);

    // 3. Parse (skips rows missing mandatory fields)
    const { records, invalidRows } = this.spreadsheetParser.parse(buffer);

    // 4. Deduplicate by locode (last row wins if duplicates exist)
    const byLocode = new Map<string, ParsedSeaport>();
    for (const record of records) {
      byLocode.set(record.locode, record);
    }
    const duplicateCount = records.length - byLocode.size;
    const skippedCount = invalidRows + duplicateCount;
    const uniqueRecords = Array.from(byLocode.values());

    // Look up existing locodes so we can distinguish inserts from updates
    const existingLocodes = new Set(
      (await this.prisma.seaport.findMany({ select: { locode: true } })).map((r) => r.locode),
    );

    let insertedCount = 0;
    let updatedCount = 0;

    for (const record of uniqueRecords) {
      const isUpdate = existingLocodes.has(record.locode);

      await this.prisma.seaport.upsert({
        where: { locode: record.locode },
        update: {
          portName: record.portName,
          latitude: record.latitude,
          longitude: record.longitude,
          timezoneOlson: record.timezoneOlson,
          countryIso: record.countryIso,
        },
        create: {
          portName: record.portName,
          locode: record.locode,
          latitude: record.latitude,
          longitude: record.longitude,
          timezoneOlson: record.timezoneOlson,
          countryIso: record.countryIso,
        },
      });

      if (isUpdate) {
        updatedCount++;
      } else {
        insertedCount++;
      }
    }

    const message =
      `Synced from "${latest.name}": ` +
      `${insertedCount} inserted, ${updatedCount} updated, ${skippedCount} skipped`;

    this.logger.log(message);
    return {
      processedCount: uniqueRecords.length,
      insertedCount,
      updatedCount,
      skippedCount,
      message,
    };
  }
}
