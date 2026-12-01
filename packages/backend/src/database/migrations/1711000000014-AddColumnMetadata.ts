import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddColumnMetadata1711000000014 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "column_metadata" (
        "id" text NOT NULL,
        "organization_id" text NOT NULL,
        "connection_id" text NOT NULL,
        "schema_name" text NOT NULL,
        "table_name" text NOT NULL,
        "column_name" text NOT NULL,
        "description" text,
        "tags" text[] NOT NULL DEFAULT '{}',
        "owner" text,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_column_metadata" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_column_metadata" UNIQUE ("organization_id", "connection_id", "schema_name", "table_name", "column_name"),
        CONSTRAINT "FK_column_metadata_org" FOREIGN KEY ("organization_id")
          REFERENCES "organizations"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_col_meta_lookup" ON "column_metadata" ("organization_id", "connection_id", "table_name")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_col_meta_lookup"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "column_metadata"`);
  }
}
