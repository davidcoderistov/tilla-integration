import { ObjectType, Field, Int, Float } from '@nestjs/graphql';

@ObjectType()
export class Seaport {
  @Field(() => Int)
  id: number;

  @Field()
  portName: string;

  @Field()
  locode: string;

  @Field(() => Float)
  latitude: number;

  @Field(() => Float)
  longitude: number;

  @Field(() => String, { nullable: true })
  timezoneOlson?: string | null;

  @Field(() => String, { nullable: true })
  countryIso?: string | null;

  @Field()
  createdAt: Date;

  @Field()
  updatedAt: Date;
}
