import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react';
import {
  fetchAutomationStatus,
  runAutomationCycleNow,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
} from '../services/automationService.js';
import { formatIstDateTime } from '../utils/istDate.js';
import Button from './ui/Button.jsx';
import { Card, SubtleCard } from './ui/Card.jsx';
import { Badge } from './ui/Badge.jsx';

function formatIst(iso) {
  if (!iso) return 'Not scheduled';
  return formatIstDateTime(iso);
}

const STAGE_TONES = {
  SIMULATED_COMPLETED: 'success',
  CONFIRMED: 'success',
  SIMULATED_PROCESSING: 'primary',
  PENDING_CONFIRMATION: 'warning',
  CART_PREPARED: 'info',
  RECOMMENDATION_READY: 'info',
  OCCURRENCE_GENERATED: 'neutral',
  UNAVAILABLE: 'error',
  EXECUTION_FAILED: 'error',
  EXPIRED: 'neutral',
  SKIPPED: 'neutral',
};

export default function AutomationStatusSection({ onRefreshAll }) {
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [feedback, setFeedback] = useState(null);

  const loadStatus = useCallback(async () => {
    try {
      const data = await fetchAutomationStatus();
      setStatusData(data);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleRunCycle = async () => {
    setBusyAction('run');
    setFeedback(null);
    try {
      const res = await runAutomationCycleNow();
      await loadStatus();
      if (onRefreshAll) await onRefreshAll();
      setFeedback({
        type: 'success',
        text: `Automation cycle complete: ${res.result?.generated || 0} generated, ${res.result?.prepared || 0} prepared, ${res.result?.executed || 0} simulated orders executed.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyAction('');
    }
  };

  const handleTogglePush = async () => {
    setBusyAction('push');
    setFeedback(null);
    try {
      if (statusData?.push?.enabled) {
        await unsubscribeBrowserPush();
        setFeedback({ type: 'success', text: 'Web Push notifications disabled.' });
      } else {
        await subscribeBrowserPush();
        setFeedback({ type: 'success', text: 'Web Push notifications enabled for this device.' });
      }
      await loadStatus();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyAction('');
    }
  };

  const nextOcc = statusData?.next_occurrence;
  const stage = nextOcc?.lifecycle_stage || 'OCCURRENCE_GENERATED';
  const stageTone = STAGE_TONES[stage] || 'neutral';

  return (
    <section className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="savor-eyebrow">Background Automation Engine</div>
          <h2 className="mt-0.5 savor-section-title">Autopilot Lifecycle &amp; Web Push</h2>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleTogglePush}
            loading={busyAction === 'push'}
            disabled={loading}
          >
            {busyAction !== 'push' &&
              (statusData?.push?.enabled ? (
                <BellOff className="h-4 w-4 text-savor-primary" aria-hidden="true" />
              ) : (
                <Bell className="h-4 w-4 text-savor-primary" aria-hidden="true" />
              ))}
            {statusData?.push?.enabled ? 'Disable Push' : 'Enable Push'}
          </Button>

          <Button
            size="sm"
            onClick={handleRunCycle}
            loading={busyAction === 'run'}
            disabled={loading}
            className="bg-savor-ink hover:bg-savor-ink/90"
          >
            {busyAction !== 'run' && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
            {busyAction === 'run' ? 'Running...' : 'Run Cycle'}
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-savor-sm border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === 'error'
              ? 'border-savor-errorBorder bg-savor-errorBg text-savor-errorFg'
              : 'border-savor-successBorder bg-savor-successBg text-savor-successFg'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <Card className="space-y-4 p-4">
        {loading ? (
          <div className="text-xs text-savor-secondary">Loading automation engine status...</div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <SubtleCard className="p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-savor-muted">
                  <Cpu className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                  Worker Engine
                </div>
                <div className="mt-1 text-sm font-bold text-savor-fg tabular-nums">
                  {statusData?.worker?.running ? 'Running (30s poll)' : 'On-Demand Ready'}
                </div>
                <div className="mt-0.5 text-xs text-savor-secondary tabular-nums">
                  {statusData?.active_schedules_count || 0} active plans monitored
                </div>
              </SubtleCard>

              <SubtleCard className="p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-savor-muted">
                  <Clock className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                  Next Processing
                </div>
                <div className="mt-1 text-sm font-bold text-savor-fg tabular-nums">
                  {formatIst(statusData?.next_processing_at)}
                </div>
                <div className="mt-0.5 text-xs text-savor-secondary">
                  Asia/Kolkata cutoff rules
                </div>
              </SubtleCard>

              <SubtleCard className="p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-savor-muted">
                  {statusData?.failed_jobs_count > 0 ? (
                    <AlertTriangle className="h-4 w-4 text-savor-errorFg" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-savor-successFg" aria-hidden="true" />
                  )}
                  Jobs &amp; Push
                </div>
                <div className="mt-1 text-sm font-bold text-savor-fg tabular-nums">
                  {statusData?.failed_jobs_count || 0} failed / retrying
                </div>
                <div className="mt-0.5 text-xs text-savor-secondary tabular-nums">
                  Web Push:{' '}
                  {statusData?.push?.enabled
                    ? `${statusData.push.active_subscriptions} device`
                    : 'In-app fallback'}
                </div>
              </SubtleCard>
            </div>

            {nextOcc ? (
              <div className="rounded-savor-sm border border-savor-border p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4 text-savor-primary" aria-hidden="true" />
                    <span className="text-sm font-semibold text-savor-fg">
                      {nextOcc.schedule_title} — {nextOcc.food_name || 'Pending AI Selection'}
                    </span>
                  </div>
                  <Badge tone={stageTone}>{stage}</Badge>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-savor-secondary tabular-nums sm:grid-cols-4">
                  <div>
                    <span className="font-semibold text-savor-fg">Date:</span>{' '}
                    {nextOcc.scheduled_date}
                  </div>
                  <div>
                    <span className="font-semibold text-savor-fg">Mode:</span>{' '}
                    {nextOcc.selection_mode === 'ai' ? 'AI Pick' : 'Fixed'}
                  </div>
                  <div>
                    <span className="font-semibold text-savor-fg">Cart:</span>{' '}
                    {nextOcc.cart_snapshot
                      ? `Prepared (₹${nextOcc.cart_snapshot.total_payable})`
                      : 'Queued'}
                  </div>
                  <div>
                    <span className="font-semibold text-savor-fg">Execution:</span>{' '}
                    {nextOcc.status === 'confirmed'
                      ? 'Confirmed (Simulated)'
                      : 'Awaiting Confirmation'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-savor-sm border border-dashed border-savor-borderStrong p-3 text-xs text-savor-secondary">
                <ShoppingBag className="h-4 w-4 text-savor-muted" aria-hidden="true" />
                No upcoming occurrences in queue. Create or activate a schedule to start automation.
              </div>
            )}

            {Array.isArray(statusData?.recent_jobs) && statusData.recent_jobs.length > 0 && (
              <div>
                <div className="mb-2 savor-eyebrow">Recent Automation History</div>
                <div className="space-y-1.5">
                  {statusData.recent_jobs.slice(0, 5).map((job) => (
                    <div
                      key={job.id}
                      className="flex items-center justify-between rounded-savor-sm bg-savor-subtle px-3 py-2 text-xs tabular-nums"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-savor-fg">{job.job_type}</span>
                        <span className="text-savor-secondary">({job.attempts}x)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          tone={
                            job.status === 'completed'
                              ? 'success'
                              : job.status === 'failed'
                              ? 'error'
                              : 'warning'
                          }
                        >
                          {job.status}
                        </Badge>
                        <span className="text-savor-muted">{formatIst(job.updated_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
