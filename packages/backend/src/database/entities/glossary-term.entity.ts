import {
  Entity,
  Column,
  PrimaryColumn,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from './organization.entity';

@Entity('glossary_terms')
export class GlossaryTerm {
  @PrimaryColumn('text')
  id: string;

  @Column('text', { name: 'organization_id' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column('text')
  name: string;

  @Column('text', { nullable: true })
  definition: string | null;

  @Column('text', { nullable: true })
  domain: string | null;

  @Column('text', { nullable: true })
  owner: string | null;

  @Column('text', { array: true, default: '{}' })
  tags: string[];

  @Column('text', { array: true, default: '{}' })
  synonyms: string[];

  /** e.g. [{ connectionId, schema, table, column }] */
  @Column('jsonb', { name: 'linked_columns', default: '[]' })
  linkedColumns: { connectionId: string; schema: string; table: string; column: string }[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
