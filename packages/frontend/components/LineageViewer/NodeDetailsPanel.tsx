'use client';

import { useState } from 'react';
import { LineageNode, LineageEdge, NodeType } from '@/types/lineage';
import { Button } from '@/components/ui/button';
import { X, Database, Upload, FileText, GitBranch, Link as LinkIcon, Share2, Clock, LayoutDashboard, AlertTriangle, Columns, Loader2, Workflow, BookOpen } from 'lucide-react';
import { api } from '@/lib/api';

interface NodeDetailsPanelProps {
  node: LineageNode | null;
  onClose: () => void;
  allNodes?: LineageNode[];
  allEdges?: LineageEdge[];
}

const NODE_TYPE_LABELS: Record<string, string> = {
  [NodeType.CONNECTION]: 'Connection',
  [NodeType.IMPORT_JOB]: 'Import Job',
  [NodeType.STAGED_DATA]: 'Staged Data',
  [NodeType.TRANSFORMATION]: 'Transformation',
  [NodeType.CROSS_QUERY]: 'Cross Query',
  [NodeType.DATASET_SHARE]: 'Dataset Share',
  [NodeType.DASHBOARD]: 'Dashboard',
  [NodeType.PIPELINE]: 'Pipeline',
  [NodeType.NOTEBOOK]: 'Notebook',
};

const NODE_ICONS: Record<string, any> = {
  [NodeType.CONNECTION]: Database,
  [NodeType.IMPORT_JOB]: Upload,
  [NodeType.STAGED_DATA]: FileText,
  [NodeType.TRANSFORMATION]: GitBranch,
  [NodeType.CROSS_QUERY]: LinkIcon,
  [NodeType.DATASET_SHARE]: Share2,
  [NodeType.DASHBOARD]: LayoutDashboard,
  [NodeType.PIPELINE]: Workflow,
  [NodeType.NOTEBOOK]: BookOpen,
};

export function NodeDetailsPanel({ node, onClose, allNodes = [], allEdges = [] }: NodeDetailsPanelProps) {
  const [columnMappings, setColumnMappings] = useState<{ source: string; target: string }[] | null>(null);
  const [loadingMappings, setLoadingMappings] = useState(false);

  if (!node) return null;

  const Icon = NODE_ICONS[node.type] ?? Database;

  const handleAnalyzeColumns = async () => {
    if (!node.id.startsWith('transformation-')) return;
    const transformationId = node.id.replace('transformation-', '');
    setLoadingMappings(true);
    try {
      const result = await api.lineage.getColumnLineage(transformationId);
      setColumnMappings(result.mappings);
    } catch {
      setColumnMappings([]);
    } finally {
      setLoadingMappings(false);
    }
  };

  // Impact analysis: collect downstream nodes (BFS)
  const downstreamNodes: LineageNode[] = [];
  if (allEdges.length && allNodes.length) {
    const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
    const visited = new Set<string>();
    const queue = [node.id];
    while (queue.length) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      for (const edge of allEdges) {
        if (edge.source === current && !visited.has(edge.target)) {
          queue.push(edge.target);
          const downstream = nodeMap.get(edge.target);
          if (downstream && downstream.id !== node.id) {
            downstreamNodes.push(downstream);
          }
        }
      }
    }
  }

  return (
    <div className="fixed inset-y-0 right-0 w-96 bg-white border-l border-gray-200 shadow-xl overflow-y-auto z-50">
      {/* Header */}
      <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
            <Icon className="w-5 h-5 text-gray-700" />
          </div>
          <div>
            <div className="text-xs text-gray-500">{NODE_TYPE_LABELS[node.type]}</div>
            <div className="font-semibold text-gray-900">{node.label}</div>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Body */}
      <div className="px-6 py-4 space-y-6">
        {/* ID */}
        <div>
          <div className="text-xs font-medium text-gray-500 mb-1">ID</div>
          <div className="text-sm font-mono text-gray-900 break-all">{node.id}</div>
        </div>

        {/* Status */}
        {node.metadata.status && (
          <div>
            <div className="text-xs font-medium text-gray-500 mb-1">Status</div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  node.metadata.status === 'active'
                    ? 'bg-green-100 text-green-800'
                    : node.metadata.status === 'failed'
                    ? 'bg-red-100 text-red-800'
                    : node.metadata.status === 'paused'
                    ? 'bg-yellow-100 text-yellow-800'
                    : 'bg-gray-100 text-gray-800'
                }`}
              >
                {node.metadata.status.charAt(0).toUpperCase() + node.metadata.status.slice(1)}
              </span>
            </div>
          </div>
        )}

        {/* Connection Type */}
        {node.metadata.connectionType && (
          <div>
            <div className="text-xs font-medium text-gray-500 mb-1">Connection Type</div>
            <div className="text-sm text-gray-900 font-mono">{node.metadata.connectionType}</div>
          </div>
        )}

        {/* Source Type */}
        {node.metadata.sourceType && (
          <div>
            <div className="text-xs font-medium text-gray-500 mb-1">Source Type</div>
            <div className="text-sm text-gray-900 font-mono">{node.metadata.sourceType}</div>
          </div>
        )}

        {/* Table Name */}
        {node.metadata.tableName && (
          <div>
            <div className="text-xs font-medium text-gray-500 mb-1">Table Name</div>
            <div className="text-sm text-gray-900 font-mono">{node.metadata.tableName}</div>
          </div>
        )}

        {/* Dataset Type */}
        {node.metadata.datasetType && (
          <div>
            <div className="text-xs font-medium text-gray-500 mb-1">Dataset Type</div>
            <div className="text-sm text-gray-900">{node.metadata.datasetType}</div>
          </div>
        )}

        {/* Row Count */}
        {node.metadata.rowCount !== undefined && (
          <div>
            <div className="text-xs font-medium text-gray-500 mb-1">Row Count</div>
            <div className="text-sm text-gray-900 font-semibold">
              {node.metadata.rowCount.toLocaleString()}
            </div>
          </div>
        )}

        {/* Last Run At */}
        {node.metadata.lastRunAt && (
          <div>
            <div className="text-xs font-medium text-gray-500 mb-1">Last Run</div>
            <div className="flex items-center gap-2 text-sm text-gray-900">
              <Clock className="w-4 h-4 text-gray-400" />
              {new Date(node.metadata.lastRunAt).toLocaleString()}
            </div>
          </div>
        )}

        {/* Created At */}
        <div>
          <div className="text-xs font-medium text-gray-500 mb-1">Created At</div>
          <div className="flex items-center gap-2 text-sm text-gray-900">
            <Clock className="w-4 h-4 text-gray-400" />
            {new Date(node.metadata.createdAt).toLocaleString()}
          </div>
        </div>

        {/* Metadata Section */}
        <div>
          <div className="text-xs font-medium text-gray-500 mb-2">Metadata</div>
          <div className="bg-gray-50 rounded-lg p-3 text-xs font-mono text-gray-700 overflow-auto max-h-48">
            <pre>{JSON.stringify(node.metadata, null, 2)}</pre>
          </div>
        </div>

        {/* Column-level lineage for transformations */}
        {node.type === NodeType.TRANSFORMATION && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500">
                <Columns className="w-3.5 h-3.5 text-purple-500" />
                Column Mapping
              </div>
              <button
                onClick={handleAnalyzeColumns}
                disabled={loadingMappings}
                className="text-[11px] px-2 py-0.5 rounded bg-purple-100 text-purple-700 hover:bg-purple-200 disabled:opacity-50 flex items-center gap-1"
              >
                {loadingMappings ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                Analyze
              </button>
            </div>
            {columnMappings === null && !loadingMappings && (
              <p className="text-xs text-gray-400 italic">Click Analyze to parse column mappings from SQL.</p>
            )}
            {columnMappings && columnMappings.length === 0 && (
              <p className="text-xs text-gray-400 italic">No SELECT...AS mappings found in SQL.</p>
            )}
            {columnMappings && columnMappings.length > 0 && (
              <div className="space-y-1">
                {columnMappings.map((m, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs bg-purple-50 rounded px-2 py-1">
                    <span className="font-mono text-purple-700 truncate max-w-[40%]">{m.source}</span>
                    <span className="text-gray-400">→</span>
                    <span className="font-mono text-purple-900 font-medium truncate">{m.target}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Impact Analysis */}
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500 mb-2">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            Impact Analysis — Downstream
          </div>
          {downstreamNodes.length === 0 ? (
            <p className="text-xs text-gray-400 italic">No downstream dependencies found.</p>
          ) : (
            <div className="space-y-1">
              {downstreamNodes.map((n) => {
                const DIcon = NODE_ICONS[n.type] ?? Database;
                return (
                  <div
                    key={n.id}
                    className="flex items-center gap-2 px-2 py-1.5 bg-amber-50 border border-amber-100 rounded text-xs"
                  >
                    <DIcon className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span className="text-gray-700 truncate">{n.label}</span>
                    <span className="ml-auto text-[10px] text-amber-600 shrink-0">
                      {NODE_TYPE_LABELS[n.type] ?? n.type}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
