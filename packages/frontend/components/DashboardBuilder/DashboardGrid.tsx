'use client';

import { useCallback } from 'react';
import { Responsive as ResponsiveGridLayout, WidthProvider, Layout } from 'react-grid-layout';
import { ChartWidget, DashboardLayout, CrossFilter } from './types';
import { WidgetCard } from './WidgetCard';
import 'react-grid-layout/css/styles.css';

const ResponsiveGrid = WidthProvider(ResponsiveGridLayout);

interface DashboardGridProps {
  widgets: ChartWidget[];
  layout: DashboardLayout[];
  onLayoutChange: (layout: DashboardLayout[]) => void;
  onSelectWidget: (widget: ChartWidget) => void;
  onDeleteWidget: (widgetId: string) => void;
  isPreviewMode: boolean;
  globalFilters?: Record<string, string>;
  crossFilter?: CrossFilter | null;
  onCrossFilter?: (filter: CrossFilter) => void;
}

export function DashboardGrid({
  widgets,
  layout,
  onLayoutChange,
  onSelectWidget,
  onDeleteWidget,
  isPreviewMode,
  globalFilters,
  crossFilter,
  onCrossFilter,
}: DashboardGridProps) {
  const handleLayoutChange = useCallback((_: Layout[], allLayouts: any) => {
    const lgLayout = allLayouts.lg ?? allLayouts[Object.keys(allLayouts)[0]] ?? [];
    const mappedLayout: DashboardLayout[] = lgLayout.map((item: Layout) => ({
      i: item.i,
      x: item.x,
      y: item.y,
      w: item.w,
      h: item.h,
      minW: item.minW,
      minH: item.minH,
      maxW: item.maxW,
      maxH: item.maxH,
      static: item.static,
    }));
    onLayoutChange(mappedLayout);
  }, [onLayoutChange]);

  const breakpoints = { lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 };
  const cols = { lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 };

  const layouts = {
    lg: layout as Layout[],
    md: layout.map(l => ({ ...l, w: Math.min(l.w, 10), x: Math.min(l.x, 10 - Math.min(l.w, 10)) })),
    sm: layout.map(l => ({ ...l, w: Math.min(l.w, 6), x: Math.min(l.x, 6 - Math.min(l.w, 6)) })),
    xs: layout.map(l => ({ ...l, w: 4, x: 0 })),
    xxs: layout.map(l => ({ ...l, w: 2, x: 0 })),
  };

  return (
    <div className="bg-[#fafafa] rounded-xl border border-[#e8e8e8] p-6 min-h-[600px]">
      <ResponsiveGrid
        className="layout"
        layouts={layouts}
        breakpoints={breakpoints}
        cols={cols}
        rowHeight={80}
        isDraggable={!isPreviewMode}
        isResizable={!isPreviewMode}
        onLayoutChange={handleLayoutChange}
        draggableHandle=".drag-handle"
        compactType="vertical"
        preventCollision={false}
        margin={[12, 12]}
      >
        {widgets.map((widget) => (
          <div key={widget.id}>
            <WidgetCard
              widget={widget}
              onSelect={() => onSelectWidget(widget)}
              onDelete={() => onDeleteWidget(widget.id)}
              isPreviewMode={isPreviewMode}
              globalFilters={globalFilters}
              crossFilter={crossFilter}
              onCrossFilter={onCrossFilter}
            />
          </div>
        ))}
      </ResponsiveGrid>

      {!isPreviewMode && widgets.length > 0 && (
        <div className="text-xs text-[#aaaaaa] text-center mt-4">
          Drag charts by their header • Resize from corners • Click ⚙ to configure
        </div>
      )}
    </div>
  );
}
