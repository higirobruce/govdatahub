import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TableMetadata } from '../../database/entities/table-metadata.entity';
import { TableMetadataController } from './table-metadata.controller';

@Module({
  imports: [TypeOrmModule.forFeature([TableMetadata])],
  controllers: [TableMetadataController],
})
export class TableMetadataModule {}
