import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDashboardShareTokens1711000000013 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE dashboard_share_tokens (
        id TEXT PRIMARY KEY,
        dashboard_id TEXT NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
        organization_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        label TEXT,
        locked_filters JSONB NOT NULL DEFAULT '{}'::jsonb,
        exposed_filters TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX idx_dst_dashboard_id ON dashboard_share_tokens (dashboard_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_dst_token_hash ON dashboard_share_tokens (token_hash)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS dashboard_share_tokens`);
  }
}
