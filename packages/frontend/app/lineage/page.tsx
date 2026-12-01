'use client';

import { useState, useMemo } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { LineageGraph, NodeType, LineageNode } from '@/types/lineage';
import { LineageViewer } from '@/components/LineageViewer/LineageViewer';
import { LineageFilters } from '@/components/LineageViewer/LineageFilters';
import { NodeDetailsPanel } from '@/components/LineageViewer/NodeDetailsPanel';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { RefreshCw, Download, Network, Search, X, Image, AlertTriangle } from 'lucide-react';
import { useToast } from '@/components/ui/toast';
import { exportElementAsPng } from '@/lib/export-utils';

const ALL_NODE_TYPES = Object.values(NodeType);

export default function LineagePage() {
  const { showToast } = useToast();
  const [selectedNodeTypes, setSelectedNodeTypes] = useState<NodeType[]>(ALL_NODE_TYPES);
  const [selectedNode, setSelectedNode] = useState<LineageNode | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showStaleOnly, setShowStaleOnly] = useState(false);

  const {
    data: lineageGraph,
    isLoading,
    mutate,
  } = useSWR<LineageGraph>('lineage-graph', () =>
    api.lineage.getGraph({
      nodeTypes: selectedNodeTypes.length > 0 ? selectedNodeTypes : undefined,
    })
  );

  // Filter lineage graph based on selected node types and search query
  const filteredLineageGraph = useMemo(() => {
    if (!lineageGraph) return null;

    let nodes = lineageGraph.nodes.filter((node) =>
      selectedNodeTypes.includes(node.type)
    );

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      nodes = nodes.filter((n) => n.label.toLowerCase().includes(q));
    }

    if (showStaleOnly) {
      nodes = nodes.filter((n) => n.metadata?.freshnessStatus === 'stale');
    }

    const nodeIds = new Set(nodes.map((n) => n.id));
    const edges = lineageGraph.edges.filter(
      (e) => nodeIds.has(e.source) && nodeIds.has(e.target)
    );

    return {
      nodes,
      edges,
      metadata: {
        ...lineageGraph.metadata,
        totalNodes: nodes.length,
        totalEdges: edges.length,
      },
    };
  }, [lineageGraph, selectedNodeTypes, searchQuery, showStaleOnly]);

  const handleRefresh = async () => {
    try {
      await mutate();
      showToast('Data lineage graph has been updated.', 'success');
    } catch (error) {
      showToast('Failed to refresh lineage graph.', 'error');
    }
  };

  const handleExportJson = () => {
    if (!filteredLineageGraph) return;

    const dataStr = JSON.stringify(filteredLineageGraph, null, 2);
    const dataUri = `data:application/json;charset=utf-8,${encodeURIComponent(dataStr)}`;
    const exportFileName = `lineage-graph-${new Date().toISOString()}.json`;

    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileName);
    linkElement.click();

    showToast('Lineage graph exported as JSON.', 'success');
  };

  const handleExportPng = async () => {
    const canvas = document.querySelector('[data-lineage-canvas]') as HTMLElement;
    if (!canvas) { showToast('Canvas not found', 'error'); return; }
    try {
      await exportElementAsPng(canvas, `lineage-${new Date().toISOString()}.png`);
      showToast('Lineage graph exported as PNG.', 'success');
    } catch {
      showToast('Failed to export PNG.', 'error');
    }
  };

  const handleNodeClick = (nodeId: string) => {
    const node = filteredLineageGraph?.nodes.find((n) => n.id === nodeId);
    if (node) {
      setSelectedNode(node);
    }
  };

  return (
    <div className="w-full flex flex-col h-full">
      {/* Header */}
      <div className="px-6">
        <PageHeader
          title="Data Lineage"
          subtitle="Visualize how data flows through your system"
          icon={Network}
          className="mb-4"
          actions={
            <>
              {filteredLineageGraph && (
                <div className="text-sm text-gray-600 flex items-center">
                  <span className="font-semibold">{filteredLineageGraph.nodes.length}</span> nodes,{' '}
                  <span className="font-semibold ml-1">{filteredLineageGraph.edges.length}</span> edges
                </div>
              )}
              <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading}>
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportJson}
                disabled={!filteredLineageGraph || filteredLineageGraph.nodes.length === 0}
              >
                <Download className="w-4 h-4" />
                Export JSON
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportPng}
                disabled={!filteredLineageGraph || filteredLineageGraph.nodes.length === 0}
              >
                <Image className="w-4 h-4" />
                Export PNG
              </Button>
            </>
          }
        />
      </div>

      {/* Search + stale toggle */}
      <div className="px-6 pb-2 flex items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search nodes by name…"
            className="w-full pl-8 pr-7 py-1.5 text-[13px] border border-[#e0e0e0] rounded-md outline-none focus:border-[#1a1a1a] focus:ring-1 focus:ring-[#1a1a1a]"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <button
          onClick={() => setShowStaleOnly(!showStaleOnly)}
          className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border transition-colors ${showStaleOnly ? 'bg-amber-50 border-amber-300 text-amber-700' : 'border-[#e0e0e0] text-gray-600 hover:bg-gray-50'}`}
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Show stale only
        </button>
      </div>

      {/* Filters */}
      <LineageFilters
        selectedNodeTypes={selectedNodeTypes}
        onNodeTypesChange={setSelectedNodeTypes}
      />

      {/* Main Content */}
      <div className="flex-1 relative">
        <LineageViewer
          lineageGraph={filteredLineageGraph}
          loading={isLoading}
          onNodeClick={handleNodeClick}
        />

        {/* Node Details Panel */}
        <NodeDetailsPanel
          node={selectedNode}
          onClose={() => setSelectedNode(null)}
          allNodes={lineageGraph?.nodes}
          allEdges={lineageGraph?.edges}
        />
      </div>
    </div>
  );
}
