import { Injectable, Logger } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import { ICatalogClient } from './catalog-client.interface';

// Map OpenMetadata serviceType values → DataHub platform IDs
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

// Ordered longest-first so startsWith can't have a prefix collision
const NODE_PREFIXES = [
  'dataset_share',
  'transformation',
  'staged_data',
  'cross_query',
  'import_job',
  'connection',
] as const;
type NodePrefix = typeof NODE_PREFIXES[number];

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

  // Lineage accumulators — reset on each configure() call
  private datasetUpstreams = new Map<string, Set<string>>(); // targetUrn → sourceUrns
  private dataJobInputs = new Map<string, Set<string>>();    // dataJobUrn → inputDatasetUrns
  private dataJobOutputs = new Map<string, Set<string>>();   // dataJobUrn → outputDatasetUrns

  configure(host: string, token: string): void {
    this.platformMap.clear();
    this.datasetUpstreams.clear();
    this.dataJobInputs.clear();
    this.dataJobOutputs.clear();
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
    await this.client!.get('/config');
    return true;
  }

  /**
   * Store the platform mapping for later URN construction.
   * DataHub datasets carry platform in the URN, so no separate entity call is needed.
   */
  async upsertDatabaseService(_fqn: string, payload: any): Promise<void> {
    const platform = DH_PLATFORM[payload.serviceType as string] ?? 'other';
    this.platformMap.set(payload.name as string, platform);
  }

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
      description: (payload.description as string) ?? '',
      orchestrator: 'datagate',
    });
  }

  async upsertPipeline(payload: any): Promise<void> {
    this.assertConfigured();
    const flowUrn = `urn:li:dataFlow:(datagate,${payload.service as string},PROD)`;
    const urn = `urn:li:dataJob:(${flowUrn},${payload.name as string})`;
    await this.ingest('dataJob', urn, 'dataJobInfo', {
      name: payload.displayName as string,
      description: (payload.description as string) ?? '',
      type: 'BATCH',
      flowUrn,
    });
  }

  /**
   * Accumulate a lineage edge — no HTTP call yet.
   * Node IDs are in the format "{nodeType}-{uuid}" where nodeType is one of:
   * connection, import_job, staged_data, transformation, cross_query, dataset_share.
   */
  async putLineage(payload: any): Promise<void> {
    const fromUrn = this.nodeIdToUrn(payload.edge.fromEntity.id as string);
    const toUrn = this.nodeIdToUrn(payload.edge.toEntity.id as string);
    if (!fromUrn || !toUrn) {
      this.logger.debug(
        `DataHub lineage: cannot build URN for ${payload.edge.fromEntity.id as string} → ${payload.edge.toEntity.id as string}; skipping.`,
      );
      return;
    }

    const toIsJob = toUrn.startsWith('urn:li:dataJob:');
    const fromIsJob = fromUrn.startsWith('urn:li:dataJob:');

    if (toIsJob) {
      // source dataset → target dataJob (input)
      if (!this.dataJobInputs.has(toUrn)) this.dataJobInputs.set(toUrn, new Set());
      this.dataJobInputs.get(toUrn)!.add(fromUrn);
    } else if (fromIsJob) {
      // source dataJob → target dataset (output)
      if (!this.dataJobOutputs.has(fromUrn)) this.dataJobOutputs.set(fromUrn, new Set());
      this.dataJobOutputs.get(fromUrn)!.add(toUrn);
    } else {
      // dataset → dataset upstream lineage
      if (!this.datasetUpstreams.has(toUrn)) this.datasetUpstreams.set(toUrn, new Set());
      this.datasetUpstreams.get(toUrn)!.add(fromUrn);
    }
  }

  /**
   * Push all accumulated lineage to DataHub in one batch.
   * Called once by catalog.service.ts after the per-edge putLineage loop.
   */
  async flushLineage(): Promise<{ synced: number; errors: string[] }> {
    this.assertConfigured();
    let synced = 0;
    const errors: string[] = [];

    const auditStamp = { time: Date.now(), actor: 'urn:li:corpuser:datagate' };

    // 1. Dataset → Dataset upstreamLineage
    for (const [targetUrn, sources] of this.datasetUpstreams) {
      try {
        await this.ingest('dataset', targetUrn, 'upstreamLineage', {
          upstreams: Array.from(sources).map((src) => ({
            dataset: src,
            type: 'TRANSFORMED',
            auditStamp,
          })),
        });
        synced++;
      } catch (err: any) {
        errors.push(`lineage ${targetUrn}: ${err.message as string}`);
      }
    }

    // 2. DataJob input/output aspects — merge inputs + outputs per job
    const dataJobUrns = new Set([...this.dataJobInputs.keys(), ...this.dataJobOutputs.keys()]);
    for (const jobUrn of dataJobUrns) {
      try {
        await this.ingest('dataJob', jobUrn, 'dataJobInputOutput', {
          inputDatasets: Array.from(this.dataJobInputs.get(jobUrn) ?? []),
          outputDatasets: Array.from(this.dataJobOutputs.get(jobUrn) ?? []),
          inputDatajobs: [],
        });
        synced++;
      } catch (err: any) {
        errors.push(`lineage job ${jobUrn}: ${err.message as string}`);
      }
    }

    this.datasetUpstreams.clear();
    this.dataJobInputs.clear();
    this.dataJobOutputs.clear();

    return { synced, errors };
  }

  async postQueryHistory(_payload: any): Promise<void> {}

  // ─── Internals ─────────────────────────────────────────────────────────────

  private nodeIdToUrn(nodeId: string): string | null {
    for (const prefix of NODE_PREFIXES) {
      const separator = `${prefix}-`;
      if (nodeId.startsWith(separator)) {
        const id = nodeId.slice(separator.length);
        switch (prefix as NodePrefix) {
          case 'connection': {
            const platform = this.platformMap.get(`datagate-${id}`) ?? 'other';
            return `urn:li:dataset:(urn:li:dataPlatform:${platform},datagate-connection-${id},PROD)`;
          }
          case 'transformation':
            return `urn:li:dataJob:(urn:li:dataFlow:(datagate,datagate-pipelines,PROD),transformation-${id})`;
          case 'import_job':
            return `urn:li:dataJob:(urn:li:dataFlow:(datagate,datagate-pipelines,PROD),import-job-${id})`;
          case 'staged_data':
            return `urn:li:dataset:(urn:li:dataPlatform:other,datagate-staged-${id},PROD)`;
          case 'cross_query':
            return `urn:li:dataJob:(urn:li:dataFlow:(datagate,datagate-pipelines,PROD),cross-query-${id})`;
          case 'dataset_share':
            return `urn:li:dataset:(urn:li:dataPlatform:other,datagate-share-${id},PROD)`;
        }
      }
    }
    return null;
  }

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
