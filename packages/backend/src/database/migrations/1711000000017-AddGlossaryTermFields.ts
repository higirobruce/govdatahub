import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGlossaryTermFields1711000000017 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      ALTER TABLE glossary_terms
        ADD COLUMN IF NOT EXISTS synonyms TEXT[] NOT NULL DEFAULT '{}',
        ADD COLUMN IF NOT EXISTS linked_columns JSONB NOT NULL DEFAULT '[]'
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`
      ALTER TABLE glossary_terms
        DROP COLUMN IF EXISTS synonyms,
        DROP COLUMN IF EXISTS linked_columns
    `);
  }
}
