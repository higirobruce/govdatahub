import { Controller, Get, Query, Req, Param, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { LineageBuilderService } from './lineage-builder.service';
import { LineageQueryDto } from './dto/lineage-query.dto';
import { LineageGraphDto } from './dto/lineage-graph.dto';
import { Transformation } from '../../database/entities';

@ApiTags('lineage')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('lineage')
export class LineageController {
  constructor(
    private lineageBuilder: LineageBuilderService,
    @InjectRepository(Transformation)
    private transformationRepo: Repository<Transformation>,
  ) {}

  @Get('graph')
  @ApiOperation({ summary: 'Get data lineage graph for organization' })
  @ApiResponse({ status: 200, description: 'Lineage graph retrieved successfully', type: LineageGraphDto })
  async getLineageGraph(@Req() req, @Query() query: LineageQueryDto) {
    const organizationId = req.user.organizationId;
    return this.lineageBuilder.buildLineageGraph(organizationId, query);
  }

  @Get('dataset/:id')
  @ApiOperation({ summary: 'Get lineage for specific dataset' })
  @ApiResponse({ status: 200, description: 'Dataset lineage retrieved successfully', type: LineageGraphDto })
  async getDatasetLineage(
    @Req() req,
    @Param('id') datasetId: string,
    @Query('direction') direction: 'upstream' | 'downstream' | 'both' = 'both',
    @Query('maxDepth') maxDepth: string = '3',
  ) {
    const organizationId = req.user.organizationId;
    return this.lineageBuilder.buildLineageGraph(organizationId, {
      datasetId,
      direction,
      maxDepth: parseInt(maxDepth, 10),
    });
  }

  @Get('column-lineage/:transformationId')
  @ApiOperation({ summary: 'Get column-level lineage for a transformation' })
  async getColumnLineage(@Req() req, @Param('transformationId') transformationId: string) {
    const orgId = req.user.organizationId;
    const transformation = await this.transformationRepo.findOne({
      where: { id: transformationId, organizationId: orgId },
    });
    if (!transformation) return { mappings: [] };

    const sql: string = (transformation as any).query ?? '';
    const mappings: { source: string; target: string }[] = [];
    const selectMatch = sql.match(/SELECT\s+([\s\S]+?)\s+FROM/i);
    if (selectMatch) {
      const cols = selectMatch[1].split(',');
      for (const col of cols) {
        const trimmed = col.trim();
        const asMatch = trimmed.match(/^(.+?)\s+AS\s+(\w+)$/i);
        if (asMatch) {
          mappings.push({ source: asMatch[1].trim(), target: asMatch[2].trim() });
        } else {
          const plain = trimmed.split(/[\s.]+/).pop() || trimmed;
          mappings.push({ source: trimmed, target: plain });
        }
      }
    }
    return { transformationId, mappings };
  }
}
