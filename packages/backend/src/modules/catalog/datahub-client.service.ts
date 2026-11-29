import { Injectable, Logger } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import { ICatalogClient } from './catalog-client.interface';

// Map OpenMetadata serviceType values to DataHub platform IDs
const DH_PLATFORM: Record<string, string> = {
  Postgres: 'postgres',
  Mysql: 'mysql',
  Redshift: 'redshift',
  Snowflake: 'snowflake',
  BigQuery: 'bigquery',
  MongoDB: 'mongodb',
  Mssql: 'mssql',
  Clickhouse: 'clickhouse',
  SQLite: 'sqlite',
  CustomDatabase: 'other',
};

function mapColumnType(sqlType: string): object {
  const t = sqlType.toUpperCase();
  if (['INT', 'SERIAL', 'BIGSERIAL', 'DECIMAL', 'NUMERIC', 'FLOAT', 'DOUBLE', 'REAL', 'MONEY'].some(x => t.includes(x))) {
    return { 'com.linkedin.schema.NumberType': {} };
  }
  if (t.includes('BOOL')) {
    return { 'com.linkedin.schema.BooleanType': {} };
  }
  if (['DATE', 'TIME', 'TIMESTAMP', 'INTERVAL'].some(x => t.includes(x))) {
    return { 'com.linkedin.schema.TimeType': {} };
  }
  if (['BYTEA', 'BLOB', 'BINARY', 'VARBINARY'].some(x => t.includes(x))) {
    return { 'com.linkedin.schema.BytesType': {} };
  }
  return { 'com.linkedin.schema.StringType': {} };
}

@Injectable()
export class DataHubClientService implements ICatalogClient {
  private readonly logger = new Logger(DataHubClientService.name);
  private client: AxiosInstance | null = null;

  /** service name (datagate-{connId}) → DataHub platform ID */
  private readonly platformMap = new Map<string, string>();

  configure(host: string, token: string): void {
    this.platformMap.clear();
    this.client = axios.create({
      baseURL: host.replace(/\/$/, ''),
      timeout: 15_000,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
  }

  async testConnectivity(): Promise<boolean> {
    this.assertConfigured();
    // DataHub GMS health check
    await this.client!.get('/config');
    return true;
  }

  /**
   * Store the platform mapping for later URN construction.
   * DataHub datasets carry platform in the URN so no separate entity call is needed.
   */
  async upsertDatabaseService(_fqn: string, payload: any): Promise<void> {
    const platform = DH_PLATFORM[payload.serviceType] ?? 'other';
    this.platformMap.set(payload.name as string, platform);
  }

  /** DataHub containers are optional; skip for now. */
  async upsertDatabase(_payload: any): Promise<void> {}

  async upsertTable(payload: any): Promise<void> {
    this.assertConfigured();

    // databaseSchema = "datagate-{connId}.{schemaName}"
    const [serviceName, schemaName] = (payload.databaseSchema as string).split('.');
    const platform = this.platformMap.get(serviceName) ?? 'other';
    const urn = `urn:li:dataset:(urn:li:dataPlatform:${platform},${schemaName}.${payload.name as string},PROD)`;

    await this.ingest('dataset', urn, 'datasetProperties', {
      name: payload.displayName as string,
      description: `${schemaName}.${payload.name as string}`,
      customProperties: { tableType: payload.tableType as string },
    });

    if (Array.isArray(payload.columns) && payload.columns.length > 0) {
      await this.ingest('dataset', urn, 'schemaMetadata', {
        schemaName: payload.name as string,
        platform: `urn:li:dataPlatform:${platform}`,
        version: 0,
        hash: '',
        platformSchema: { 'com.linkedin.schema.OtherSchema': { rawSchema: '' } },
        fields: (payload.columns as any[]).map((col) => ({
          fieldPath: col.name as string,
          nativeDataType: col.dataType as string,
          type: { type: mapColumnType(col.dataType as string) },
        })),
      });
    }
  }

  async upsertPipelineService(payload: any): Promise<void> {
    this.assertConfigured();
    const urn = `urn:li:dataFlow:(datagate,${payload.name as string},PROD)`;
    await this.ingest('dataFlow', urn, 'dataFlowInfo', {
      name: payload.displayName as string,
      description: payload.description as string ?? '',
      orchestrator: 'datagate',
    });
  }

  async upsertPipeline(payload: any): Promise<void> {
    this.assertConfigured();
    const flowUrn = `urn:li:dataFlow:(datagate,${payload.service as string},PROD)`;
    const urn = `urn:li:dataJob:(${flowUrn},${payload.name as string})`;
    await this.ingest('dataJob', urn, 'dataJobInfo', {
      name: payload.displayName as string,
      description: payload.description as string ?? '',
      type: 'BATCH',
      flowUrn,
    });
  }

  /** Lineage requires mapping application entity IDs to DataHub URNs — skip gracefully. */
  async putLineage(_payload: any): Promise<void> {
    this.logger.debug('DataHub lineage sync not yet implemented; skipping edge.');
  }

  /** DataHub query usage ingestion is complex; skip gracefully. */
  async postQueryHistory(_payload: any): Promise<void> {}

  // ─── Internals ─────────────────────────────────────────────────────────────

  private assertConfigured(): void {
    if (!this.client) {
      throw new Error('DataHubClientService is not configured. Call configure() first.');
    }
  }

  private async ingest(entityType: string, entityUrn: string, aspectName: string, aspect: object): Promise<void> {
    await this.withRetry(() =>
      this.client!.post('/aspects?action=ingestProposal', {
        proposal: {
          entityType,
          entityUrn,
          changeType: 'UPSERT',
          aspectName,
          aspect: {
            value: JSON.stringify(aspect),
            contentType: 'application/json',
          },
        },
      }),
    );
  }

  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err: any) {
      const status = err?.response?.status as number | undefined;
      if (status && status >= 500) {
        this.logger.warn(`DataHub GMS returned ${status}, retrying once…`);
        return fn();
      }
      throw err;
    }
  }
}
