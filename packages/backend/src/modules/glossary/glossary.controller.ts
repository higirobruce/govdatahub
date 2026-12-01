import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
  Query,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GlossaryTerm } from '../../database/entities/glossary-term.entity';

@UseGuards(JwtAuthGuard)
@Controller('glossary')
export class GlossaryController {
  constructor(
    @InjectRepository(GlossaryTerm)
    private readonly repo: Repository<GlossaryTerm>,
  ) {}

  @Get()
  list(
    @Req() req,
    @Query('q') q?: string,
    @Query('domain') domain?: string,
  ) {
    const where: any = { organizationId: req.user.organizationId };
    if (q) where.name = ILike(`%${q}%`);
    if (domain) where.domain = domain;
    return this.repo.find({ where, order: { name: 'ASC' } });
  }

  @Post()
  async create(
    @Req() req,
    @Body()
    body: {
      name: string;
      definition?: string;
      domain?: string;
      owner?: string;
      tags?: string[];
      synonyms?: string[];
      linkedColumns?: { connectionId: string; schema: string; table: string; column: string }[];
    },
  ) {
    const term = this.repo.create({
      id: uuidv4(),
      organizationId: req.user.organizationId,
      name: body.name,
      definition: body.definition ?? null,
      domain: body.domain ?? null,
      owner: body.owner ?? null,
      tags: body.tags ?? [],
      synonyms: body.synonyms ?? [],
      linkedColumns: body.linkedColumns ?? [],
    });
    return this.repo.save(term);
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Req() req,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      definition?: string;
      domain?: string;
      owner?: string;
      tags?: string[];
      synonyms?: string[];
      linkedColumns?: { connectionId: string; schema: string; table: string; column: string }[];
    },
  ) {
    const term = await this.repo.findOneOrFail({
      where: { id, organizationId: req.user.organizationId },
    });
    if (body.name !== undefined) term.name = body.name;
    if (body.definition !== undefined) term.definition = body.definition || null;
    if (body.domain !== undefined) term.domain = body.domain || null;
    if (body.owner !== undefined) term.owner = body.owner || null;
    if (body.tags !== undefined) term.tags = body.tags;
    if (body.synonyms !== undefined) term.synonyms = body.synonyms;
    if (body.linkedColumns !== undefined) term.linkedColumns = body.linkedColumns;
    return this.repo.save(term);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Req() req, @Param('id') id: string) {
    await this.repo.delete({ id, organizationId: req.user.organizationId });
  }
}
