import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GlossaryTerm } from '../../database/entities/glossary-term.entity';
import { GlossaryController } from './glossary.controller';

@Module({
  imports: [TypeOrmModule.forFeature([GlossaryTerm])],
  controllers: [GlossaryController],
})
export class GlossaryModule {}
