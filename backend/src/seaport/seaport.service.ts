import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SeaportService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.seaport.findMany({ orderBy: { portName: 'asc' } });
  }

  async count() {
    return this.prisma.seaport.count();
  }
}
