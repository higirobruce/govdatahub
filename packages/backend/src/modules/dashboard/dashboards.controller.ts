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
import { JwtService } from '@nestjs/jwt';
import { DashboardsService } from './dashboards.service';
import {
  CreateDashboardDto,
  UpdateDashboardDto,
} from './dto/dashboard.dto';
import { Dashboard, User } from '../../database/entities';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('dashboards')
@Controller('dashboards')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DashboardsController {
  constructor(
    private readonly dashboardsService: DashboardsService,
    private readonly jwtService: JwtService,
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
  @ApiOperation({ summary: 'Generate a share token for a dashboard' })
  async share(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ): Promise<{ token: string; expiresAt: Date; shareUrl: string; embedCode: string }> {
    const dashboard = await this.dashboardsService.getById(id, user.organizationId);
    const expiresInSeconds = 30 * 24 * 60 * 60;
    const token = this.jwtService.sign(
      { type: 'dashboard_view_share', dashboardId: dashboard.id, organizationId: user.organizationId },
      { expiresIn: expiresInSeconds },
    );
    const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);
    const baseUrl = process.env.FRONTEND_URL ?? process.env.NEXT_PUBLIC_FRONTEND_URL ?? 'http://localhost:3000';
    const shareUrl = `${baseUrl}/dashboards/view/${token}`;
    const embedCode = `<iframe src="${shareUrl}?embed=1" width="100%" height="600" frameborder="0"></iframe>`;
    return { token, expiresAt, shareUrl, embedCode };
  }
}
