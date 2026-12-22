import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bike,
  CheckCircle2,
  Cpu,
  GraduationCap,
  RefreshCw,
  ShieldCheck,
  Store,
  TerminalSquare,
} from 'lucide-react';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import { fetchMcpAddressesApi, fetchMcpTracesApi } from '../services/mcpService.js';
import { formatIstTime } from '../utils/istDate.js';

const TOOL_DESCRIPTIONS = {
  swiggy_get_saved_addresses: {
    label: 'get_addresses',
    desc: 'Loads verified hostel gates and campus drop-off points.',
  },
  swiggy_search_menu: {
    label: 'search_menu',
    desc: 'Finds student-budget dishes matching diet, spice, and meal slot.',
  },
  swiggy_verify_item: {
    label: 'verify_price',
    desc: 'Checks live item stock and total payable cost before confirmation.',
  },
  swiggy_create_cart: {
    label: 'create_cart',
    desc: 'Stages a consent-confirmed cart with Campus Batch savings applied.',
  },
  swiggy_report_demand_adjustment: {
    label: 'report_demand_adjustment',
    desc: 'Reports early student skips and pauses so kitchens reduce prep food waste.',
  },
  swiggy_track_order: {
    label: 'track_order',
    desc: 'Returns simulated hostel-gate ETA and delivery stage updates in sandbox mode.',
  },
};

const STAKEHOLDERS = [
  {
    title: 'Students',
    icon: GraduationCap,
    summary: 'Swipe-to-confirm safety with Student Rewards ₹0 batch delivery.',
  },
  {
    title: 'Partner Kitchens',
    icon: Store,
    summary: 'Predictable pre-slot meal counts for smoother prep before rush hour.',
  },
  {
    title: 'Riders',
    icon: Bike,
    summary: 'Hostel-gate batch drops mean fewer scattered trips and faster handoffs.',
  },
];

export default function UnderTheHoodPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusData, setStatusData] = useState(null);
  const [traces, setTraces] = useState([]);
  const [addressCount, setAddressCount] = useState(0);

  const loadTelemetry = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [traceRes, addrRes] = await Promise.all([
        fetchMcpTracesApi(12),
        fetchMcpAddressesApi().catch(() => null),
      ]);
      setStatusData(traceRes?.status || null);
      setTraces(Array.isArray(traceRes?.traces) ? traceRes.traces : []);
      setAddressCount(Array.isArray(addrRes?.addresses) ? addrRes.addresses.length : 0);
    } catch (err) {
      setError(err.message || 'Unable to load Swiggy Food MCP activity right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTelemetry();
  }, [loadTelemetry]);

  const tools = (statusData?.tools || []).length > 0
    ? statusData.tools
    : Object.entries(TOOL_DESCRIPTIONS).map(([name, info]) => ({
        name,
        title: info.label,
        description: info.desc,
      }));

  return (
    <main className="w-full min-w-0 max-w-5xl space-y-6 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="savor-page-title">Under the Hood</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Live Swiggy Food MCP activity and how scheduled campus batching works.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={loadTelemetry}
          disabled={loading}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-savor-errorBorder bg-savor-errorBg px-4 py-3 text-xs font-medium text-savor-errorFg"
        >
          {error}
        </div>
      )}

      {/* 1. Swiggy Food MCP Live Panel */}
      <Card className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-savor-border pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-savor-aiBg text-savor-aiFg">
              <Cpu className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-savor-fg">Swiggy Food MCP</h2>
                <Badge tone={statusData?.mode === 'live' ? 'success' : 'warning'}>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{statusData?.mode === 'live' ? 'LIVE' : 'SANDBOX MODE'}</span>
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-savor-secondary tabular-nums">
                {statusData?.mode === 'live'
                  ? 'Live transport enabled'
                  : 'Simulated sandbox adapter (no external Swiggy dispatch)'}
                {addressCount > 0 ? ` · ${addressCount} campus gates loaded` : ''}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-savor-muted tabular-nums">
            {tools.length} wired tools
          </span>
        </div>

        <section aria-label="Wired MCP tools" className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-secondary">
            <TerminalSquare className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
            <span>Wired Tools</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {tools.map((tool) => {
              const meta = TOOL_DESCRIPTIONS[tool.name];
              return (
                <div
                  key={tool.name}
                  className="rounded-xl border border-savor-border bg-savor-subtle px-4 py-3"
                >
                  <p className="text-xs font-bold text-savor-fg">
                    {meta?.label || tool.name}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-savor-secondary">
                    {meta?.desc || tool.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section aria-label="Recent MCP tool calls" className="space-y-2.5">
          <div className="flex items-center justify-between text-xs font-semibold text-savor-secondary">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
              <span>Recent Session Activity</span>
            </span>
            <span className="text-savor-muted tabular-nums">
              {traces.length} call{traces.length === 1 ? '' : 's'}
            </span>
          </div>

          {traces.length === 0 ? (
            <div className="rounded-xl border border-savor-border bg-savor-subtle px-4 py-6 text-center text-xs text-savor-secondary">
              No tool calls yet in this session. Browse Fixed Menu, swap a dish, or confirm a meal to see live updates.
            </div>
          ) : (
            <div className="space-y-2">
              {traces.map((trace) => {
                const meta = TOOL_DESCRIPTIONS[trace.tool_name];
                return (
                  <div
                    key={trace.id}
                    className="flex flex-col gap-1 rounded-xl border border-savor-border bg-savor-subtle px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-savor-fg">
                          {meta?.label || trace.tool_name}
                        </span>
                        <Badge
                          tone={trace.status === 'ok' ? 'success' : 'error'}
                          className="px-2 py-0 text-[11px]"
                        >
                          {trace.status}
                        </Badge>
                      </div>
                      <p className="text-savor-secondary">{trace.summary}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-savor-muted tabular-nums">
                      <span>{trace.latency_ms} ms</span>
                      <span>{formatIstTime(trace.created_at)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </Card>

      {/* 2. How the System Helps Everyone */}
      <section aria-label="How the system helps everyone" className="grid gap-4 md:grid-cols-3">
        {STAKEHOLDERS.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title} className="space-y-2.5 p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-savor-softBg text-savor-softFg">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-bold text-savor-fg">{item.title}</h2>
              <p className="text-xs leading-relaxed text-savor-secondary">{item.summary}</p>
            </Card>
          );
        })}
      </section>

      {/* 3. Safety & Mode Note */}
      <Card className="flex items-start gap-3 p-5">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-savor-aiBg text-savor-aiFg">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-savor-fg">Safety &amp; Checkout Mode</h2>
          <p className="text-xs leading-relaxed text-savor-secondary">
            Every meal waits for your explicit confirmation before checkout, and live prices are verified right before a cart is staged. Demo checkout mode is active, so no real payment is charged and no card details are stored.
          </p>
        </div>
      </Card>
    </main>
  );
}
