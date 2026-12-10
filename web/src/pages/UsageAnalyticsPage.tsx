import { useCallback, useEffect, useState } from "react";
import { BarChart3, RefreshCw, Sparkles } from "lucide-react";
import type { UsageAnalyticsReport } from "../types";
import { api } from "../api";

function fmtTokens(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function UsageAnalyticsPage() {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<UsageAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (d: number) => {
    setLoading(true);
    try {
      const res = await api.get<UsageAnalyticsReport>(`/api/usage/analytics?days=${d}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(days);
  }, [days, load]);

  const series = data?.dailySeries || [];
  const maxDay = Math.max(1, ...series.map((s) => s.totalUsd));
  const chartW = 680;
  const chartH = 180;

  const linePoints = series
    .map((pt, i) => {
      const x = series.length > 1 ? (i / (series.length - 1)) * chartW : chartW / 2;
      const y = chartH - 12 - (pt.totalUsd / maxDay) * (chartH - 28);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const areaPoints = series.length
    ? `0,${chartH} ${linePoints} ${chartW},${chartH}`
    : "";

  return (
    <div className="h-full overflow-y-auto bg-[var(--canvas)] px-8 py-8">
      <div className="mx-auto max-w-[1040px] space-y-6">
        {/* Header & Range Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-semibold tracking-tight text-[var(--text)] flex items-center gap-2.5">
              <BarChart3 className="size-6" /> Usage &amp; Subscription Value
            </h1>
            <p className="text-[13px] text-[var(--text-muted)]">
              Live token &amp; API-equivalent analytics scanned across your local Claude Code, OpenAI Codex, and ArkOS sessions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="segmented-track">
              {[
                { d: 1, label: "24h" },
                { d: 7, label: "7 days" },
                { d: 30, label: "30 days" },
                { d: 90, label: "90 days" },
              ].map((opt) => (
                <button
                  key={opt.d}
                  onClick={() => setDays(opt.d)}
                  className={`segmented-item !py-1 !px-3 !text-[12px] ${days === opt.d ? "segmented-item-active" : ""}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button onClick={() => void load(days)} className="studio-btn studio-btn-outline !py-1.5">
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Hero Row: Total Value + Provider Sidebar + Daily Cost Area Chart */}
        <div className="grid gap-5 lg:grid-cols-[290px_1fr]">
          <div className="studio-card p-5 space-y-5">
            <div>
              <div className="text-[11.5px] font-medium text-[var(--text-muted)]">API-Equivalent Value ({days}d)</div>
              <div className="mt-1 text-3xl font-bold tracking-tight text-[var(--text)]">
                ${(data?.totalApiEquivalentUsd ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="mt-1 text-[11.5px] text-[var(--text-muted)]">
                {data?.totalSessions ?? 0} sessions across {data?.byProvider.length ?? 0} provider(s)
              </div>
            </div>

            <div className="space-y-3 border-t pt-4">
              {(data?.byProvider || []).length === 0 ? (
                <div className="text-xs text-[var(--text-muted)]">No local CLI token logs in this window yet.</div>
              ) : (
                data?.byProvider.map((p) => (
                  <div key={p.provider} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 font-medium">
                        <span className="size-2.5 rounded-full" style={{ background: p.color }} />
                        {p.label}
                      </span>
                      <span className="font-mono-code font-semibold">${p.costUsd.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>{p.sessions} sessions · {fmtTokens(p.tokens)} tokens</span>
                      <span>{p.sharePct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--secondary)]">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(2, p.sharePct)}%`, background: p.color }} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="studio-card p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-[13px] font-semibold">Daily API-Equivalent Cost</div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                <Sparkles className="size-3" /> Cache saved ${(data?.totalCacheSavingsUsd ?? 0).toFixed(2)}
              </span>
            </div>

            <div className="w-full overflow-hidden">
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-48 w-full">
                <defs>
                  <linearGradient id="usageFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#111113" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#111113" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                {[0.25, 0.5, 0.75].map((pct) => (
                  <line
                    key={pct}
                    x1={0}
                    x2={chartW}
                    y1={chartH * pct}
                    y2={chartH * pct}
                    stroke="#ececef"
                    strokeDasharray="3 3"
                  />
                ))}
                {areaPoints && <polygon points={areaPoints} fill="url(#usageFill)" />}
                {linePoints && (
                  <polyline
                    points={linePoints}
                    fill="none"
                    stroke="#111113"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
              </svg>
              {series.length > 0 && (
                <div className="mt-1 flex justify-between font-mono-code text-[10.5px] text-[var(--text-muted)]">
                  <span>{series[0]?.date}</span>
                  <span>{series[Math.floor(series.length / 2)]?.date}</span>
                  <span>{series[series.length - 1]?.date}</span>
                </div>
              )}
            </div>

            {/* 4 Key Token & Cache Metrics */}
            <div className="grid grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-4">
              {[
                { label: "Processed tokens", value: fmtTokens(data?.processedTokens ?? 0) },
                { label: "Cached input", value: fmtTokens(data?.cachedInputTokens ?? 0) },
                { label: "Output tokens", value: fmtTokens(data?.outputTokens ?? 0) },
                { label: "Cache savings", value: `$${(data?.totalCacheSavingsUsd ?? 0).toFixed(2)}` },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl bg-[var(--surface-raised)] p-3">
                  <div className="text-[11px] text-[var(--text-muted)]">{stat.label}</div>
                  <div className="mt-0.5 text-base font-semibold font-mono-code text-[var(--text)]">{stat.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Per-Model Breakdown Table */}
        <div className="studio-card overflow-hidden">
          <div className="border-b px-5 py-3 text-[13px] font-semibold">Breakdown by Model</div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-[var(--surface-raised)] text-[11px] text-[var(--text-muted)]">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Model</th>
                  <th className="px-4 py-2.5 font-medium">Provider</th>
                  <th className="px-4 py-2.5 font-medium text-right">Calls</th>
                  <th className="px-4 py-2.5 font-medium text-right">Tokens</th>
                  <th className="px-4 py-2.5 font-medium text-right">Share</th>
                  <th className="px-5 py-2.5 font-medium text-right">API-Equiv. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/60">
                {(data?.byModel || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-[var(--text-muted)]">
                      Run Claude Code CLI, Codex CLI, or ArkOS models to populate live usage breakdowns.
                    </td>
                  </tr>
                ) : (
                  data?.byModel.map((m, idx) => (
                    <tr key={`${m.provider}-${m.model}-${idx}`} className="hover:bg-[var(--surface-raised)]/50">
                      <td className="px-5 py-2.5 font-mono-code font-medium text-[var(--text)]">{m.model}</td>
                      <td className="px-4 py-2.5 capitalize text-[var(--text-muted)]">{m.provider}</td>
                      <td className="px-4 py-2.5 text-right font-mono-code text-[var(--text-muted)]">{m.calls}</td>
                      <td className="px-4 py-2.5 text-right font-mono-code">{fmtTokens(m.tokens)}</td>
                      <td className="px-4 py-2.5 text-right font-mono-code text-[var(--text-muted)]">{m.sharePct}%</td>
                      <td className="px-5 py-2.5 text-right font-mono-code font-semibold">${m.costUsd.toFixed(2)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
