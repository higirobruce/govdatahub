import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import {
  OrganizationSettings,
} from '../../database/entities/organization-settings.entity';
import {
  Transformation,
  Pipeline,
  QueryHistory,
} from '../../database/entities';
import { EncryptionService } from '../encryption/encryption.service';
import { ConnectionsService } from '../connections/connections.service';
import { SchemaService } from '../schema/schema.service';
import { LineageBuilderService } from '../lineage/lineage-builder.service';
import { OpenMetadataClientService } from './openmetadata-client.service';
import { DataHubClientService } from './datahub-client.service';
import { ICatalogClient } from './catalog-client.interface';
import { SyncResult } from './dto/sync-result.dto';

// OM service type mapping
const OM_SERVICE_TYPE: Record<string, string> = {
  postgresql: 'Postgres',
  mysql: 'Mysql',
  redshift: 'Redshift',
  snowflake: 'Snowflake',
  bigquery: 'BigQuery',
  mongodb: 'MongoDB',
  sqlserver: 'Mssql',
  clickhouse: 'Clickhouse',
  sqlite: 'SQLite',
};

@Injectable()
export class CatalogService {
  private readonly logger = new Logger(CatalogService.name);

  constructor(
    @InjectRepository(OrganizationSettings)
    private settingsRepo: Repository<OrganizationSettings>,
    @InjectRepository(Transformation)
    private transformationRepo: Repository<Transformation>,
    @InjectRepository(Pipeline)
    private pipelineRepo: Repository<Pipeline>,
    @InjectRepository(QueryHistory)
    private queryHistoryRepo: Repository<QueryHistory>,
    private encryptionService: EncryptionService,
    private connectionsService: ConnectionsService,
    private schemaService: SchemaService,
    private lineageBuilderService: LineageBuilderService,
    private omClient: OpenMetadataClientService,
    private dhClient: DataHubClientService,
  ) {}

  private activeClient!: ICatalogClient;

  /** Load, validate and configure the OM client. Returns decrypted config or throws. */
  async loadAndConfigure(organizationId: string) {
    const settings = await this.settingsRepo.findOne({ where: { organizationId } });
    const cfg = settings?.catalogConfig;

    if (!cfg?.enabled || !cfg.host || !cfg.jwtToken) {
      throw new BadRequestException(
        'Catalog integration is not configured or disabled. Configure it in Settings first.',
      );
    }

    const token = this.encryptionService.decrypt(cfg.jwtToken);
    if ((cfg.provider as string) === 'datahub') {
      this.dhClient.configure(cfg.host, token);
      this.activeClient = this.dhClient;
    } else {
      this.omClient.configure(cfg.host, token);
      this.activeClient = this.omClient;
    }
    return cfg;
  }

  async testConnection(organizationId: string): Promise<{ ok: boolean; message: string }> {
    try {
      const cfg = await this.loadAndConfigure(organizationId);
      await this.activeClient.testConnectivity();
      const providerName = (cfg.provider as string) === 'datahub' ? 'DataHub' : 'OpenMetadata';
      return { ok: true, message: `Connected to ${providerName} successfully.` };
    } catch (err: any) {
      return { ok: false, message: err?.response?.data?.message ?? err.message };
    }
  }

  async getStatus(organizationId: string) {
    const settings = await this.settingsRepo.findOne({ where: { organizationId } });
    const cfg = settings?.catalogConfig;
    if (!cfg) return { configured: false };
    return {
      configured: true,
      provider: cfg.provider,
      host: cfg.host,
      enabled: cfg.enabled,
      lastSyncAt: cfg.lastSyncAt ?? null,
      lastSyncResult: cfg.lastSyncResult ?? null,
    };
  }

  async syncAll(organizationId: string): Promise<SyncResult> {
    await this.loadAndConfigure(organizationId);

    const result = new SyncResult();

    result.add(await this.syncConnections(organizationId));
    result.add(await this.syncSchemas(organizationId));
    result.add(await this.syncPipelines(organizationId));
    result.add(await this.syncLineage(organizationId));
    result.add(await this.syncQueryUsage(organizationId));

    // Persist sync result (load-merge-save: preserves other catalogConfig keys
    // and lets TypeORM parameterize everything — error strings may contain quotes)
    const settings = await this.settingsRepo.findOne({ where: { organizationId } });
    if (settings) {
      settings.catalogConfig = {
        ...(settings.catalogConfig ?? {}),
        lastSyncAt: new Date().toISOString(),
        lastSyncResult: {
          synced: result.synced,
          errors: result.errors,
          categories: result.categories,
        },
      } as unknown as typeof settings.catalogConfig;
      await this.settingsRepo.save(settings);
    }

    this.logger.log(
      `Catalog sync done for org ${organizationId}: ${result.synced} synced (conn=${result.categories.connections} tables=${result.categories.tables} pipelines=${result.categories.pipelines} lineage=${result.categories.lineage} queries=${result.categories.queries}), ${result.errors.length} errors`,
    );
    return result;
  }

  // ─── Partial syncs (also callable from event hooks) ─────────────────────────

  async syncConnections(organizationId: string): Promise<SyncResult> {
    const result = new SyncResult();
    try {
      const connections = await this.connectionsService.findAll(organizationId);
      for (const conn of connections) {
        try {
          await this.activeClient.upsertDatabaseService(`datagate.${conn.id}`, {
            name: `datagate-${conn.id}`,
            displayName: conn.name,
            serviceType: OM_SERVICE_TYPE[conn.type] ?? 'CustomDatabase',
            connection: {
              config: {
                type: OM_SERVICE_TYPE[conn.type] ?? 'CustomDatabase',
                hostPort: `${conn.host ?? 'unknown'}:${conn.port ?? 5432}`,
                database: conn.database,
              },
            },
          });
          result.synced++;
          result.categories.connections++;
        } catch (err: any) {
          result.errors.push(`connection ${conn.id}: ${err.message}`);
        }
      }
    } catch (err: any) {
      result.errors.push(`syncConnections: ${err.message}`);
    }
    return result;
  }

  async syncSchemas(organizationId: string): Promise<SyncResult> {
    const result = new SyncResult();
    try {
      const connections = await this.connectionsService.findAll(organizationId);
      for (const conn of connections) {
        try {
          const schemas = await this.schemaService.getSchemas(conn.id, organizationId);
          for (const schema of schemas) {
            // Upsert Database
            try {
              await this.activeClient.upsertDatabase({
                name: schema.name,
                service: `datagate-${conn.id}`,
                displayName: schema.name,
              });
              result.synced++;
              result.categories.tables++;
            } catch (err: any) {
              result.errors.push(`database ${conn.id}.${schema.name}: ${err.message}`);
            }

            // Upsert Tables
            let tables: Awaited<ReturnType<SchemaService['getTables']>>;
            try {
              tables = await this.schemaService.getTables(conn.id, organizationId, schema.name);
            } catch {
              continue;
            }

            for (const table of tables) {
              try {
                let columns: Awaited<ReturnType<SchemaService['getColumns']>> = [];
                try {
                  columns = await this.schemaService.getColumns(
                    conn.id,
                    organizationId,
                    table.name,
                    schema.name,
                  );
                } catch {
                  // columns optional
                }

                await this.activeClient.upsertTable({
                  name: table.name,
                  databaseSchema: `datagate-${conn.id}.${schema.name}`,
                  displayName: table.name,
                  tableType: table.type === 'view' ? 'View' : 'Regular',
                  columns: columns.map((col) => ({
                    name: col.name,
                    dataType: col.type.toUpperCase(),
                    dataTypeDisplay: col.type,
                    constraint: col.isPrimaryKey ? 'PRIMARY_KEY' : col.nullable ? 'NULL' : 'NOT_NULL',
                  })),
                });
                result.synced++;
                result.categories.tables++;
              } catch (err: any) {
                result.errors.push(`table ${conn.id}.${schema.name}.${table.name}: ${err.message}`);
              }
            }
          }
        } catch (err: any) {
          result.errors.push(`syncSchemas conn ${conn.id}: ${err.message}`);
        }
      }
    } catch (err: any) {
      result.errors.push(`syncSchemas: ${err.message}`);
    }
    return result;
  }

  async syncPipelines(organizationId: string): Promise<SyncResult> {
    const result = new SyncResult();
    try {
      // Ensure pipeline service exists
      await this.activeClient.upsertPipelineService({
        name: 'datagate-pipelines',
        displayName: 'DataGate Pipelines',
        serviceType: 'CustomPipeline',
        connection: { config: { type: 'CustomPipeline' } },
      });

      const transformations = await this.transformationRepo.find({ where: { organizationId } });
      for (const t of transformations) {
        try {
          await this.activeClient.upsertPipeline({
            name: `transformation-${t.id}`,
            displayName: t.name,
            service: 'datagate-pipelines',
            description: t.description ?? '',
          });
          result.synced++;
          result.categories.pipelines++;
        } catch (err: any) {
          result.errors.push(`transformation ${t.id}: ${err.message}`);
        }
      }

      const pipelines = await this.pipelineRepo.find({ where: { organizationId } });
      for (const p of pipelines) {
        try {
          await this.activeClient.upsertPipeline({
            name: `pipeline-${p.id}`,
            displayName: p.name,
            service: 'datagate-pipelines',
            description: p.description ?? '',
            pipelineStatus: p.status === 'active' ? 'Successful' : 'Skipped',
          });
          result.synced++;
          result.categories.pipelines++;
        } catch (err: any) {
          result.errors.push(`pipeline ${p.id}: ${err.message}`);
        }
      }
    } catch (err: any) {
      result.errors.push(`syncPipelines: ${err.message}`);
    }
    return result;
  }

  async syncLineage(organizationId: string): Promise<SyncResult> {
    const result = new SyncResult();
    try {
      const graph = await this.lineageBuilderService.buildLineageGraph(organizationId, {});
      let edgesAccumulated = 0;

      for (const edge of graph.edges) {
        try {
          await this.activeClient.putLineage({
            edge: {
              fromEntity: { id: edge.source, type: 'table' },
              toEntity: { id: edge.target, type: 'table' },
            },
          });
          result.synced++;
          result.categories.lineage++;
          edgesAccumulated++;
        } catch (err: any) {
          result.errors.push(`lineage edge ${edge.id}: ${err.message}`);
        }
      }

      // For clients that accumulate lineage (e.g. DataHub), flush the batch now.
      // The flush returns the actual HTTP push count; replace the accumulation count.
      if (this.activeClient.flushLineage) {
        result.synced -= edgesAccumulated;
        result.categories.lineage -= edgesAccumulated;
        const { synced, errors } = await this.activeClient.flushLineage();
        result.synced += synced;
        result.categories.lineage += synced;
        result.errors.push(...errors);
      }
    } catch (err: any) {
      result.errors.push(`syncLineage: ${err.message}`);
    }
    return result;
  }

  async syncQueryUsage(organizationId: string): Promise<SyncResult> {
    const result = new SyncResult();
    try {
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const queries = await this.queryHistoryRepo.find({
        where: { organizationId, executedAt: MoreThan(since) } as any,
        order: { executedAt: 'DESC' },
        take: 500,
      });

      // Batch in groups of 100
      for (let i = 0; i < queries.length; i += 100) {
        const batch = queries.slice(i, i + 100);
        for (const q of batch) {
          try {
            await this.activeClient.postQueryHistory({
              query: { query: q.sqlQuery },
              queryDate: new Date(q.executedAt).getTime(),
              duration: q.executionTimeMs,
            });
            result.synced++;
          result.categories.queries++;
          } catch {
            // query history sync is best-effort — skip individual failures silently
          }
        }
      }
    } catch (err: any) {
      result.errors.push(`syncQueryUsage: ${err.message}`);
    }
    return result;
  }
}
