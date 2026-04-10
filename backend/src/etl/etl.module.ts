import { Module } from '@nestjs/common';
import { AzureBlobModule } from '../azure/azure-blob.module';
import { EtlService } from './etl.service';
import { SpreadsheetParserService } from './spreadsheet-parser.service';

@Module({
  imports: [AzureBlobModule],
  providers: [EtlService, SpreadsheetParserService],
  exports: [EtlService],
})
export class EtlModule {}
