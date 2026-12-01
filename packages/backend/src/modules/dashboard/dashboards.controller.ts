import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DashboardsService } from './dashboards.service';
import {
  CreateDashboardDto,
  UpdateDashboardDto,
} from './dto/dashboard.dto';
import { Dashboard, User } from '../../database/entities';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { DashboardShareTokenService } from './dashboard-share-token.service';

export class CreateShareTokenDto {
  label?: string;
  lockedFilters?: Record<string, string>;
  exposedFilters?: string[];
  expiresInDays?: number;
}

@ApiTags('dashboards')
@Controller('dashboards')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DashboardsController {
  constructor(
    private readonly dashboardsService: DashboardsService,
    private readonly shareTokenService: DashboardShareTokenService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List dashboards for the org' })
  @ApiResponse({ status: 200, type: [Dashboard] })
  list(@CurrentUser() user: User): Promise<Dashboard[]> {
    return this.dashboardsService.list(user.organizationId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a dashboard by id' })
  @ApiResponse({ status: 200, type: Dashboard })
  @ApiResponse({ status: 404, description: 'Not found' })
  get(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ): Promise<Dashboard> {
    return this.dashboardsService.getById(id, user.organizationId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a dashboard' })
  @ApiResponse({ status: 201, type: Dashboard })
  create(
    @Body() dto: CreateDashboardDto,
    @CurrentUser() user: User,
  ): Promise<Dashboard> {
    return this.dashboardsService.create(dto, user.organizationId, user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a dashboard' })
  @ApiResponse({ status: 200, type: Dashboard })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDashboardDto,
    @CurrentUser() user: User,
  ): Promise<Dashboard> {
    return this.dashboardsService.update(id, dto, user.organizationId);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a dashboard' })
  @ApiResponse({ status: 204, description: 'Deleted' })
  remove(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ): Promise<void> {
    return this.dashboardsService.remove(id, user.organizationId);
  }

  @Post(':id/share')
  @ApiOperation({ summary: 'Create a revocable share token for a dashboard' })
  async share(
    @Param('id') id: string,
    @Body() body: CreateShareTokenDto,
    @CurrentUser() user: User,
  ) {
    await this.dashboardsService.getById(id, user.organizationId);
    const { token, record } = await this.shareTokenService.create({
      dashboardId: id,
      organizationId: user.organizationId,
      label: body.label,
      lockedFilters: body.lockedFilters,
      exposedFilters: body.exposedFilters,
      expiresInDays: body.expiresInDays,
    });
    const baseUrl = process.env.FRONTEND_URL ?? 'http://localhost:3000';
    const shareUrl = `${baseUrl}/dashboards/view/${token}`;
    const embedCode = `<iframe src="${shareUrl}?embed=1" width="100%" height="600" frameborder="0" allowfullscreen></iframe>`;
    return { token, tokenId: record.id, expiresAt: record.expiresAt, shareUrl, embedCode };
  }

  @Get(':id/share-tokens')
  @ApiOperation({ summary: 'List share tokens for a dashboard' })
  listShareTokens(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.shareTokenService.listForDashboard(id, user.organizationId);
  }

  @Delete(':id/share-tokens/:tokenId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revoke a share token' })
  revokeShareToken(
    @Param('tokenId') tokenId: string,
    @CurrentUser() user: User,
  ): Promise<void> {
    return this.shareTokenService.revoke(tokenId, user.organizationId);
  }
}
