import { Module } from '@nestjs/common';
import { SeaportService } from './seaport.service';
import { SeaportResolver } from './seaport.resolver';

@Module({
  providers: [SeaportService, SeaportResolver],
  exports: [SeaportService],
})
export class SeaportModule {}
