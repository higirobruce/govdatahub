'use client';

import { useMemo } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { Responsive as ResponsiveGridLayout, WidthProvider } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import { DashboardFilterBar } from '@/components/DashboardBuilder/DashboardFilterBar';
import { SavedQueryWidget } from '@/components/DashboardBuilder/SavedQueryWidget';
import { useDashboardFilters, resolveBindings } from '@/components/DashboardBuilder/useDashboardFilters';
import type { DashboardWidget } from '@/lib/api';

const ResponsiveGrid = WidthProvider(ResponsiveGridLayout);
const BREAKPOINTS = { lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 };
const COLS = { lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 };

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

async function fetchPublicDashboard(token: string) {
  const res = await fetch(`${API_BASE}/public/dashboards/view/${token}`);
  if (!res.ok) throw new Error('Dashboard not found or link expired');
  return res.json();
}

export default function PublicDashboardViewPage() {
  const { token } = useParams<{ token: string }>();
  const searchParams = useSearchParams();
  const isEmbed = searchParams.get('embed') === '1';
  const hideBorder = searchParams.get('bordered') === '0';
  const hideTitle = searchParams.get('titled') === '0';

  const { data: dashboard, error, isLoading } = useSWR(
    token ? ['public-dashboard', token] : null,
    () => fetchPublicDashboard(token),
  );

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#f8f9fa] flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-[#e8e8e8] border-t-[#60a5fa] rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="min-h-screen bg-[#f8f9fa] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="text-4xl">🔗</div>
        <h1 className="text-xl font-semibold text-[#1a1a1a]">Dashboard not found</h1>
        <p className="text-sm text-[#555555] max-w-sm">
          This link may have expired or the dashboard was deleted.
        </p>
      </div>
    );
  }

  return <PublicDashboardView dashboard={dashboard} isEmbed={isEmbed} hideBorder={hideBorder} hideTitle={hideTitle} />;
}

function PublicDashboardView({
  dashboard, isEmbed, hideBorder, hideTitle,
}: {
  dashboard: any; isEmbed: boolean; hideBorder: boolean; hideTitle: boolean;
}) {
  const { values: filterValues, setValue, reset } = useDashboardFilters(dashboard.filters ?? []);
  const lockedFilters: Record<string, string> = dashboard.lockedFilters ?? {};
  const values = { ...filterValues, ...lockedFilters };

  const handleCrossFilter = (filterName: string, value: string) => {
    if (lockedFilters[filterName] !== undefined) return;
    setValue(filterName, (filterValues[filterName] as string) === value ? undefined : value);
  };

  const layout = useMemo(
    () =>
      (dashboard.layout ?? []).length
        ? dashboard.layout
        : (dashboard.widgets ?? []).map((w: DashboardWidget, i: number) => ({ i: w.id, x: 0, y: i * 4, w: 12, h: 4 })),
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
    <div className={isEmbed ? 'bg-[#f8f9fa] p-4' : 'min-h-screen bg-[#f8f9fa]'}>
      {!hideTitle && (
        <div className={`bg-white ${hideBorder ? '' : 'border-b border-[#e8e8e8]'} px-6 py-4`}>
          <h1 className="text-xl font-bold text-[#1a1a1a]">{dashboard.name}</h1>
          {dashboard.description && (
            <p className="text-sm text-[#555555] mt-1">{dashboard.description}</p>
          )}
          {!isEmbed && (
            <p className="text-xs text-[#aaaaaa] mt-1">Shared dashboard · View only</p>
          )}
        </div>
      )}

      <div className="p-6">
        <DashboardFilterBar
          filters={dashboard.filters ?? []}
          values={values}
          onChange={(name, value) => { if (!lockedFilters[name]) setValue(name, value); }}
          onReset={reset}
        />

        {(dashboard.widgets ?? []).length === 0 ? (
          <div className="border border-dashed border-[#e8e8e8] rounded-lg p-10 text-center text-sm text-[#aaaaaa]">
            No widgets on this dashboard
          </div>
        ) : (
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
              const params = resolveBindings(widget.parameterBindings as Record<string, string> | undefined, values);
              return (
                <div key={widget.id} className="rounded-xl border border-[#e8e8e8] bg-white overflow-hidden">
                  <div className="h-full w-full p-3">
                    <SavedQueryWidget
                      widget={widget}
                      parameters={params}
                      onCrossFilter={handleCrossFilter}
                    />
                  </div>
                </div>
              );
            })}
          </ResponsiveGrid>
        )}
      </div>

      {!isEmbed && (
        <div className="text-center py-6 text-xs text-[#aaaaaa]">
          Powered by DataGate
        </div>
      )}
    </div>
  );
}
