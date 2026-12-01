'use client';

import { useState, useEffect } from 'react';
import useSWR, { mutate } from 'swr';
import { Button } from '@/components/ui/button';
import { X, Link as LinkIcon, Copy, Check, Code2, Trash2, Eye, EyeOff, Lock } from 'lucide-react';
import { Dashboard } from './types';
import { useToast } from '@/components/ui/toast';
import { api, type DashboardFilterDef } from '@/lib/api';

interface ShareDashboardModalProps {
  dashboard: Dashboard;
  dashboardId?: string;
  dashboardFilters?: DashboardFilterDef[];
  onClose: () => void;
}

type Tab = 'link' | 'embed' | 'tokens';

export function ShareDashboardModal({
  dashboard,
  dashboardId,
  dashboardFilters = [],
  onClose,
}: ShareDashboardModalProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<Tab>('link');
  const [copied, setCopied] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [shareData, setShareData] = useState<{
    shareUrl: string;
    embedCode: string;
    expiresAt: string;
    tokenId: string;
  } | null>(null);
  const [tokenLabel, setTokenLabel] = useState('');
  const [expiresInDays, setExpiresInDays] = useState(30);

  // Embed-specific filter visibility config
  const [filterVisibility, setFilterVisibility] = useState<Record<string, 'hidden' | 'exposed' | 'locked'>>(() =>
    Object.fromEntries(dashboardFilters.map((f) => [f.name, 'exposed'])),
  );
  const [lockedValues, setLockedValues] = useState<Record<string, string>>({});

  const tokenListKey = dashboardId ? `share-tokens-${dashboardId}` : null;
  const { data: tokens, mutate: refreshTokens } = useSWR<any[]>(
    tokenListKey,
    () => api.dashboards.listShareTokens(dashboardId!),
    { revalidateOnFocus: false },
  );

  const copy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      showToast('Failed to copy', 'error');
    }
  };

  const handleGenerate = async () => {
    if (!dashboardId) return;
    setIsGenerating(true);
    try {
      const lockedFilters: Record<string, string> = {};
      const exposedFilters: string[] = [];
      for (const f of dashboardFilters) {
        const vis = filterVisibility[f.name] ?? 'exposed';
        if (vis === 'locked') lockedFilters[f.name] = lockedValues[f.name] ?? '';
        else if (vis === 'exposed') exposedFilters.push(f.name);
      }
      const result = await api.dashboards.share(dashboardId, {
        label: tokenLabel || undefined,
        lockedFilters: Object.keys(lockedFilters).length > 0 ? lockedFilters : undefined,
        exposedFilters: exposedFilters.length < dashboardFilters.length ? exposedFilters : undefined,
        expiresInDays,
      });
      setShareData({
        shareUrl: result.shareUrl,
        embedCode: result.embedCode,
        expiresAt: result.expiresAt,
        tokenId: result.tokenId,
      });
      await refreshTokens();
    } catch {
      showToast('Failed to generate share token', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRevoke = async (tokenId: string) => {
    if (!dashboardId) return;
    try {
      await api.dashboards.revokeShareToken(dashboardId, tokenId);
      showToast('Token revoked', 'success');
      await refreshTokens();
    } catch {
      showToast('Failed to revoke token', 'error');
    }
  };

  const tabClass = (t: Tab) =>
    `flex-1 py-2 px-3 rounded-lg border-2 text-sm font-medium transition-colors ${
      tab === t
        ? 'border-[#60a5fa] bg-[#eff6ff] text-[#1a1a1a]'
        : 'border-[#e8e8e8] text-[#555555] hover:border-[#d0d0d0]'
    }`;

  return (
    <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-lg max-w-2xl w-full max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e8e8e8]">
          <div>
            <h2 className="text-[18px] font-semibold text-[#1a1a1a]">Share Dashboard</h2>
            <p className="text-sm text-[#aaaaaa]">{dashboard.name}</p>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-[#f0f0f0] rounded-md transition-colors">
            <X className="w-5 h-5 text-[#555555]" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* Tabs */}
          <div className="flex gap-2">
            <button onClick={() => setTab('link')} className={tabClass('link')}>
              <LinkIcon className="w-4 h-4 mx-auto mb-1" />
              Share Link
            </button>
            <button onClick={() => setTab('embed')} className={tabClass('embed')}>
              <Code2 className="w-4 h-4 mx-auto mb-1" />
              Embed
            </button>
            <button onClick={() => setTab('tokens')} className={tabClass('tokens')}>
              <Lock className="w-4 h-4 mx-auto mb-1" />
              Manage Tokens
              {tokens && tokens.length > 0 && (
                <span className="ml-1 bg-[#60a5fa] text-white text-xs rounded-full px-1.5">{tokens.length}</span>
              )}
            </button>
          </div>

          {!dashboardId && (
            <p className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-md px-4 py-3">
              Save the dashboard first to generate a shareable link.
            </p>
          )}

          {/* Share Link tab */}
          {tab === 'link' && dashboardId && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-[#555555] mb-1 block">Label (optional)</label>
                  <input
                    type="text"
                    value={tokenLabel}
                    onChange={(e) => setTokenLabel(e.target.value)}
                    placeholder="e.g. Marketing team"
                    className="w-full px-3 py-2 border border-[#e8e8e8] rounded-md text-[13px] focus:outline-none focus:ring-1 focus:ring-[#60a5fa]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#555555] mb-1 block">Expires in</label>
                  <select
                    value={expiresInDays}
                    onChange={(e) => setExpiresInDays(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-[#e8e8e8] rounded-md text-[13px] bg-white focus:outline-none focus:ring-1 focus:ring-[#60a5fa]"
                  >
                    <option value={7}>7 days</option>
                    <option value={30}>30 days</option>
                    <option value={90}>90 days</option>
                    <option value={365}>1 year</option>
                  </select>
                </div>
              </div>

              {!shareData ? (
                <Button onClick={handleGenerate} disabled={isGenerating} className="gap-2">
                  <LinkIcon className="w-4 h-4" />
                  {isGenerating ? 'Generating…' : 'Generate Link'}
                </Button>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={shareData.shareUrl}
                      readOnly
                      className="flex-1 px-3 py-2 border border-[#e8e8e8] rounded-md text-[13px] bg-[#fafafa] font-mono"
                    />
                    <Button onClick={() => copy(shareData.shareUrl, 'link')} size="sm" className="gap-1">
                      {copied === 'link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copied === 'link' ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <p className="text-xs text-[#aaaaaa]">
                    Expires {new Date(shareData.expiresAt).toLocaleDateString()} · Token ID: {shareData.tokenId.slice(0, 8)}…
                  </p>
                  <Button
                    onClick={() => { setShareData(null); setTokenLabel(''); }}
                    variant="outline"
                    size="sm"
                  >
                    Generate another
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Embed tab */}
          {tab === 'embed' && dashboardId && (
            <div className="space-y-4">
              {dashboardFilters.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-[#555555] mb-2">Filter visibility in embed</p>
                  <div className="space-y-2">
                    {dashboardFilters.map((f) => {
                      const vis = filterVisibility[f.name] ?? 'exposed';
                      return (
                        <div key={f.name} className="flex items-center gap-3 text-sm">
                          <span className="w-32 font-mono text-[13px] text-[#1a1a1a] truncate">{f.label || f.name}</span>
                          <div className="flex gap-1">
                            {(['exposed', 'hidden', 'locked'] as const).map((v) => (
                              <button
                                key={v}
                                onClick={() => setFilterVisibility((prev) => ({ ...prev, [f.name]: v }))}
                                className={`px-2 py-1 rounded text-xs capitalize border transition-colors ${
                                  vis === v
                                    ? 'bg-[#60a5fa] border-[#60a5fa] text-white'
                                    : 'border-[#e8e8e8] text-[#555555] hover:border-[#d0d0d0]'
                                }`}
                              >
                                {v === 'exposed' && <Eye className="w-3 h-3 inline mr-1" />}
                                {v === 'hidden' && <EyeOff className="w-3 h-3 inline mr-1" />}
                                {v === 'locked' && <Lock className="w-3 h-3 inline mr-1" />}
                                {v}
                              </button>
                            ))}
                          </div>
                          {vis === 'locked' && (
                            <input
                              type="text"
                              placeholder="locked value"
                              value={lockedValues[f.name] ?? ''}
                              onChange={(e) =>
                                setLockedValues((prev) => ({ ...prev, [f.name]: e.target.value }))
                              }
                              className="flex-1 px-2 py-1 border border-[#e8e8e8] rounded text-xs focus:outline-none focus:ring-1 focus:ring-[#60a5fa]"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {!shareData ? (
                <Button onClick={handleGenerate} disabled={isGenerating} className="gap-2">
                  <Code2 className="w-4 h-4" />
                  {isGenerating ? 'Generating…' : 'Generate Embed Code'}
                </Button>
              ) : (
                <div className="space-y-3">
                  <pre className="bg-[#fafafa] border border-[#e8e8e8] rounded-md p-4 text-[12px] font-mono text-[#1a1a1a] overflow-x-auto whitespace-pre-wrap break-all">
                    <code>{shareData.embedCode}</code>
                  </pre>
                  <div className="flex justify-between items-center">
                    <p className="text-xs text-[#aaaaaa]">Paste into any webpage to embed this dashboard</p>
                    <Button
                      onClick={() => copy(shareData.embedCode, 'embed')}
                      size="sm"
                      variant="outline"
                      className="gap-1"
                    >
                      {copied === 'embed' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copied === 'embed' ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                  <Button onClick={() => { setShareData(null); setTokenLabel(''); }} variant="outline" size="sm">
                    Generate another
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Manage Tokens tab */}
          {tab === 'tokens' && dashboardId && (
            <div className="space-y-3">
              <p className="text-xs text-[#aaaaaa]">
                Revoke a token to instantly invalidate its link. The share link will stop working immediately.
              </p>
              {!tokens || tokens.length === 0 ? (
                <p className="text-sm text-[#aaaaaa] text-center py-6">No active share tokens</p>
              ) : (
                <div className="space-y-2">
                  {tokens.map((t: any) => (
                    <div
                      key={t.id}
                      className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border ${
                        t.revokedAt ? 'bg-[#fafafa] border-[#e8e8e8] opacity-50' : 'bg-white border-[#e8e8e8]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1a1a1a] truncate">
                          {t.label || `Token ${t.id.slice(0, 8)}…`}
                        </p>
                        <p className="text-xs text-[#aaaaaa]">
                          Expires {new Date(t.expiresAt).toLocaleDateString()}
                          {t.revokedAt && ` · Revoked ${new Date(t.revokedAt).toLocaleDateString()}`}
                          {t.exposedFilters?.length > 0 && ` · ${t.exposedFilters.length} exposed filter(s)`}
                        </p>
                      </div>
                      {!t.revokedAt && (
                        <Button
                          onClick={() => handleRevoke(t.id)}
                          size="sm"
                          variant="outline"
                          className="gap-1 text-red-500 border-red-200 hover:bg-red-50 shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                          Revoke
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end px-6 py-4 border-t border-[#e8e8e8] bg-[#fafafa]">
          <Button onClick={onClose} variant="outline">Close</Button>
        </div>
      </div>
    </div>
  );
}
