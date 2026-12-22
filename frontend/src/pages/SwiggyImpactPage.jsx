import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  Cpu,
  RefreshCw,
  Sliders,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react';
import { fetchMcpStatusApi, fetchMcpTracesApi } from '../services/mcpService.js';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import SmoothArrow from '../components/ui/SmoothArrow.jsx';

const IMPACT_METRICS = [
  {
    id: 'freq',
    icon: TrendingUp,
    label: 'Weekly frequency uplift',
    fromValue: '1.8x',
    toValue: '4.2x orders/wk',
    detail: 'Converts occasional campus orderers into recurring meal habits',
  },
  {
    id: 'econ',
    icon: Truck,
    label: 'Hostel batch delivery economics',
    fromValue: '₹40',
    toValue: '₹13 rider cost/drop',
    detail: '3+ orders batched per hostel gate slot',
  },
  {
    id: 'ret',
    icon: Award,
    label: 'Student retention & loyalty',
    value: 'Week-4 habit lock-in',
    detail: 'Powered by Swiggy Student Rewards',
  },
];

const POLL_STATS = [
  { value: '73%', label: 'Tired of daily food decisions & delivery fees' },
  { value: '100%', label: 'Open to ₹0 batch pre-scheduling' },
  { value: '87%', label: 'Want confirm-before-order' },
];

export default function SwiggyImpactPage() {
  const [students, setStudents] = useState(500);
  const [mcpStatus, setMcpStatus] = useState(null);
  const [traces, setTraces] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadMcp = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, tracesRes] = await Promise.all([
        fetchMcpStatusApi().catch(() => null),
        fetchMcpTracesApi(12).catch(() => null),
      ]);
      if (statusRes) setMcpStatus(statusRes);
      if (tracesRes?.traces) setTraces(tracesRes.traces);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMcp();
  }, [loadMcp]);

  // Dynamic campus projection (4.2 orders/wk * 4 weeks = 16.8 meals/student/mo)
  const monthlyOrders = Math.round(students * 16.8);
  const monthlyGmv = monthlyOrders * 130;
  const monthlyDeliverySavings = monthlyOrders * 27; // ₹40 -> ₹13 saved per batched drop

  return (
    <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="neutral">Food for Thought 2.0 · Judge View</Badge>
          <h1 className="savor-page-title mt-2">Swiggy Impact &amp; MCP</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Campus unit economics, n=15 student validation, and Swiggy MCP adapter activity.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={loadMcp} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh MCP
        </Button>
      </div>

      {/* 1. Swiggy Business Impact Dashboard */}
      <section aria-label="Swiggy business impact" className="grid gap-3 md:grid-cols-3">
        {IMPACT_METRICS.map((m) => {
          const Icon = m.icon;
          return (
            <Card key={m.id} className="space-y-2 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-savor-secondary">
                <Icon className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                {m.label}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-lg font-bold text-savor-fg tabular-nums">
                {m.fromValue ? (
                  <>
                    <span>{m.fromValue}</span>
                    <SmoothArrow size="sm" className="text-savor-primary" />
                    <span>{m.toValue}</span>
                  </>
                ) : (
                  m.value
                )}
              </div>
              <p className="text-xs text-savor-secondary">{m.detail}</p>
            </Card>
          );
        })}
      </section>

      {/* Interactive Campus Order Volume Projection */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-savor-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-savor-fg">Campus order volume projection</h2>
          </div>
          <span className="text-sm font-bold text-savor-primary tabular-nums">
            {students.toLocaleString('en-IN')} active students
          </span>
        </div>

        <input
          type="range"
          min={100}
          max={2000}
          step={50}
          value={students}
          aria-label="Active campus students"
          onChange={(e) => setStudents(Number(e.target.value))}
          className="w-full accent-savor-primary"
        />

        <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
          <div className="rounded-xl bg-savor-subtle p-3">
            <div className="text-xs text-savor-secondary">Projected monthly orders</div>
            <div className="mt-1 text-xl font-bold text-savor-fg">
              {monthlyOrders.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-xl bg-savor-subtle p-3">
            <div className="text-xs text-savor-secondary">Projected monthly GMV</div>
            <div className="mt-1 text-xl font-bold text-savor-fg">
              ₹{monthlyGmv.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-xl bg-savor-successBg p-3">
            <div className="text-xs font-medium text-savor-successFg">Batched delivery savings</div>
            <div className="mt-1 text-xl font-bold text-savor-successFg">
              ₹{monthlyDeliverySavings.toLocaleString('en-IN')}/mo
            </div>
          </div>
        </div>
      </Card>

      {/* 2. Campus Validation Summary (n = 15) */}
      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-savor-primary" aria-hidden="true" />
          <h2 className="text-base font-bold text-savor-fg">Campus validation summary (n = 15)</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
          {POLL_STATS.map((s) => (
            <div key={s.label} className="rounded-xl border border-savor-border bg-savor-subtle p-3">
              <div className="text-2xl font-bold text-savor-primary">{s.value}</div>
              <p className="mt-1 text-xs text-savor-secondary">{s.label}</p>
            </div>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <div className="rounded-xl border border-savor-border bg-savor-surface p-3">
            <p className="italic text-savor-fg">
              &ldquo;Food must be delivered within the given time.&rdquo;
            </p>
            <p className="mt-1 text-[11px] text-savor-muted">Campus respondent · Hostel Block B</p>
          </div>
          <div className="rounded-xl border border-savor-border bg-savor-surface p-3">
            <p className="italic text-savor-fg">
              &ldquo;Affordable campus delivery is a must so we don&apos;t have to leave campus every time we&apos;re hungry.&rdquo;
            </p>
            <p className="mt-1 text-[11px] text-savor-muted">Campus respondent · Undergraduate Student</p>
          </div>
        </div>
      </Card>

      {/* 3. Swiggy MCP Activity Feed */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-savor-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-savor-fg">Swiggy MCP activity</h2>
          </div>
          <Badge tone={mcpStatus?.mode === 'live' ? 'success' : 'warning'}>
            <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
            {mcpStatus?.mode === 'live' ? 'LIVE' : 'SANDBOX MODE'}
          </Badge>
        </div>

        {mcpStatus?.mode !== 'live' && (
          <p className="rounded-xl border border-savor-border bg-savor-subtle px-3 py-2 text-xs text-savor-secondary">
            {mcpStatus?.disclaimer ||
              'Simulated Swiggy MCP sandbox response. No live order or external restaurant dispatch was placed.'}
          </p>
        )}

        <div className="flex flex-wrap gap-1.5">
          {(mcpStatus?.tools || [
            { name: 'swiggy_get_saved_addresses' },
            { name: 'swiggy_search_menu' },
            { name: 'swiggy_verify_item' },
            { name: 'swiggy_create_cart' },
            { name: 'swiggy_report_demand_adjustment' },
            { name: 'swiggy_track_order' },
          ]).map((t) => (
            <span
              key={t.name}
              className="rounded-full border border-savor-border bg-savor-subtle px-2.5 py-1 text-[11px] font-semibold text-savor-fg"
            >
              {t.name}
            </span>
          ))}
        </div>

        {traces.length === 0 ? (
          <p className="text-xs text-savor-muted">
            No MCP tool calls recorded in this session yet. Browse menus, confirm a meal, or track an order to see sandbox traces.
          </p>
        ) : (
          <div className="divide-y divide-savor-border text-xs">
            {traces.map((tr) => (
              <div key={tr.id} className="flex items-center justify-between gap-3 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <Activity className="h-3.5 w-3.5 shrink-0 text-savor-primary" aria-hidden="true" />
                  <span className="font-semibold text-savor-fg">{tr.tool_name || tr.tool}</span>
                  <span className="truncate text-savor-secondary">{tr.summary}</span>
                </div>
                <span className="shrink-0 text-[11px] text-savor-muted tabular-nums">
                  {tr.latency_ms ?? tr.duration_ms ?? 0}ms
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </main>
  );
}
