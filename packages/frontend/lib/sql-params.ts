export function interpolateSql(sql: string, params: Record<string, unknown>): string {
  return sql.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const val = params[name];
    if (val === undefined || val === null || (val as string) === '') return 'NULL';
    return `'${String(val).replace(/'/g, "''")}'`;
  });
}

export function extractSqlParams(sql: string): string[] {
  const matches = Array.from(sql.matchAll(/\{\{(\w+)\}\}/g));
  return Array.from(new Set(matches.map(m => m[1])));
}
