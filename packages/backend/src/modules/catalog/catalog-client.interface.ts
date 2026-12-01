export interface ICatalogClient {
  configure(host: string, token: string): void;
  testConnectivity(): Promise<boolean>;
  upsertDatabaseService(fqn: string, payload: any): Promise<void>;
  upsertDatabase(payload: any): Promise<void>;
  upsertTable(payload: any): Promise<void>;
  upsertPipelineService(payload: any): Promise<void>;
  upsertPipeline(payload: any): Promise<void>;
  putLineage(payload: any): Promise<void>;
  postQueryHistory(payload: any): Promise<void>;
  /** Flush accumulated lineage in one HTTP batch. Called once after all putLineage calls. */
  flushLineage?(): Promise<{ synced: number; errors: string[] }>;
}
