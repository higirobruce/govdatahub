import {
  Controller,
  Get,
  Put,
  Body,
  Param,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TableMetadata } from '../../database/entities/table-metadata.entity';

@UseGuards(JwtAuthGuard)
@Controller('table-metadata')
export class TableMetadataController {
  constructor(
    @InjectRepository(TableMetadata)
    private readonly repo: Repository<TableMetadata>,
  ) {}

  @Get(':connectionId/:schemaName/:tableName')
  async getOne(
    @Req() req,
    @Param('connectionId') connectionId: string,
    @Param('schemaName') schemaName: string,
    @Param('tableName') tableName: string,
  ) {
    return (
      (await this.repo.findOne({
        where: {
          organizationId: req.user.organizationId,
          connectionId,
          schemaName,
          tableName,
        },
      })) ?? null
    );
  }

  @Put(':connectionId/:schemaName/:tableName')
  @HttpCode(HttpStatus.OK)
  async upsert(
    @Req() req,
    @Param('connectionId') connectionId: string,
    @Param('schemaName') schemaName: string,
    @Param('tableName') tableName: string,
    @Body()
    body: {
      description?: string;
      tags?: string[];
      owner?: string;
      classification?: string;
    },
  ) {
    const orgId = req.user.organizationId as string;
    let record = await this.repo.findOne({
      where: { organizationId: orgId, connectionId, schemaName, tableName },
    });

    if (!record) {
      record = this.repo.create({
        id: uuidv4(),
        organizationId: orgId,
        connectionId,
        schemaName,
        tableName,
        description: null,
        tags: [],
        owner: null,
        classification: null,
      });
    }

    if (body.description !== undefined) record.description = body.description || null;
    if (body.tags !== undefined) record.tags = body.tags;
    if (body.owner !== undefined) record.owner = body.owner || null;
    if (body.classification !== undefined) record.classification = body.classification || null;

    return this.repo.save(record);
  }
}
