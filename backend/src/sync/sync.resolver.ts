import { Resolver, Mutation } from '@nestjs/graphql';
import { SyncResult } from './sync.model';
import { SyncService } from './sync.service';

@Resolver()
export class SyncResolver {
  constructor(private readonly syncService: SyncService) {}

  @Mutation(() => SyncResult, { name: 'syncSeaports' })
  async syncSeaports(): Promise<SyncResult> {
    return this.syncService.triggerSync();
  }
}
