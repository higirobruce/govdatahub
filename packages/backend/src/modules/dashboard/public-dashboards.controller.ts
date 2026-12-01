import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam } from '@nestjs/swagger';
import { JwtService } from '@nestjs/jwt';
import { Public } from '../auth/decorators/public.decorator';
import { SavedDashboardsService } from './saved-dashboards.service';
import { DashboardsService } from './dashboards.service';
import { DashboardShareTokenService } from './dashboard-share-token.service';

@Public()
@ApiTags('public')
@Controller('public/dashboards')
export class PublicDashboardsController {
  constructor(
    private readonly service: SavedDashboardsService,
    private readonly dashboardsService: DashboardsService,
    private readonly jwtService: JwtService,
    private readonly shareTokenService: DashboardShareTokenService,
  ) {}

  @Get(':token')
  @ApiOperation({ summary: 'Fetch a publicly shared saved-dashboard by token (no auth required)' })
  @ApiParam({ name: 'token', description: 'Share token from /share endpoint' })
  getPublicDashboard(@Param('token') token: string) {
    return this.service.findByShareToken(token, this.jwtService);
  }

  @Get('view/:token')
  @ApiOperation({ summary: 'Fetch a live dashboard by view-share token (no auth required)' })
  @ApiParam({ name: 'token', description: 'View-share token from POST /dashboards/:id/share' })
  async getDashboardByViewToken(@Param('token') token: string) {
    const shareRecord = await this.shareTokenService.verify(token);
    const dashboard = await this.dashboardsService.getById(
      shareRecord.dashboardId,
      shareRecord.organizationId,
    );

    const exposedFilters = shareRecord.exposedFilters ?? [];
    const visibleFilters =
      exposedFilters.length === 0
        ? (dashboard.filters ?? [])
        : (dashboard.filters ?? []).filter((f) => exposedFilters.includes(f.name));

    return {
      id: dashboard.id,
      name: dashboard.name,
      description: dashboard.description,
      widgets: dashboard.widgets,
      layout: dashboard.layout,
      filters: visibleFilters,
      lockedFilters: shareRecord.lockedFilters ?? {},
    };
  }
}
