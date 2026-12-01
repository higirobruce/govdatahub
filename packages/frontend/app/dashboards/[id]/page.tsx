'use client';

import { useMemo, useState, useEffect, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import useSWR from 'swr';
import { Responsive as ResponsiveGridLayout, WidthProvider } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import { api, type DashboardWidget } from '@/lib/api';
import { DashboardFilterBar } from '@/components/DashboardBuilder/DashboardFilterBar';
import {
  useDashboardFilters,
  resolveBindings,
} from '@/components/DashboardBuilder/useDashboardFilters';
import { SavedQueryWidget } from '@/components/DashboardBuilder/SavedQueryWidget';
import { RefreshCw, FileDown } from 'lucide-react';
import { exportDashboardAsPdf } from '@/lib/export-utils';

const ResponsiveGrid = WidthProvider(ResponsiveGridLayout);
const BREAKPOINTS = { lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 };
const COLS = { lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 };

export default function DashboardViewPage() {
  const { id } = useParams<{ id: string }>();

  const { data: dashboard, error, isLoading } = useSWR(
    id ? ['dashboard', id] : null,
    () => api.dashboards.get(id),
  );

  if (isLoading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">Loading dashboard…</div>
    );
  }
  if (error) {
    return (
      <div className="p-6 text-sm text-destructive">
        Failed to load dashboard: {(error as Error).message}
      </div>
    );
  }
  if (!dashboard) {
    return null;
  }

  return <DashboardView dashboard={dashboard} />;
}

function DashboardView({
  dashboard,
}: {
  dashboard: NonNullable<ReturnType<typeof useSWR>['data']> | any;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const { values, setValue, reset } = useDashboardFilters(dashboard.filters);
  const [refreshTick, setRefreshTick] = useState(0);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);

  useEffect(() => {
    const intervalSeconds = dashboard.refreshIntervalSeconds;
    if (!intervalSeconds || intervalSeconds <= 0) return;
    const id = setInterval(() => {
      setRefreshTick(t => t + 1);
      setLastRefreshedAt(new Date());
    }, intervalSeconds * 1000);
    return () => clearInterval(id);
  }, [dashboard.refreshIntervalSeconds]);

  const handleCrossFilter = (filterName: string, value: string) => {
    const current = values[filterName];
    if (current === value) {
      setValue(filterName, undefined);
    } else {
      setValue(filterName, value);
    }
  };

  const layout = useMemo(
    () =>
      (dashboard.layout ?? []).length
        ? dashboard.layout
        : (dashboard.widgets ?? []).map((w: DashboardWidget, i: number) => ({
            i: w.id,
            x: 0,
            y: i * 4,
            w: 12,
            h: 4,
          })),
    [dashboard.layout, dashboard.widgets],
  );

  const layouts = useMemo(() => ({
    lg: layout,
    md: layout.map((l: any) => ({ ...l, w: Math.min(l.w, 10), x: Math.min(l.x, 10 - Math.min(l.w, 10)) })),
    sm: layout.map((l: any) => ({ ...l, w: Math.min(l.w, 6), x: Math.min(l.x, 6 - Math.min(l.w, 6)) })),
    xs: layout.map((l: any) => ({ ...l, w: 4, x: 0 })),
    xxs: layout.map((l: any) => ({ ...l, w: 2, x: 0 })),
  }), [layout]);

  return (
    <div className="p-6">
      <Link
        href="/dashboards"
        className="inline-block mb-3 text-xs text-muted-foreground underline underline-offset-2"
      >
        ← All dashboards
      </Link>
      <header className="mb-4 flex items-baseline justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{dashboard.name}</h1>
          {dashboard.description && (
            <p className="text-sm text-muted-foreground mt-1">
              {dashboard.description}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground">
          <span>{dashboard.widgets?.length ?? 0} widgets · {dashboard.filters?.length ?? 0} filters</span>
          <button
            onClick={() => gridRef.current && exportDashboardAsPdf(gridRef.current, `${dashboard.name}.pdf`)}
            className="flex items-center gap-1 px-2 py-1 rounded border border-[#e8e8e8] hover:bg-[#f5f5f5] transition-colors text-[#555555]"
            title="Export as PDF"
          >
            <FileDown className="w-3 h-3" />
            PDF
          </button>
          {dashboard.refreshIntervalSeconds > 0 && (
            <span className="flex items-center gap-1 text-blue-500">
              <RefreshCw className="w-3 h-3 animate-spin" style={{ animationDuration: `${dashboard.refreshIntervalSeconds}s` }} />
              every {dashboard.refreshIntervalSeconds}s
              {lastRefreshedAt && (
                <span className="text-muted-foreground">· last {lastRefreshedAt.toLocaleTimeString()}</span>
              )}
            </span>
          )}
        </div>
      </header>

      <DashboardFilterBar
        filters={dashboard.filters ?? []}
        values={values}
        onChange={setValue}
        onReset={reset}
      />

      {(dashboard.widgets ?? []).length === 0 ? (
        <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">
          No widgets on this dashboard yet
        </div>
      ) : (
        <div ref={gridRef}>
        <ResponsiveGrid
          className="layout"
          layouts={layouts}
          breakpoints={BREAKPOINTS}
          cols={COLS}
          rowHeight={80}
          isDraggable={false}
          isResizable={false}
          margin={[12, 12]}
        >
          {(dashboard.widgets ?? []).map((widget: DashboardWidget) => {
            const hasDataSource = !!(widget as any).dataSource;
            const params = hasDataSource
              ? (values as Record<string, unknown>)
              : resolveBindings(widget.parameterBindings, values);
            return (
              <div
                key={widget.id}
                className="rounded-md border bg-card overflow-hidden"
              >
                <div className="h-full w-full p-3">
                  <SavedQueryWidget
                    widget={widget}
                    parameters={params}
                    refreshTick={refreshTick}
                    onCrossFilter={handleCrossFilter}
                  />
                </div>
              </div>
            );
          })}
        </ResponsiveGrid>
        </div>
      )}
    </div>
  );
}
