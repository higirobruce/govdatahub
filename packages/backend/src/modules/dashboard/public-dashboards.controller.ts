import { Controller, Get, Param, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam } from '@nestjs/swagger';
import { JwtService } from '@nestjs/jwt';
import { Public } from '../auth/decorators/public.decorator';
import { SavedDashboardsService } from './saved-dashboards.service';
import { DashboardsService } from './dashboards.service';

@Public()
@ApiTags('public')
@Controller('public/dashboards')
export class PublicDashboardsController {
  constructor(
    private readonly service: SavedDashboardsService,
    private readonly dashboardsService: DashboardsService,
    private readonly jwtService: JwtService,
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
    let payload: any;
    try {
      payload = this.jwtService.verify(token);
    } catch {
      throw new UnauthorizedException('Share link is invalid or has expired');
    }
    if (payload.type !== 'dashboard_view_share') {
      throw new UnauthorizedException('Invalid token type');
    }
    const dashboard = await this.dashboardsService.getById(payload.dashboardId, payload.organizationId);
    return {
      id: dashboard.id,
      name: dashboard.name,
      description: dashboard.description,
      widgets: dashboard.widgets,
      layout: dashboard.layout,
      filters: dashboard.filters,
    };
  }
}
