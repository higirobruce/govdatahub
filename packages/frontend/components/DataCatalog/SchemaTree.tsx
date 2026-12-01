'use client';

import { useState, useEffect } from 'react';
import useSWR from 'swr';
import { api, SuggestedCheck } from '@/lib/api';
import { SchemaInfo, TableInfo, ColumnInfo } from '@/types';
import { TableProfilePanel } from '@/components/quality/TableProfilePanel';
import { useToast } from '@/components/ui/toast';
import { BarChart2, Loader2, Sparkles, Pencil, Check, X, Tag } from 'lucide-react';

interface SchemaTreeProps {
  connectionId: string;
  onQueryTable: (table: string, schema?: string) => void;
}

export default function SchemaTree({
  connectionId,
  onQueryTable,
}: SchemaTreeProps) {
  const [expandedSchemas, setExpandedSchemas] = useState<Set<string>>(
    new Set()
  );
  const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set());
  const [selectedSchema, setSelectedSchema] = useState<string | null>(null);

  const { data: schemas, error: schemasError } = useSWR<SchemaInfo[]>(
    connectionId ? `/connections/${connectionId}/schemas` : null,
    () => api.schema.getSchemas(connectionId)
  );

  const { data: tables, error: tablesError } = useSWR<TableInfo[]>(
    selectedSchema ? `/connections/${connectionId}/tables/${selectedSchema}` : null,
    () => api.schema.getTables(connectionId, selectedSchema || undefined)
  );

  const toggleSchema = (schemaName: string) => {
    const newExpanded = new Set(expandedSchemas);
    if (newExpanded.has(schemaName)) {
      newExpanded.delete(schemaName);
    } else {
      newExpanded.add(schemaName);
    }
    setExpandedSchemas(newExpanded);
    setSelectedSchema(schemaName);
  };

  if (schemasError) {
    return <div className="text-red-600 text-sm">Failed to load schemas</div>;
  }

  if (!schemas) {
    return <div className="text-gray-500 text-sm">Loading schemas...</div>;
  }

  return (
    <div className="space-y-2">
      {schemas.map((schema) => (
        <SchemaNode
          key={schema.name}
          schema={schema}
          connectionId={connectionId}
          isExpanded={expandedSchemas.has(schema.name)}
          onToggle={() => toggleSchema(schema.name)}
          tables={selectedSchema === schema.name ? tables : undefined}
          expandedTables={expandedTables}
          setExpandedTables={setExpandedTables}
          onQueryTable={onQueryTable}
        />
      ))}
    </div>
  );
}

interface SchemaNodeProps {
  schema: SchemaInfo;
  connectionId: string;
  isExpanded: boolean;
  onToggle: () => void;
  tables?: TableInfo[];
  expandedTables: Set<string>;
  setExpandedTables: (tables: Set<string>) => void;
  onQueryTable: (table: string, schema?: string) => void;
}

function SchemaNode({
  schema,
  connectionId,
  isExpanded,
  onToggle,
  tables,
  expandedTables,
  setExpandedTables,
  onQueryTable,
}: SchemaNodeProps) {
  return (
    <div>
      <div
        className="flex items-center space-x-2 p-2 hover:bg-gray-50 rounded cursor-pointer"
        onClick={onToggle}
      >
        <span className="text-gray-400">
          {isExpanded ? '▼' : '▶'}
        </span>
        <svg
          className="h-5 w-5 text-blue-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
          />
        </svg>
        <span className="font-medium text-gray-900">{schema.name}</span>
      </div>

      {isExpanded && (
        <div className="ml-6 mt-1">
          {!tables && <div className="text-gray-500 text-sm p-2">Loading tables...</div>}
          {tables && tables.length === 0 && (
            <div className="text-gray-500 text-sm p-2">No tables found</div>
          )}
          {tables && tables.map((table) => (
            <TableNode
              key={`${table.schema}.${table.name}`}
              table={table}
              connectionId={connectionId}
              isExpanded={expandedTables.has(`${table.schema}.${table.name}`)}
              onToggle={() => {
                const key = `${table.schema}.${table.name}`;
                const newExpanded = new Set(expandedTables);
                if (newExpanded.has(key)) {
                  newExpanded.delete(key);
                } else {
                  newExpanded.add(key);
                }
                setExpandedTables(newExpanded);
              }}
              onQueryTable={onQueryTable}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface TableNodeProps {
  table: TableInfo;
  connectionId: string;
  isExpanded: boolean;
  onToggle: () => void;
  onQueryTable: (table: string, schema?: string) => void;
}

function TableNode({
  table,
  connectionId,
  isExpanded,
  onToggle,
  onQueryTable,
}: TableNodeProps) {
  const [profileData, setProfileData] = useState<any>(null);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestedCheck[] | null>(null);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [addingIndex, setAddingIndex] = useState<number | null>(null);
  const [columnMetaMap, setColumnMetaMap] = useState<Record<string, any>>({});
  const [editingColumn, setEditingColumn] = useState<string | null>(null);
  const [metaDraft, setMetaDraft] = useState({ description: '', tags: '', owner: '' });
  const [savingMeta, setSavingMeta] = useState(false);
  const [tableMeta, setTableMeta] = useState<any>(null);
  const [editingTableMeta, setEditingTableMeta] = useState(false);
  const [tableMetaDraft, setTableMetaDraft] = useState({ description: '', tags: '', owner: '', classification: '' });
  const [savingTableMeta, setSavingTableMeta] = useState(false);
  const { showToast } = useToast();

  const handleProfile = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsProfileLoading(true);
    setProfileData(null);
    setSuggestions(null);
    try {
      const result = await api.dataQuality.profileTable({
        connectionId,
        schemaName: table.schema,
        tableName: table.name,
      });
      setProfileData(result);
    } catch {
      setProfileData({ status: 'error', errorMessage: 'Profiling failed', columnProfiles: [] });
    } finally {
      setIsProfileLoading(false);
    }
  };

  const handleSuggestChecks = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsSuggesting(true);
    setSuggestions(null);
    try {
      const result = await api.dataQuality.suggestChecks({
        connectionId,
        schemaName: table.schema,
        tableName: table.name,
      });
      setSuggestions(result);
    } catch (err: any) {
      showToast(err.message || 'Failed to suggest checks', 'error');
    } finally {
      setIsSuggesting(false);
    }
  };

  const handleAddSuggestion = async (suggestion: SuggestedCheck, idx: number) => {
    setAddingIndex(idx);
    try {
      await api.dataQuality.createCheck({
        connectionId,
        schemaName: table.schema,
        tableName: table.name,
        columnName: suggestion.columnName,
        name: `${table.name} — ${suggestion.checkType}${suggestion.columnName ? ` (${suggestion.columnName})` : ''}`,
        checkType: suggestion.checkType,
        config: suggestion.config,
      });
      showToast('Quality check added', 'success');
      setSuggestions((prev) => (prev ? prev.filter((_, i) => i !== idx) : prev));
    } catch (err: any) {
      showToast(err.message || 'Failed to add check', 'error');
    } finally {
      setAddingIndex(null);
    }
  };

  const { data: columns } = useSWR<ColumnInfo[]>(
    isExpanded ? `/connections/${connectionId}/tables/${table.name}/columns` : null,
    () => api.schema.getColumns(connectionId, table.name, table.schema)
  );

  useEffect(() => {
    if (!columns?.length) return;
    api.columnMetadata
      .listForTable(connectionId, table.schema, table.name)
      .then((list) => {
        const map: Record<string, any> = {};
        for (const item of list) map[item.columnName] = item;
        setColumnMetaMap(map);
      })
      .catch(() => {});
  }, [columns, connectionId, table.schema, table.name]);

  useEffect(() => {
    api.tableMetadata
      .get(connectionId, table.schema, table.name)
      .then((meta) => setTableMeta(meta))
      .catch(() => {});
  }, [connectionId, table.schema, table.name]);

  const openTableMetaEditor = () => {
    setTableMetaDraft({
      description: tableMeta?.description ?? '',
      tags: (tableMeta?.tags ?? []).join(', '),
      owner: tableMeta?.owner ?? '',
      classification: tableMeta?.classification ?? '',
    });
    setEditingTableMeta(true);
  };

  const saveTableMeta = async () => {
    setSavingTableMeta(true);
    try {
      const saved = await api.tableMetadata.upsert(connectionId, table.schema, table.name, {
        description: tableMetaDraft.description || undefined,
        tags: tableMetaDraft.tags ? tableMetaDraft.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
        owner: tableMetaDraft.owner || undefined,
        classification: tableMetaDraft.classification || undefined,
      });
      setTableMeta(saved);
      setEditingTableMeta(false);
      showToast('Table metadata saved', 'success');
    } catch {
      showToast('Failed to save table metadata', 'error');
    } finally {
      setSavingTableMeta(false);
    }
  };

  const openMetaEditor = (columnName: string) => {
    const existing = columnMetaMap[columnName];
    setMetaDraft({
      description: existing?.description ?? '',
      tags: (existing?.tags ?? []).join(', '),
      owner: existing?.owner ?? '',
    });
    setEditingColumn(columnName);
  };

  const saveMeta = async () => {
    if (!editingColumn) return;
    setSavingMeta(true);
    try {
      const saved = await api.columnMetadata.upsert(
        connectionId,
        table.schema,
        table.name,
        editingColumn,
        {
          description: metaDraft.description || undefined,
          tags: metaDraft.tags
            ? metaDraft.tags.split(',').map((t) => t.trim()).filter(Boolean)
            : [],
          owner: metaDraft.owner || undefined,
        },
      );
      setColumnMetaMap((prev) => ({ ...prev, [editingColumn]: saved }));
      setEditingColumn(null);
      showToast('Column metadata saved', 'success');
    } catch {
      showToast('Failed to save metadata', 'error');
    } finally {
      setSavingMeta(false);
    }
  };

  // Helper to determine if a column name needs quoting (has uppercase, special chars, or is a reserved word)
  const needsQuoting = (columnName: string): boolean => {
    // Check if contains uppercase letters
    if (columnName !== columnName.toLowerCase()) {
      return true;
    }
    // Check if contains special characters (anything other than lowercase letters, numbers, underscore)
    if (!/^[a-z0-9_]+$/.test(columnName)) {
      return true;
    }
    return false;
  };

  const formatColumnName = (columnName: string): string => {
    return needsQuoting(columnName) ? `"${columnName}"` : columnName;
  };

  return (
    <div className="my-1">
      <div className="flex items-center justify-between group p-2 hover:bg-gray-50 rounded">
        <div
          className="flex items-center space-x-2 flex-1 cursor-pointer"
          onClick={onToggle}
        >
          <span className="text-gray-400">
            {isExpanded ? '▼' : '▶'}
          </span>
          <svg
            className="h-4 w-4 text-gray-600"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
            />
          </svg>
          <span className="text-sm text-gray-700">{table.name}</span>
          <span className="text-xs text-gray-400">({table.type})</span>
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onQueryTable(table.name, table.schema);
            }}
            className="text-xs px-2 py-1 text-[#1a1a1a] hover:text-[#2a2a2a]"
          >
            Query
          </button>
          <button
            onClick={handleProfile}
            disabled={isProfileLoading}
            className="text-xs px-2 py-1 text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5"
            title="Profile table columns"
          >
            {isProfileLoading
              ? <Loader2 className="h-3 w-3 animate-spin" />
              : <BarChart2 className="h-3 w-3" />}
            Profile
          </button>
          <button
            onClick={handleSuggestChecks}
            disabled={isSuggesting || !profileData || profileData.status !== 'success'}
            className="text-xs px-2 py-1 text-purple-600 hover:text-purple-800 flex items-center gap-0.5 disabled:opacity-40 disabled:cursor-not-allowed"
            title={profileData?.status === 'success' ? 'Suggest quality checks with AI' : 'Profile the table first'}
          >
            {isSuggesting
              ? <Loader2 className="h-3 w-3 animate-spin" />
              : <Sparkles className="h-3 w-3" />}
            Suggest checks
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); openTableMetaEditor(); }}
            className="text-xs px-1.5 py-1 text-teal-600 hover:text-teal-800 flex items-center gap-0.5"
            title="Edit table metadata"
          >
            <Pencil className="h-3 w-3" />
            Docs
          </button>
        </div>
      </div>

      {/* Table metadata display */}
      {!editingTableMeta && tableMeta && (tableMeta.description || tableMeta.tags?.length || tableMeta.owner || tableMeta.classification) && (
        <div className="ml-6 mt-0.5 mb-1 px-2 py-1 bg-teal-50/60 border border-teal-100 rounded text-[10px] space-y-0.5">
          {tableMeta.description && <p className="text-[#555555]">{tableMeta.description}</p>}
          <div className="flex flex-wrap gap-1">
            {tableMeta.classification && (
              <span className="px-1.5 py-0.5 bg-teal-100 text-teal-700 rounded-full">{tableMeta.classification}</span>
            )}
            {tableMeta.owner && (
              <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded-full">{tableMeta.owner}</span>
            )}
            {(tableMeta.tags ?? []).map((tag: string) => (
              <span key={tag} className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded-full flex items-center gap-0.5">
                <Tag className="h-2 w-2" />{tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Table metadata editor */}
      {editingTableMeta && (
        <div className="ml-6 mt-1 mb-1 p-2 bg-white border border-teal-200 rounded shadow-sm space-y-1.5" onClick={(e) => e.stopPropagation()}>
          <p className="text-[10px] font-semibold text-teal-700 mb-1">Edit table metadata</p>
          <input
            autoFocus
            type="text"
            placeholder="Description…"
            value={tableMetaDraft.description}
            onChange={(e) => setTableMetaDraft((d) => ({ ...d, description: e.target.value }))}
            className="w-full text-[11px] border border-[#e0e0e0] rounded px-2 py-1 outline-none focus:border-teal-400"
          />
          <input
            type="text"
            placeholder="Tags (comma-separated)"
            value={tableMetaDraft.tags}
            onChange={(e) => setTableMetaDraft((d) => ({ ...d, tags: e.target.value }))}
            className="w-full text-[11px] border border-[#e0e0e0] rounded px-2 py-1 outline-none focus:border-teal-400"
          />
          <input
            type="text"
            placeholder="Owner"
            value={tableMetaDraft.owner}
            onChange={(e) => setTableMetaDraft((d) => ({ ...d, owner: e.target.value }))}
            className="w-full text-[11px] border border-[#e0e0e0] rounded px-2 py-1 outline-none focus:border-teal-400"
          />
          <select
            value={tableMetaDraft.classification}
            onChange={(e) => setTableMetaDraft((d) => ({ ...d, classification: e.target.value }))}
            className="w-full text-[11px] border border-[#e0e0e0] rounded px-2 py-1 outline-none focus:border-teal-400 bg-white"
          >
            <option value="">Classification…</option>
            <option value="Public">Public</option>
            <option value="Internal">Internal</option>
            <option value="Confidential">Confidential</option>
            <option value="Restricted">Restricted</option>
          </select>
          <div className="flex gap-1 justify-end">
            <button
              onClick={() => setEditingTableMeta(false)}
              className="text-[10px] px-2 py-0.5 rounded border border-[#e0e0e0] text-[#777] hover:bg-gray-50 flex items-center gap-0.5"
            >
              <X className="h-2.5 w-2.5" /> Cancel
            </button>
            <button
              onClick={saveTableMeta}
              disabled={savingTableMeta}
              className="text-[10px] px-2 py-0.5 rounded bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 flex items-center gap-0.5"
            >
              {savingTableMeta ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Check className="h-2.5 w-2.5" />}
              Save
            </button>
          </div>
        </div>
      )}

      {(isProfileLoading || profileData) && (
        <div className="ml-6 mt-1">
          <TableProfilePanel profile={profileData} isLoading={isProfileLoading} />
        </div>
      )}

      {isSuggesting && (
        <div className="ml-6 mt-1 flex items-center gap-2 text-xs text-[#aaaaaa] py-2 px-3 bg-[#fafafa] rounded-lg border border-[#f0f0f0]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Suggesting checks…
        </div>
      )}

      {!isSuggesting && suggestions && (
        <div className="ml-6 mt-2 rounded-lg border border-purple-200 bg-purple-50/40 p-3 space-y-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-semibold text-purple-700 flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              Suggested checks
            </span>
            <button
              onClick={() => setSuggestions(null)}
              className="text-[10px] text-purple-700 underline underline-offset-2"
            >
              Dismiss
            </button>
          </div>
          {suggestions.length === 0 ? (
            <p className="text-xs text-[#aaaaaa]">No suggestions — the AI didn&apos;t find anything to flag.</p>
          ) : (
            suggestions.map((suggestion, idx) => (
              <div
                key={idx}
                className="bg-white rounded-md border border-[#f0f0f0] p-2.5 flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 font-medium">
                      {suggestion.checkType}
                    </span>
                    {suggestion.columnName && (
                      <span className="text-[10px] font-mono text-[#aaaaaa]">{suggestion.columnName}</span>
                    )}
                  </div>
                  <p className="text-xs text-[#555555]">{suggestion.rationale}</p>
                </div>
                <button
                  onClick={() => handleAddSuggestion(suggestion, idx)}
                  disabled={addingIndex === idx}
                  className="shrink-0 text-xs px-2 py-1 rounded bg-[#1a1a1a] text-white hover:bg-[#2a2a2a] disabled:opacity-50"
                >
                  {addingIndex === idx ? 'Adding…' : 'Add'}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {isExpanded && (
        <div className="ml-6 mt-1">
          {!columns && <div className="text-gray-500 text-xs p-2">Loading columns...</div>}
          {columns && columns.length === 0 && (
            <div className="text-gray-500 text-xs p-2">No columns found</div>
          )}
          {columns && columns.map((column) => {
            const requiresQuoting = needsQuoting(column.name);
            const displayName = formatColumnName(column.name);
            const meta = columnMetaMap[column.name];
            const isEditing = editingColumn === column.name;

            return (
              <div key={column.name} className="rounded mb-0.5">
                <div
                  className="flex items-center space-x-2 p-2 hover:bg-gray-50 rounded text-xs group/col"
                  title={requiresQuoting ? `Use in SQL as: ${displayName}` : undefined}
                >
                  <svg
                    className={`h-3 w-3 shrink-0 ${column.isPrimaryKey ? 'text-yellow-500' : 'text-gray-400'}`}
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    {column.isPrimaryKey ? (
                      <path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6z" />
                    ) : (
                      <circle cx="10" cy="10" r="3" />
                    )}
                  </svg>
                  <span className={`font-mono ${requiresQuoting ? 'text-blue-700' : 'text-gray-700'}`}>
                    {displayName}
                  </span>
                  {requiresQuoting && (
                    <span className="text-[10px] text-blue-600 bg-blue-50 px-1 rounded">quote</span>
                  )}
                  <span className="text-gray-500 flex-1">
                    {column.type}
                    {!column.nullable && <span className="text-red-600 ml-1">*</span>}
                  </span>
                  <button
                    onClick={(e) => { e.stopPropagation(); openMetaEditor(column.name); }}
                    className="opacity-0 group-hover/col:opacity-100 text-indigo-500 hover:text-indigo-700 p-0.5 rounded"
                    title="Edit column metadata"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                </div>

                {/* Inline metadata display */}
                {!isEditing && meta && (meta.description || meta.tags?.length || meta.owner) && (
                  <div className="ml-5 mb-1 px-2 py-1 bg-indigo-50/60 rounded text-[10px] space-y-0.5">
                    {meta.description && (
                      <p className="text-[#555555]">{meta.description}</p>
                    )}
                    <div className="flex flex-wrap gap-1">
                      {meta.owner && (
                        <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded-full">
                          {meta.owner}
                        </span>
                      )}
                      {(meta.tags ?? []).map((tag: string) => (
                        <span key={tag} className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded-full flex items-center gap-0.5">
                          <Tag className="h-2 w-2" />{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Inline metadata editor */}
                {isEditing && (
                  <div
                    className="ml-5 mb-1 p-2 bg-white border border-indigo-200 rounded shadow-sm space-y-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      autoFocus
                      type="text"
                      placeholder="Description…"
                      value={metaDraft.description}
                      onChange={(e) => setMetaDraft((d) => ({ ...d, description: e.target.value }))}
                      className="w-full text-[11px] border border-[#e0e0e0] rounded px-2 py-1 outline-none focus:border-indigo-400"
                    />
                    <input
                      type="text"
                      placeholder="Tags (comma-separated)"
                      value={metaDraft.tags}
                      onChange={(e) => setMetaDraft((d) => ({ ...d, tags: e.target.value }))}
                      className="w-full text-[11px] border border-[#e0e0e0] rounded px-2 py-1 outline-none focus:border-indigo-400"
                    />
                    <input
                      type="text"
                      placeholder="Owner"
                      value={metaDraft.owner}
                      onChange={(e) => setMetaDraft((d) => ({ ...d, owner: e.target.value }))}
                      className="w-full text-[11px] border border-[#e0e0e0] rounded px-2 py-1 outline-none focus:border-indigo-400"
                    />
                    <div className="flex gap-1 justify-end">
                      <button
                        onClick={() => setEditingColumn(null)}
                        className="text-[10px] px-2 py-0.5 rounded border border-[#e0e0e0] text-[#777] hover:bg-gray-50 flex items-center gap-0.5"
                      >
                        <X className="h-2.5 w-2.5" /> Cancel
                      </button>
                      <button
                        onClick={saveMeta}
                        disabled={savingMeta}
                        className="text-[10px] px-2 py-0.5 rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-0.5"
                      >
                        {savingMeta ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : <Check className="h-2.5 w-2.5" />}
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
