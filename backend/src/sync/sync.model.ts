import { ObjectType, Field, Int } from '@nestjs/graphql';

@ObjectType()
export class SyncResult {
  @Field()
  success: boolean;

  @Field(() => Int)
  processedCount: number;

  @Field(() => Int)
  insertedCount: number;

  @Field(() => Int)
  updatedCount: number;

  @Field(() => Int)
  skippedCount: number;

  @Field()
  message: string;
}
