import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDashboardRefreshInterval1711000000012 implements MigrationInterface {
  name = 'AddDashboardRefreshInterval1711000000012';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "dashboards" ADD COLUMN IF NOT EXISTS "refresh_interval_seconds" integer`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "dashboards" DROP COLUMN IF EXISTS "refresh_interval_seconds"`,
    );
  }
}
