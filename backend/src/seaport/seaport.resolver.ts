import { Resolver, Query, Int } from '@nestjs/graphql';
import { Seaport } from './seaport.model';
import { SeaportService } from './seaport.service';

@Resolver(() => Seaport)
export class SeaportResolver {
  constructor(private readonly seaportService: SeaportService) {}

  @Query(() => [Seaport], { name: 'seaports' })
  async getSeaports(): Promise<Seaport[]> {
    return this.seaportService.findAll();
  }

  @Query(() => Int, { name: 'seaportCount' })
  async getSeaportCount(): Promise<number> {
    return this.seaportService.count();
  }
}
