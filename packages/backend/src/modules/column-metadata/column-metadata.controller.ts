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
import { ColumnMetadata } from '../../database/entities/column-metadata.entity';

@UseGuards(JwtAuthGuard)
@Controller('column-metadata')
export class ColumnMetadataController {
  constructor(
    @InjectRepository(ColumnMetadata)
    private readonly repo: Repository<ColumnMetadata>,
  ) {}

  @Get(':connectionId/:schemaName/:tableName')
  listForTable(
    @Req() req,
    @Param('connectionId') connectionId: string,
    @Param('schemaName') schemaName: string,
    @Param('tableName') tableName: string,
  ) {
    return this.repo.find({
      where: {
        organizationId: req.user.organizationId,
        connectionId,
        schemaName,
        tableName,
      },
    });
  }

  @Get(':connectionId/:schemaName/:tableName/:columnName')
  async getOne(
    @Req() req,
    @Param('connectionId') connectionId: string,
    @Param('schemaName') schemaName: string,
    @Param('tableName') tableName: string,
    @Param('columnName') columnName: string,
  ) {
    return (
      (await this.repo.findOne({
        where: {
          organizationId: req.user.organizationId,
          connectionId,
          schemaName,
          tableName,
          columnName,
        },
      })) ?? null
    );
  }

  @Put(':connectionId/:schemaName/:tableName/:columnName')
  @HttpCode(HttpStatus.OK)
  async upsert(
    @Req() req,
    @Param('connectionId') connectionId: string,
    @Param('schemaName') schemaName: string,
    @Param('tableName') tableName: string,
    @Param('columnName') columnName: string,
    @Body() body: { description?: string; tags?: string[]; owner?: string },
  ) {
    const orgId = req.user.organizationId as string;
    let record = await this.repo.findOne({
      where: { organizationId: orgId, connectionId, schemaName, tableName, columnName },
    });

    if (!record) {
      record = this.repo.create({
        id: uuidv4(),
        organizationId: orgId,
        connectionId,
        schemaName,
        tableName,
        columnName,
        description: null,
        tags: [],
        owner: null,
      });
    }

    if (body.description !== undefined) record.description = body.description || null;
    if (body.tags !== undefined) record.tags = body.tags;
    if (body.owner !== undefined) record.owner = body.owner || null;

    return this.repo.save(record);
  }
}
