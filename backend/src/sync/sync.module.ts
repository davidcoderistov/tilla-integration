import { Module } from '@nestjs/common';
import { EtlModule } from '../etl/etl.module';
import { SyncService } from './sync.service';
import { SyncResolver } from './sync.resolver';

@Module({
  imports: [EtlModule],
  providers: [SyncService, SyncResolver],
})
export class SyncModule {}
