'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import useSWR from 'swr';
import { ChartWidget, ChartType, DataSource } from './types';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { extractSqlParams } from '@/lib/sql-params';
import {
  X, BarChart3, LineChart as LineIcon, PieChart as PieIcon, ScatterChart as ScatterIcon,
  Activity, Target, Grid3x3, Gauge, TrendingDown, Hash, Table2, Play, Loader2, ExternalLink,
} from 'lucide-react';
import type { Connection } from '@/types';

const MonacoEditor = dynamic(
  () => import('@monaco-editor/react').then(m => m.Editor),
  { ssr: false, loading: () => <div className="h-[120px] bg-[#f8f8f8] animate-pulse rounded" /> },
);

interface ChartConfigPanelProps {
  widget: ChartWidget;
  onUpdate: (widget: ChartWidget) => void;
  onClose: () => void;
}

type SourceTab = 'static' | 'direct' | 'cross';

const chartTypeIcons: Record<ChartType, any> = {
  bar: BarChart3, line: LineIcon, pie: PieIcon, scatter: ScatterIcon, area: Activity,
  radar: Target, heatmap: Grid3x3, gauge: Gauge, funnel: TrendingDown, kpi: Hash, table: Table2,
};

const chartTypeLabels: Record<ChartType, string> = {
  bar: 'Bar Chart', line: 'Line Chart', pie: 'Pie Chart', scatter: 'Scatter Plot',
  area: 'Area Chart', radar: 'Radar Chart', heatmap: 'Heatmap', gauge: 'Gauge',
  funnel: 'Funnel', kpi: 'KPI Card', table: 'Data Table',
};

function getInitialTab(widget: ChartWidget): SourceTab {
  const ds = widget.dataSource as any;
  if (!ds) return 'static';
  if (ds.crossQuery) return 'cross';
  return 'direct';
}

export function ChartConfigPanel({ widget, onUpdate, onClose }: ChartConfigPanelProps) {
  const [title, setTitle] = useState(widget.title);
  const [chartType, setChartType] = useState<ChartType>(widget.type);
  const [showLegend, setShowLegend] = useState(widget.config?.showLegend ?? true);
  const [smooth, setSmooth] = useState(widget.config?.smooth ?? false);
  const [stacked, setStacked] = useState(widget.config?.stacked ?? false);

  const [sourceTab, setSourceTab] = useState<SourceTab>(getInitialTab(widget));
  const [connectionId, setConnectionId] = useState((widget.dataSource as any)?.connectionId ?? '');
  const [sql, setSql] = useState((widget.dataSource as any)?.sql ?? '');
  const [crossSql, setCrossSql] = useState(
    ((widget.dataSource as any)?.crossQuery && (widget.dataSource as any)?.sql) ? (widget.dataSource as any).sql : '',
  );
  const [xColumn, setXColumn] = useState((widget.dataSource as any)?.xColumn ?? '');
  const [yColumn, setYColumn] = useState((widget.dataSource as any)?.yColumn ?? '');
  const [groupBy, setGroupBy] = useState((widget.dataSource as any)?.groupBy ?? '');
  const [refreshInterval, setRefreshInterval] = useState<number>((widget.dataSource as any)?.refreshInterval ?? 0);

  const [previewRows, setPreviewRows] = useState<any[] | null>(null);
  const [previewFields, setPreviewFields] = useState<{ name: string }[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const { data: connections } = useSWR<Connection[]>('connections', () => api.connections.list());

  useEffect(() => {
    setTitle(widget.title);
    setChartType(widget.type);
    setShowLegend(widget.config?.showLegend ?? true);
    setSmooth(widget.config?.smooth ?? false);
    setStacked(widget.config?.stacked ?? false);
    const ds = widget.dataSource as any;
    setSourceTab(getInitialTab(widget));
    setConnectionId(ds?.connectionId ?? '');
    if (ds?.crossQuery) {
      setCrossSql(ds.sql ?? '');
      setSql('');
    } else {
      setSql(ds?.sql ?? '');
      setCrossSql('');
    }
    setXColumn(ds?.xColumn ?? '');
    setYColumn(ds?.yColumn ?? '');
    setGroupBy(ds?.groupBy ?? '');
    setRefreshInterval(ds?.refreshInterval ?? 0);
    setPreviewRows(null);
    setPreviewError(null);
  }, [widget]);

  const activeSql = sourceTab === 'cross' ? crossSql : sql;
  const detectedParams = extractSqlParams(activeSql);

  const handleRunPreview = async () => {
    if (sourceTab === 'direct' && (!connectionId || !sql.trim())) return;
    if (sourceTab === 'cross' && !crossSql.trim()) return;
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewRows(null);
    try {
      let result: any;
      if (sourceTab === 'cross') {
        result = await (api.crossQuery as any).executeRaw(crossSql);
      } else {
        result = await api.queries.chartData({ connectionId, sql });
      }
      const rows = result?.rows ?? [];
      const fields = result?.fields ?? [];
      setPreviewRows(rows.slice(0, 5));
      setPreviewFields(fields);
      if (fields.length >= 1 && !xColumn) setXColumn(fields[0].name);
      if (fields.length >= 2 && !yColumn) setYColumn(fields[1].name);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setPreviewLoading(false);
    }
  };

  const transformDataForChartType = (type: ChartType, currentData: any) => {
    if (type === widget.type) return currentData;
    const sampleXAxis = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const sampleValues = [120, 200, 150, 80, 70];
    switch (type) {
      case 'bar': case 'line': case 'area':
        return { xAxis: sampleXAxis, series: [{ name: 'Sample Data', data: sampleValues, color: '#60a5fa' }] };
      case 'pie': case 'funnel':
        return sampleXAxis.map((label, i) => ({ name: label, value: sampleValues[i] }));
      case 'scatter':
        return { series: [{ name: 'Sample Data', data: sampleValues.map((val, i) => ({ x: i * 10, y: val, name: sampleXAxis[i] })), color: '#a78bfa' }] };
      case 'radar':
        return { indicators: sampleXAxis.map(label => ({ name: label, max: 250 })), series: [{ name: 'Sample Data', data: sampleValues, color: '#ef4444' }] };
      case 'heatmap':
        return { data: Array.from({ length: 25 }, (_, i) => ({ x: i % 5, y: Math.floor(i / 5), value: Math.floor(Math.random() * 100) })), xAxisLabels: sampleXAxis, yAxisLabels: sampleXAxis };
      case 'gauge': return { value: 75, min: 0, max: 100, unit: '%' };
      case 'kpi': return { value: 0, label: 'Metric' };
      case 'table': return { rows: [], fields: [] };
      default: return currentData;
    }
  };

  const handleSave = () => {
    const transformedData = transformDataForChartType(chartType, widget.data);
    let dataSource: DataSource | undefined = undefined;
    if (sourceTab === 'direct' && connectionId && sql) {
      dataSource = { connectionId, sql, xColumn: xColumn || undefined, yColumn: yColumn || undefined, groupBy: groupBy || undefined, refreshInterval } as any;
    } else if (sourceTab === 'cross' && crossSql) {
      dataSource = { connectionId: '', sql: crossSql, xColumn: xColumn || undefined, yColumn: yColumn || undefined, groupBy: groupBy || undefined, refreshInterval, crossQuery: true } as any;
    }
    onUpdate({ ...widget, title, type: chartType, data: transformedData, dataSource, config: { ...widget.config, showLegend, smooth, stacked } });
  };

  const chartTypes: ChartType[] = ['bar', 'line', 'pie', 'scatter', 'area', 'radar', 'heatmap', 'gauge', 'funnel', 'kpi', 'table'];

  const canRunPreview = sourceTab === 'direct'
    ? !!connectionId && !!sql.trim()
    : !!crossSql.trim();

  return (
    <div className="w-80 bg-white border-l border-[#e8e8e8] shadow-lg flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#e8e8e8]">
        <h3 className="font-semibold text-[#1a1a1a]">Chart Settings</h3>
        <button onClick={onClose} className="p-1 hover:bg-[#f0f0f0] rounded transition-colors">
          <X className="w-4 h-4 text-[#555555]" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* Title */}
        <div>
          <label className="block text-sm font-medium text-[#555555] mb-2">Chart Title</label>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 border border-[#e8e8e8] rounded-md text-[14px] focus:outline-none focus:ring-2 focus:ring-[#60a5fa]"
            placeholder="Enter chart title..." />
        </div>

        {/* Chart Type */}
        <div>
          <label className="block text-sm font-medium text-[#555555] mb-3">Chart Type</label>
          <div className="grid grid-cols-3 gap-2">
            {chartTypes.map((type) => {
              const Icon = chartTypeIcons[type];
              return (
                <button key={type} onClick={() => setChartType(type)}
                  className={`p-3 rounded-lg border-2 transition-all ${chartType === type ? 'border-[#60a5fa] bg-[#eff6ff]' : 'border-[#e8e8e8] hover:border-[#d0d0d0]'}`}
                  title={chartTypeLabels[type]}>
                  <Icon className="w-5 h-5 mx-auto mb-1 text-[#555555]" />
                  <div className="text-[10px] text-[#555555] text-center truncate">{type}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Options */}
        <div className="space-y-3">
          <label className="block text-sm font-medium text-[#555555] mb-2">Options</label>
          {['bar', 'line', 'area', 'radar'].includes(chartType) && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={showLegend} onChange={(e) => setShowLegend(e.target.checked)}
                className="w-4 h-4 text-[#60a5fa] border-[#e8e8e8] rounded focus:ring-[#60a5fa]" />
              <span className="text-sm text-[#1a1a1a]">Show Legend</span>
            </label>
          )}
          {['line', 'area'].includes(chartType) && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={smooth} onChange={(e) => setSmooth(e.target.checked)}
                className="w-4 h-4 text-[#60a5fa] border-[#e8e8e8] rounded focus:ring-[#60a5fa]" />
              <span className="text-sm text-[#1a1a1a]">Smooth Curves</span>
            </label>
          )}
          {['bar', 'area'].includes(chartType) && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={stacked} onChange={(e) => setStacked(e.target.checked)}
                className="w-4 h-4 text-[#60a5fa] border-[#e8e8e8] rounded focus:ring-[#60a5fa]" />
              <span className="text-sm text-[#1a1a1a]">Stacked</span>
            </label>
          )}
        </div>

        {/* Data Source — three tabs */}
        <div className="space-y-3">
          <label className="block text-sm font-medium text-[#555555]">Data Source</label>

          {/* Tab bar */}
          <div className="flex border border-[#e8e8e8] rounded-lg overflow-hidden">
            {(['static', 'direct', 'cross'] as SourceTab[]).map((tab) => (
              <button key={tab} onClick={() => setSourceTab(tab)}
                className={`flex-1 py-1.5 text-[11px] font-medium transition-colors ${sourceTab === tab ? 'bg-[#60a5fa] text-white' : 'bg-white text-[#555555] hover:bg-[#f5f5f5]'}`}>
                {tab === 'static' ? 'Static' : tab === 'direct' ? 'Direct SQL' : 'Cross-DB'}
              </button>
            ))}
          </div>

          {sourceTab === 'static' && (
            <p className="text-xs text-[#aaaaaa] px-1">Widget displays demo data. Add a data source to show live results.</p>
          )}

          {sourceTab === 'direct' && (
            <div className="space-y-3 p-3 border border-[#e8e8e8] rounded-lg bg-[#fafafa]">
              {/* Connection picker */}
              <div>
                <label className="block text-xs font-medium text-[#555555] mb-1">Connection</label>
                <select value={connectionId} onChange={(e) => setConnectionId(e.target.value)}
                  className="w-full px-2 py-1.5 border border-[#e8e8e8] rounded text-xs focus:outline-none focus:ring-2 focus:ring-[#60a5fa] bg-white">
                  <option value="">— select a connection —</option>
                  {(connections ?? []).map((c: Connection) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.type})</option>
                  ))}
                </select>
              </div>

              {/* Monaco SQL editor */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-[#555555]">SQL Query</label>
                  <button type="button" onClick={handleRunPreview}
                    disabled={previewLoading || !canRunPreview}
                    className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-[#60a5fa] text-white rounded hover:bg-[#3b82f6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                    {previewLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                    Run Preview
                  </button>
                </div>
                <div className="border border-[#e8e8e8] rounded overflow-hidden" style={{ height: 120 }}>
                  <MonacoEditor
                    height="120px"
                    language="sql"
                    theme="vs"
                    value={sql}
                    onChange={(v) => setSql(v ?? '')}
                    options={{
                      minimap: { enabled: false },
                      lineNumbers: 'off',
                      scrollBeyondLastLine: false,
                      wordWrap: 'on',
                      fontSize: 12,
                      tabSize: 2,
                      suggest: { showKeywords: true },
                      quickSuggestions: true,
                      automaticLayout: true,
                    }}
                  />
                </div>
                {detectedParams.length > 0 && (
                  <div className="text-[10px] text-[#555555] mt-1 flex flex-wrap gap-1 items-center">
                    <span>Params:</span>
                    {detectedParams.map(p => (
                      <code key={p} className="bg-[#f0f7ff] text-[#3b82f6] px-1 rounded border border-[#bfdbfe]">
                        {`{{${p}}}`}
                      </code>
                    ))}
                    <span className="text-[#aaaaaa]">bound to filters by name</span>
                  </div>
                )}
              </div>

              {SqlPreviewResult({ previewError, previewRows, previewFields })}
              {ColumnPickers({ xColumn, setXColumn, yColumn, setYColumn, groupBy, setGroupBy, previewFields })}

              <div>
                <label className="block text-xs font-medium text-[#555555] mb-1">Widget Refresh</label>
                <select value={refreshInterval} onChange={(e) => setRefreshInterval(Number(e.target.value))}
                  className="w-full px-2 py-1.5 border border-[#e8e8e8] rounded text-xs focus:outline-none focus:ring-2 focus:ring-[#60a5fa] bg-white">
                  <option value={0}>Never</option>
                  <option value={30}>30s</option>
                  <option value={60}>1 min</option>
                  <option value={300}>5 min</option>
                  <option value={900}>15 min</option>
                </select>
              </div>
            </div>
          )}

          {sourceTab === 'cross' && (
            <div className="space-y-3 p-3 border border-[#dbeafe] rounded-lg bg-[#eff6ff]">
              <div className="flex items-start gap-2 p-2 bg-[#dbeafe] rounded text-[11px] text-[#1e40af]">
                <span>⚡</span>
                <span>SQL runs against your main PostgreSQL database with all Foreign Data Wrapper (FDW) tables available. Use FDW table aliases like <code>fdw_org_xxx.ft_alias_xxx</code>.</span>
              </div>
              <a href="/cross-query" target="_blank"
                className="inline-flex items-center gap-1 text-[10px] text-[#3b82f6] hover:underline">
                <ExternalLink className="w-3 h-3" /> Explore FDW tables in Cross-Query Builder
              </a>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-[#1e40af]">SQL Query</label>
                  <button type="button" onClick={handleRunPreview}
                    disabled={previewLoading || !canRunPreview}
                    className="flex items-center gap-1 px-2 py-0.5 text-[10px] bg-[#3b82f6] text-white rounded hover:bg-[#2563eb] disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                    {previewLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                    Run Preview
                  </button>
                </div>
                <div className="border border-[#bfdbfe] rounded overflow-hidden" style={{ height: 120 }}>
                  <MonacoEditor
                    height="120px"
                    language="sql"
                    theme="vs"
                    value={crossSql}
                    onChange={(v) => setCrossSql(v ?? '')}
                    options={{
                      minimap: { enabled: false },
                      lineNumbers: 'off',
                      scrollBeyondLastLine: false,
                      wordWrap: 'on',
                      fontSize: 12,
                      tabSize: 2,
                      suggest: { showKeywords: true },
                      quickSuggestions: true,
                      automaticLayout: true,
                    }}
                  />
                </div>
                {detectedParams.length > 0 && (
                  <div className="text-[10px] text-[#1e40af] mt-1 flex flex-wrap gap-1 items-center">
                    <span>Params:</span>
                    {detectedParams.map(p => (
                      <code key={p} className="bg-white text-[#3b82f6] px-1 rounded border border-[#bfdbfe]">
                        {`{{${p}}}`}
                      </code>
                    ))}
                    <span className="text-[#60a5fa]">bound to filters by name</span>
                  </div>
                )}
              </div>

              {SqlPreviewResult({ previewError, previewRows, previewFields })}
              {ColumnPickers({ xColumn, setXColumn, yColumn, setYColumn, groupBy, setGroupBy, previewFields })}
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-[#e8e8e8] p-4 space-y-2">
        <Button onClick={handleSave} className="w-full">Apply Changes</Button>
        <Button onClick={onClose} variant="outline" className="w-full">Cancel</Button>
      </div>
    </div>
  );
}

function SqlPreviewResult({ previewError, previewRows, previewFields }: {
  previewError: string | null;
  previewRows: any[] | null;
  previewFields: { name: string }[];
}) {
  if (previewError) {
    return <div className="text-xs text-[#ef4444] bg-[#fef2f2] border border-[#fca5a5] rounded p-2">{previewError}</div>;
  }
  if (previewRows && previewRows.length > 0) {
    return (
      <div className="overflow-x-auto">
        <div className="text-[10px] text-[#555555] mb-1 font-medium">Preview (first {previewRows.length} rows):</div>
        <table className="w-full text-[10px] border-collapse">
          <thead>
            <tr className="bg-[#f0f0f0]">
              {previewFields.map(f => (
                <th key={f.name} className="px-1.5 py-1 text-left font-medium text-[#555555] border border-[#e8e8e8] truncate max-w-[80px]">{f.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {previewRows.map((row, i) => (
              <tr key={i} className="hover:bg-[#f9f9f9]">
                {previewFields.map(f => (
                  <td key={f.name} className="px-1.5 py-1 border border-[#e8e8e8] truncate max-w-[80px] text-[#333333]">
                    {String(row[f.name] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return null;
}

function ColumnPickers({ xColumn, setXColumn, yColumn, setYColumn, groupBy, setGroupBy, previewFields }: {
  xColumn: string; setXColumn: (v: string) => void;
  yColumn: string; setYColumn: (v: string) => void;
  groupBy: string; setGroupBy: (v: string) => void;
  previewFields: { name: string }[];
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-xs font-medium text-[#555555] mb-1">X-Axis Column</label>
          <input type="text" value={xColumn} onChange={(e) => setXColumn(e.target.value)}
            className="w-full px-2 py-1.5 border border-[#e8e8e8] rounded text-xs focus:outline-none focus:ring-2 focus:ring-[#60a5fa]"
            placeholder="column name" list="preview-col-fields" />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#555555] mb-1">Y-Axis / Value</label>
          <input type="text" value={yColumn} onChange={(e) => setYColumn(e.target.value)}
            className="w-full px-2 py-1.5 border border-[#e8e8e8] rounded text-xs focus:outline-none focus:ring-2 focus:ring-[#60a5fa]"
            placeholder="column name" list="preview-col-fields" />
        </div>
      </div>
      <datalist id="preview-col-fields">
        {previewFields.map(f => <option key={f.name} value={f.name} />)}
      </datalist>
      <div>
        <label className="block text-xs font-medium text-[#555555] mb-1">Group By <span className="text-[#aaaaaa]">(optional)</span></label>
        <input type="text" value={groupBy} onChange={(e) => setGroupBy(e.target.value)}
          className="w-full px-2 py-1.5 border border-[#e8e8e8] rounded text-xs focus:outline-none focus:ring-2 focus:ring-[#60a5fa]"
          placeholder="column name" />
      </div>
    </>
  );
}
