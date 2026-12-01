'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { BookOpen, Plus, Search, Pencil, Trash2, Tag, X, Check, Loader2 } from 'lucide-react';

const DOMAINS = ['Finance', 'HR', 'Operations', 'Marketing', 'Engineering', 'Legal', 'Other'];

const DOMAIN_COLORS: Record<string, string> = {
  Finance: 'bg-green-100 text-green-700',
  HR: 'bg-blue-100 text-blue-700',
  Operations: 'bg-orange-100 text-orange-700',
  Marketing: 'bg-pink-100 text-pink-700',
  Engineering: 'bg-purple-100 text-purple-700',
  Legal: 'bg-red-100 text-red-700',
  Other: 'bg-gray-100 text-gray-700',
};

interface TermFormData {
  name: string;
  definition: string;
  domain: string;
  owner: string;
  tags: string;
  synonyms: string;
  linkedColumns: string;
}

const EMPTY_FORM: TermFormData = { name: '', definition: '', domain: '', owner: '', tags: '', synonyms: '', linkedColumns: '' };

export default function GlossaryPage() {
  const { showToast } = useToast();
  const [searchQ, setSearchQ] = useState('');
  const [domainFilter, setDomainFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TermFormData>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data: terms, mutate } = useSWR(
    ['glossary', searchQ, domainFilter],
    () => api.glossary.list({ q: searchQ || undefined, domain: domainFilter || undefined }),
  );

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEdit = (term: any) => {
    setEditingId(term.id);
    setForm({
      name: term.name,
      definition: term.definition ?? '',
      domain: term.domain ?? '',
      owner: term.owner ?? '',
      tags: (term.tags ?? []).join(', '),
      synonyms: (term.synonyms ?? []).join(', '),
      linkedColumns: (term.linkedColumns ?? [])
        .map((lc: any) => [lc.schema, lc.table, lc.column].filter(Boolean).join('.'))
        .join('\n'),
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        definition: form.definition || undefined,
        domain: form.domain || undefined,
        owner: form.owner || undefined,
        tags: form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
        synonyms: form.synonyms ? form.synonyms.split(',').map((s) => s.trim()).filter(Boolean) : [],
        linkedColumns: form.linkedColumns
          ? form.linkedColumns.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
              const parts = line.split('.');
              return {
                connectionId: '',
                schema: parts.length >= 3 ? parts[0] : '',
                table: parts.length >= 3 ? parts[1] : parts[0] ?? '',
                column: parts.length >= 3 ? parts.slice(2).join('.') : parts[1] ?? '',
              };
            })
          : [],
      };
      if (editingId) {
        await api.glossary.update(editingId, payload);
        showToast('Term updated', 'success');
      } else {
        await api.glossary.create(payload);
        showToast('Term created', 'success');
      }
      setShowModal(false);
      mutate();
    } catch {
      showToast('Failed to save term', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await api.glossary.delete(id);
      showToast('Term deleted', 'success');
      mutate();
    } catch {
      showToast('Failed to delete term', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <PageHeader
        title="Business Glossary"
        subtitle="Define and manage business terms across your organization"
        icon={BookOpen}
        className="mb-6"
        actions={
          <Button onClick={openCreate} size="sm">
            <Plus className="w-4 h-4" />
            Add Term
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex gap-3 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Search terms…"
            className="w-full pl-8 pr-3 py-1.5 text-[13px] border border-[#e0e0e0] rounded-md outline-none focus:border-[#1a1a1a]"
          />
        </div>
        <select
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value)}
          className="text-[13px] border border-[#e0e0e0] rounded-md px-3 py-1.5 outline-none focus:border-[#1a1a1a] bg-white"
        >
          <option value="">All domains</option>
          {DOMAINS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>

      {/* Term cards */}
      {!terms ? (
        <div className="text-center py-16 text-gray-400">
          <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
          Loading…
        </div>
      ) : terms.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <BookOpen className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No terms yet. Add your first business term.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {terms.map((term: any) => (
            <div key={term.id} className="bg-white border border-[#e8e8e8] rounded-xl p-4 hover:border-[#d0d0d0] transition-colors group">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-gray-900">{term.name}</span>
                    {term.domain && (
                      <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${DOMAIN_COLORS[term.domain] ?? 'bg-gray-100 text-gray-700'}`}>
                        {term.domain}
                      </span>
                    )}
                  </div>
                  {term.definition && (
                    <p className="text-sm text-gray-600 leading-relaxed">{term.definition}</p>
                  )}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {term.owner && (
                      <span className="text-[11px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded-full">
                        {term.owner}
                      </span>
                    )}
                    {(term.tags ?? []).map((tag: string) => (
                      <span key={tag} className="text-[11px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                        <Tag className="h-2.5 w-2.5" />{tag}
                      </span>
                    ))}
                    {(term.synonyms ?? []).map((s: string) => (
                      <span key={s} className="text-[11px] bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded-full italic">
                        {s}
                      </span>
                    ))}
                  </div>
                  {(term.linkedColumns ?? []).length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {(term.linkedColumns as any[]).map((lc: any, i: number) => (
                        <span key={i} className="text-[10px] font-mono bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded">
                          {[lc.schema, lc.table, lc.column].filter(Boolean).join('.')}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => openEdit(term)}
                    className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-700"
                    title="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(term.id)}
                    disabled={deletingId === term.id}
                    className="p-1.5 rounded hover:bg-red-50 text-gray-500 hover:text-red-600 disabled:opacity-50"
                    title="Delete"
                  >
                    {deletingId === term.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">{editingId ? 'Edit Term' : 'Add Term'}</h3>
              <button onClick={() => setShowModal(false)} className="p-1 rounded hover:bg-gray-100">
                <X className="h-4 w-4 text-gray-500" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Name *</label>
                <input
                  autoFocus
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full text-sm border border-[#e0e0e0] rounded-lg px-3 py-2 outline-none focus:border-[#1a1a1a]"
                  placeholder="e.g. Gross Revenue"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Definition</label>
                <textarea
                  value={form.definition}
                  onChange={(e) => setForm((f) => ({ ...f, definition: e.target.value }))}
                  rows={3}
                  className="w-full text-sm border border-[#e0e0e0] rounded-lg px-3 py-2 outline-none focus:border-[#1a1a1a] resize-none"
                  placeholder="Clear definition of this term…"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Domain</label>
                  <select
                    value={form.domain}
                    onChange={(e) => setForm((f) => ({ ...f, domain: e.target.value }))}
                    className="w-full text-sm border border-[#e0e0e0] rounded-lg px-3 py-2 outline-none focus:border-[#1a1a1a] bg-white"
                  >
                    <option value="">None</option>
                    {DOMAINS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Owner</label>
                  <input
                    type="text"
                    value={form.owner}
                    onChange={(e) => setForm((f) => ({ ...f, owner: e.target.value }))}
                    className="w-full text-sm border border-[#e0e0e0] rounded-lg px-3 py-2 outline-none focus:border-[#1a1a1a]"
                    placeholder="@person or team"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Tags (comma-separated)</label>
                <input
                  type="text"
                  value={form.tags}
                  onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
                  className="w-full text-sm border border-[#e0e0e0] rounded-lg px-3 py-2 outline-none focus:border-[#1a1a1a]"
                  placeholder="kpi, revenue, quarterly"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Synonyms (comma-separated)</label>
                <input
                  type="text"
                  value={form.synonyms}
                  onChange={(e) => setForm((f) => ({ ...f, synonyms: e.target.value }))}
                  className="w-full text-sm border border-[#e0e0e0] rounded-lg px-3 py-2 outline-none focus:border-[#1a1a1a]"
                  placeholder="Net Revenue, Total Revenue"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Linked columns (one per line: schema.table.column)</label>
                <textarea
                  value={form.linkedColumns}
                  onChange={(e) => setForm((f) => ({ ...f, linkedColumns: e.target.value }))}
                  rows={2}
                  className="w-full text-sm font-mono border border-[#e0e0e0] rounded-lg px-3 py-2 outline-none focus:border-[#1a1a1a] resize-none"
                  placeholder={'public.orders.total_amount\npublic.invoices.amount'}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowModal(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || !form.name.trim()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {editingId ? 'Save Changes' : 'Create Term'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
