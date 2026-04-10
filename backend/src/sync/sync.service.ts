import { Injectable, Logger } from '@nestjs/common';
import { EtlService, SyncStats } from '../etl/etl.service';

export interface SyncResultData {
  success: boolean;
  processedCount: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  message: string;
}

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);

  constructor(private readonly etlService: EtlService) {}

  async triggerSync(): Promise<SyncResultData> {
    try {
      const stats: SyncStats = await this.etlService.syncSeaports();
      return { success: true, ...stats };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Sync failed: ${message}`);
      return {
        success: false,
        processedCount: 0,
        insertedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        message: `Sync failed: ${message}`,
      };
    }
  }
}
