import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ColumnMetadata } from '../../database/entities/column-metadata.entity';
import { ColumnMetadataController } from './column-metadata.controller';

@Module({
  imports: [TypeOrmModule.forFeature([ColumnMetadata])],
  controllers: [ColumnMetadataController],
})
export class ColumnMetadataModule {}
