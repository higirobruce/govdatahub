import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes, createHash } from 'crypto';
import { DashboardShareToken } from '../../database/entities/dashboard-share-token.entity';

export interface CreateShareTokenOptions {
  dashboardId: string;
  organizationId: string;
  label?: string;
  lockedFilters?: Record<string, string>;
  exposedFilters?: string[];
  expiresInDays?: number;
}

@Injectable()
export class DashboardShareTokenService {
  constructor(
    @InjectRepository(DashboardShareToken)
    private readonly repo: Repository<DashboardShareToken>,
  ) {}

  async create(
    opts: CreateShareTokenOptions,
  ): Promise<{ token: string; record: DashboardShareToken }> {
    const plaintext = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(plaintext).digest('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + (opts.expiresInDays ?? 30));

    const record = this.repo.create({
      id: randomBytes(16).toString('hex'),
      dashboardId: opts.dashboardId,
      organizationId: opts.organizationId,
      tokenHash,
      label: opts.label ?? null,
      lockedFilters: opts.lockedFilters ?? {},
      exposedFilters: opts.exposedFilters ?? [],
      expiresAt,
      revokedAt: null,
    });

    await this.repo.save(record);
    return { token: plaintext, record };
  }

  async verify(token: string): Promise<DashboardShareToken> {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const record = await this.repo.findOne({ where: { tokenHash } });
    if (!record) throw new UnauthorizedException('Invalid or expired token');
    if (record.revokedAt) throw new UnauthorizedException('Token has been revoked');
    if (record.expiresAt < new Date()) throw new UnauthorizedException('Token has expired');
    return record;
  }

  async listForDashboard(
    dashboardId: string,
    organizationId: string,
  ): Promise<DashboardShareToken[]> {
    return this.repo.find({
      where: { dashboardId, organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async revoke(
    tokenId: string,
    organizationId: string,
  ): Promise<void> {
    const record = await this.repo.findOne({ where: { id: tokenId, organizationId } });
    if (!record) throw new NotFoundException('Token not found');
    record.revokedAt = new Date();
    await this.repo.save(record);
  }
}
