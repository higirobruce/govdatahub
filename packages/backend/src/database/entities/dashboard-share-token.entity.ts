import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Dashboard } from './dashboard.entity';

@Entity('dashboard_share_tokens')
export class DashboardShareToken {
  @PrimaryColumn('text')
  id: string;

  @Column('text', { name: 'dashboard_id' })
  dashboardId: string;

  @Column('text', { name: 'organization_id' })
  organizationId: string;

  @Column('text', { name: 'token_hash', unique: true })
  tokenHash: string;

  @Column('text', { nullable: true })
  label: string | null;

  @Column('jsonb', { name: 'locked_filters', default: () => "'{}'::jsonb" })
  lockedFilters: Record<string, string>;

  @Column('text', { name: 'exposed_filters', array: true, default: () => "ARRAY[]::text[]" })
  exposedFilters: string[];

  @Column('timestamptz', { name: 'expires_at' })
  expiresAt: Date;

  @Column('timestamptz', { name: 'revoked_at', nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => Dashboard, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'dashboard_id' })
  dashboard: Dashboard;
}
