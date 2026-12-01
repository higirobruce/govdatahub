'use client';

import { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { DashboardFilterDef } from '@/lib/api';

interface Props {
  filters: DashboardFilterDef[];
  onChange: (filters: DashboardFilterDef[]) => void;
  onClose: () => void;
}

const FILTER_TYPES = ['text', 'number', 'date', 'date_range', 'select', 'multi_select'] as const;

export function DashboardFilterEditor({ filters, onChange, onClose }: Props) {
  const [localFilters, setLocalFilters] = useState<DashboardFilterDef[]>(filters);
  const [nameError, setNameError] = useState<string | null>(null);

  const addFilter = () => {
    setLocalFilters([...localFilters, { name: `filter_${Date.now()}`, type: 'text', label: '' }]);
  };

  const updateFilter = (index: number, patch: Partial<DashboardFilterDef>) => {
    setLocalFilters(localFilters.map((f, i) => i === index ? { ...f, ...patch } : f));
  };

  const removeFilter = (index: number) => {
    setLocalFilters(localFilters.filter((_, i) => i !== index));
  };

  const handleSave = () => {
    const names = localFilters.map(f => f.name);
    const invalid = names.find(n => !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(n));
    if (invalid) {
      setNameError(`Invalid filter name "${invalid}". Use letters, digits and underscores only.`);
      return;
    }
    const dupe = names.find((n, i) => names.indexOf(n) !== i);
    if (dupe) {
      setNameError(`Duplicate filter name "${dupe}".`);
      return;
    }
    onChange(localFilters);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg flex flex-col max-h-[80vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e8e8e8]">
          <h2 className="text-[16px] font-semibold text-[#1a1a1a]">Manage Dashboard Filters</h2>
          <button onClick={onClose} className="p-1 hover:bg-[#f0f0f0] rounded">
            <X className="w-4 h-4 text-[#555555]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {localFilters.length === 0 && (
            <p className="text-sm text-[#aaaaaa] text-center py-6">
              No filters yet. Add a filter to let viewers narrow down the data.
            </p>
          )}

          {localFilters.map((filter, i) => (
            <div key={i} className="border border-[#e8e8e8] rounded-lg p-3 space-y-2 bg-[#fafafa]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#555555]">Filter {i + 1}</span>
                <button onClick={() => removeFilter(i)} className="p-1 hover:bg-[#fee2e2] rounded">
                  <Trash2 className="w-3 h-3 text-[#ef4444]" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-[#555555] mb-1">Name (variable)</label>
                  <input type="text" value={filter.name}
                    onChange={e => updateFilter(i, { name: e.target.value.replace(/\s+/g, '_') })}
                    className="w-full px-2 py-1 border border-[#e8e8e8] rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#60a5fa] font-mono"
                    placeholder="my_filter" />
                </div>
                <div>
                  <label className="block text-xs text-[#555555] mb-1">Type</label>
                  <select value={filter.type} onChange={e => updateFilter(i, { type: e.target.value as any })}
                    className="w-full px-2 py-1 border border-[#e8e8e8] rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#60a5fa] bg-white">
                    {FILTER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#555555] mb-1">Label (shown to viewers)</label>
                <input type="text" value={filter.label ?? ''}
                  onChange={e => updateFilter(i, { label: e.target.value })}
                  className="w-full px-2 py-1 border border-[#e8e8e8] rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#60a5fa]"
                  placeholder={filter.name} />
              </div>

              {(filter.type === 'select' || filter.type === 'multi_select') && (
                <div>
                  <label className="block text-xs text-[#555555] mb-1">Options (comma-separated)</label>
                  <input type="text" value={(filter.options ?? []).join(', ')}
                    onChange={e => updateFilter(i, { options: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
                    className="w-full px-2 py-1 border border-[#e8e8e8] rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#60a5fa]"
                    placeholder="Option A, Option B, Option C" />
                </div>
              )}
            </div>
          ))}

          {nameError && (
            <div className="text-xs text-[#ef4444] bg-[#fef2f2] border border-[#fca5a5] rounded p-2">{nameError}</div>
          )}
        </div>

        <div className="border-t border-[#e8e8e8] p-4 flex items-center gap-2">
          <Button variant="outline" onClick={addFilter} className="gap-2 flex-1">
            <Plus className="w-4 h-4" />
            Add Filter
          </Button>
          <Button onClick={handleSave} className="flex-1">Save Filters</Button>
        </div>
      </div>
    </div>
  );
}
