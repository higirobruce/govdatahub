import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Connection,
  ImportJob,
  StagedData,
  Transformation,
  TransformationRun,
  SavedCrossQuery,
  DatasetShare,
  Dashboard,
  Pipeline,
  Notebook,
} from '../../database/entities';
// Transformation is already in the list; it's re-used by LineageController for column-lineage
import { LineageController } from './lineage.controller';
import { LineageBuilderService } from './lineage-builder.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Connection,
      ImportJob,
      StagedData,
      Transformation,
      TransformationRun,
      SavedCrossQuery,
      DatasetShare,
      Dashboard,
      Pipeline,
      Notebook,
    ]),
  ],
  controllers: [LineageController],
  providers: [LineageBuilderService],
  exports: [LineageBuilderService],
})
export class LineageModule {}
