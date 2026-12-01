'use client';

import { useState, useEffect, useCallback } from 'react';
import useSWR from 'swr';
import { api, type DashboardWidget } from '@/lib/api';
import { interpolateSql } from '@/lib/sql-params';
import { BarChart } from '@/components/charts/BarChart';
import { LineChart } from '@/components/charts/LineChart';
import { PieChart } from '@/components/charts/PieChart';
import { AreaChart } from '@/components/charts/AreaChart';
import { ScatterChart } from '@/components/charts/ScatterChart';
import { RadarChart } from '@/components/charts/RadarChart';
import { HeatmapChart } from '@/components/charts/HeatmapChart';
import { GaugeChart } from '@/components/charts/GaugeChart';
import { FunnelChart } from '@/components/charts/FunnelChart';
import { KpiCard } from '@/components/charts/KpiCard';
import { TableChart } from '@/components/charts/TableChart';

interface Props {
  widget: DashboardWidget;
  parameters: Record<string, unknown>;
  refreshTick?: number;
  onCrossFilter?: (filterName: string, value: string) => void;
}

export function SavedQueryWidget({ widget, parameters, refreshTick = 0, onCrossFilter }: Props) {
  const ds = (widget as any).dataSource as { connectionId?: string; sql?: string; xColumn?: string; yColumn?: string; groupBy?: string; refreshInterval?: number; crossQuery?: boolean } | undefined;
  const isCrossQuery = !!(ds?.crossQuery && ds?.sql);
  const hasDataSource = isCrossQuery || !!(ds?.connectionId && ds?.sql);

  const swrKey = widget.savedQueryId && !hasDataSource
    ? ['saved-query-execute', widget.savedQueryId, stableKey(parameters), refreshTick]
    : null;

  const { data: sqData, error: sqError, isLoading: sqLoading } = useSWR(
    swrKey,
    () => api.savedQueries.execute(widget.savedQueryId!, parameters),
    { revalidateOnFocus: false, keepPreviousData: true },
  );

  const [liveData, setLiveData] = useState<any>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const fetchDirect = useCallback(async () => {
    if (!ds?.sql) return;
    setLiveLoading(true);
    setLiveError(null);
    try {
      const resolvedSql = interpolateSql(ds.sql, parameters as Record<string, unknown>);
      let result: any;
      if (isCrossQuery) {
        result = await (api.crossQuery as any).executeRaw(resolvedSql);
      } else {
        result = await api.queries.chartData({
          connectionId: ds.connectionId!,
          sql: resolvedSql,
          xColumn: ds.xColumn,
          yColumn: ds.yColumn,
          groupBy: ds.groupBy,
        });
      }
      setLiveData(result);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLiveLoading(false);
    }
  }, [ds?.connectionId, ds?.sql, ds?.xColumn, ds?.yColumn, ds?.groupBy, isCrossQuery, parameters]);

  useEffect(() => {
    if (!hasDataSource) return;
    fetchDirect();
    const interval = ds?.refreshInterval && ds.refreshInterval > 0
      ? setInterval(fetchDirect, ds.refreshInterval * 1000)
      : null;
    return () => { if (interval) clearInterval(interval); };
  }, [hasDataSource, fetchDirect, ds?.refreshInterval, refreshTick]);

  const title = widget.title ?? widget.savedQueryId ?? '';

  const crossFilterName = typeof widget.config?.crossFilter === 'string' ? widget.config.crossFilter : undefined;
  const onValueClick = crossFilterName && onCrossFilter
    ? (value: string) => onCrossFilter(crossFilterName, value)
    : undefined;

  if (!widget.savedQueryId && !hasDataSource) {
    return <Placeholder>No data source bound</Placeholder>;
  }

  const isLoading = hasDataSource ? liveLoading : sqLoading;
  const error = hasDataSource ? liveError : sqError;
  const rawData = hasDataSource ? liveData : sqData;

  if (error) {
    return <Placeholder error>{typeof error === 'string' ? error : (error as Error)?.message ?? 'Error'}</Placeholder>;
  }
  if (isLoading && !rawData) return <Placeholder>Loading…</Placeholder>;
  if (!rawData) return <Placeholder>No data</Placeholder>;

  const rows: Record<string, unknown>[] = rawData.rows ?? [];
  const fields: { name: string }[] = rawData.fields ?? [];
  if (rows.length === 0) return <Placeholder>No rows returned</Placeholder>;

  const cfg = (widget.config ?? {}) as any;

  return renderChart(widget.type, rows, fields, title, cfg, ds, onValueClick);
}

function renderChart(
  type: string,
  rows: Record<string, unknown>[],
  fields: { name: string }[],
  title: string,
  cfg: any,
  ds: any,
  onValueClick?: (name: string) => void,
) {
  const xField = cfg.xField ?? ds?.xColumn ?? fields[0]?.name;
  const yField = cfg.yField ?? ds?.yColumn ?? firstNumericField(rows, fields, xField);

  switch (type) {
    case 'bar':
    case 'line':
    case 'area': {
      if (!xField || !yField) return <Placeholder error>Could not infer x/y columns</Placeholder>;
      const data = {
        xAxis: rows.map(r => String(r[xField] ?? '')),
        series: [{ name: yField, data: rows.map(r => Number(r[yField] ?? 0)) }],
      };
      if (type === 'bar') return <BarChart data={data} title={title} height="100%" onValueClick={onValueClick} />;
      if (type === 'line') return <LineChart data={data} title={title} height="100%" onValueClick={onValueClick} />;
      return <AreaChart data={data} title={title} height="100%" onValueClick={onValueClick} />;
    }

    case 'pie': {
      if (!xField || !yField) return <Placeholder error>Could not infer name/value columns</Placeholder>;
      const data = rows.map(r => ({ name: String(r[xField] ?? ''), value: Number(r[yField] ?? 0) }));
      return <PieChart data={data} title={title} height="100%" onValueClick={onValueClick} />;
    }

    case 'scatter': {
      const x2 = cfg.xField ?? ds?.xColumn ?? fields[0]?.name;
      const y2 = cfg.yField ?? ds?.yColumn ?? fields[1]?.name ?? fields[0]?.name;
      const data = {
        series: [{
          name: title,
          data: rows.map(r => ({ x: Number(r[x2] ?? 0), y: Number(r[y2] ?? 0), name: String(r[x2] ?? '') })),
          color: '#a78bfa',
        }],
      };
      return <ScatterChart series={data.series} title={title} height="100%" />;
    }

    case 'funnel': {
      if (!xField || !yField) return <Placeholder error>Could not infer name/value columns</Placeholder>;
      const data = rows.map(r => ({ name: String(r[xField] ?? ''), value: Number(r[yField] ?? 0) }));
      return <FunnelChart data={data} title={title} height="100%" />;
    }

    case 'kpi': {
      const valField = yField ?? fields[0]?.name;
      const val = valField ? Number(rows[0]?.[valField] ?? 0) : 0;
      return <KpiCard value={val} label={cfg.label ?? title} unit={cfg.unit as string | undefined} previousValue={cfg.previousValue as number | undefined} height="100%" />;
    }

    case 'table':
      return <TableChart rows={rows} fields={fields} height="100%" />;

    case 'radar': {
      if (!xField || !yField) return <Placeholder error>Could not infer indicator/value columns</Placeholder>;
      const max = Math.max(...rows.map(r => Number(r[yField] ?? 0))) * 1.2 || 100;
      const data = {
        indicators: rows.map(r => ({ name: String(r[xField] ?? ''), max })),
        series: [{ name: title, data: rows.map(r => Number(r[yField] ?? 0)), color: '#60a5fa' }],
      };
      return <RadarChart indicators={data.indicators} series={data.series} title={title} height="100%" />;
    }

    case 'heatmap': {
      const col0 = fields[0]?.name;
      const col1 = fields[1]?.name;
      const col2 = fields[2]?.name;
      if (!col0 || !col1 || !col2) return <Placeholder error>Heatmap needs 3 columns: x, y, value</Placeholder>;
      const xs = Array.from(new Set(rows.map(r => String(r[col0] ?? ''))));
      const ys = Array.from(new Set(rows.map(r => String(r[col1] ?? ''))));
      const hData = rows.map(r => ({
        x: xs.indexOf(String(r[col0] ?? '')),
        y: ys.indexOf(String(r[col1] ?? '')),
        value: Number(r[col2] ?? 0),
      }));
      return <HeatmapChart data={hData} xAxisLabels={xs} yAxisLabels={ys} title={title} height="100%" />;
    }

    case 'gauge': {
      const valField2 = yField ?? fields[0]?.name;
      const val2 = valField2 ? Number(rows[0]?.[valField2] ?? 0) : 0;
      return <GaugeChart value={val2} title={title} height="100%" />;
    }

    default:
      return <Placeholder error>Chart type &quot;{type}&quot; is not yet supported</Placeholder>;
  }
}

function firstNumericField(
  rows: Record<string, unknown>[],
  fields: { name: string }[],
  exclude?: string,
): string | undefined {
  if (rows.length === 0) return undefined;
  const first = rows[0];
  for (const f of fields) {
    if (f.name === exclude) continue;
    if (typeof first[f.name] === 'number' || !isNaN(Number(first[f.name]))) return f.name;
  }
  return undefined;
}

function stableKey(obj: Record<string, unknown>): string {
  return JSON.stringify(
    Object.keys(obj).sort().reduce<Record<string, unknown>>((acc, k) => { acc[k] = obj[k]; return acc; }, {}),
  );
}

function Placeholder({ children, error }: { children: React.ReactNode; error?: boolean }) {
  return (
    <div className={
      'flex h-full w-full items-center justify-center rounded-md border border-dashed p-4 text-sm ' +
      (error ? 'border-destructive/40 bg-destructive/5 text-destructive' : 'border-muted text-muted-foreground')
    }>
      {children}
    </div>
  );
}
