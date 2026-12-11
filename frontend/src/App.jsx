import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Inbox,
  Layers,
  LayoutGrid,
  RefreshCw,
  Shield,
  ShieldAlert,
  Skull,
} from 'lucide-react';
import { fetchAllJobs, fetchDlqJobs, subscribeMetrics } from './api/client';
import PipelineVisualizer from './components/PipelineVisualizer';
import StatCard from './components/StatCard';
import JobSubmitForm from './components/JobSubmitForm';
import JobInspector from './components/JobInspector';
import WorkerPoolPanel from './components/WorkerPoolPanel';
import SecurityAlertsFeed from './components/SecurityAlertsFeed';

const EMPTY_METRICS = {
  queues: { pending: 0, processing: 0, delayed: 0, dlq: 0 },
  totals: { enqueued: 0, completed: 0, failed: 0, retried: 0, tampered: 0 },
  securityAlerts: [],
  workers: [],
  timestamp: null,
};

export default function App() {
  const [metrics, setMetrics] = useState(EMPTY_METRICS);
  const [streamStatus, setStreamStatus] = useState('connecting');
  const [lastHeartbeat, setLastHeartbeat] = useState(null);
  const [reconnectAttempts, setReconnectAttempts] = useState(0);
  const streamControllerRef = useRef(null);

  const [dlqJobs, setDlqJobs] = useState([]);
  const [sessionJobs, setSessionJobs] = useState([]);
  const [backendJobs, setBackendJobs] = useState(null);

  const [statusFilter, setStatusFilter] = useState('all');
  const [rightTab, setRightTab] = useState('inspector'); // 'inspector' | 'workers' | 'security'
  const [stackRightPanels, setStackRightPanels] = useState(false);

  const [pulsedStages, setPulsedStages] = useState({});
  const [rateLimitInfo, setRateLimitInfo] = useState(null);
  const [throughputPerMin, setThroughputPerMin] = useState(0);

  const prevMetricsRef = useRef(EMPTY_METRICS);
  const completionHistoryRef = useRef([]);

  const pulseStage = useCallback((stageId) => {
    setPulsedStages((prev) => ({ ...prev, [stageId]: true }));
    setTimeout(() => {
      setPulsedStages((prev) => ({ ...prev, [stageId]: false }));
    }, 900);
  }, []);

  const loadJobs = useCallback(async () => {
    try {
      const [dlqRes, allJobsRes] = await Promise.all([
        fetchDlqJobs(50, setRateLimitInfo),
        fetchAllJobs(50),
      ]);
      setDlqJobs(dlqRes.jobs || []);
      if (allJobsRes !== null) {
        setBackendJobs(allJobsRes);
      }
    } catch (err) {
      console.error('[Jobs] Fetch failed:', err.message);
    }
  }, []);

  useEffect(() => {
    const controller = subscribeMetrics({
      onStatusChange: setStreamStatus,
      onReconnectAttempt: setReconnectAttempts,
      onData: (next) => {
        setLastHeartbeat(new Date().toLocaleTimeString());
        const prev = prevMetricsRef.current;

        if (next.totals.enqueued > prev.totals.enqueued) {
          pulseStage('producer');
          pulseStage('redis');
        }
        if (
          next.securityAlerts.length > prev.securityAlerts.length ||
          next.totals.tampered > prev.totals.tampered
        ) {
          pulseStage('security');
        }
        if (
          next.queues.delayed > prev.queues.delayed ||
          next.queues.pending > prev.queues.pending
        ) {
          pulseStage('redis');
        }
        if (
          next.queues.processing > prev.queues.processing ||
          next.totals.completed > prev.totals.completed
        ) {
          pulseStage('workers');
        }

        // Track rolling 60s completion throughput
        const completedDelta = Math.max(
          0,
          next.totals.completed - prev.totals.completed
        );
        const now = Date.now();
        if (completedDelta > 0 && prev.timestamp) {
          completionHistoryRef.current.push({ ts: now, count: completedDelta });
        }
        completionHistoryRef.current = completionHistoryRef.current.filter(
          (entry) => now - entry.ts <= 60_000
        );
        const rollingCount = completionHistoryRef.current.reduce(
          (sum, item) => sum + item.count,
          0
        );
        setThroughputPerMin(rollingCount);

        prevMetricsRef.current = next;
        setMetrics(next);
      },
    });

    streamControllerRef.current = controller;
    loadJobs();

    return () => controller.close();
  }, [loadJobs, pulseStage]);

  useEffect(() => {
    loadJobs();
  }, [metrics.queues.dlq, loadJobs]);

  const handleJobDispatched = useCallback(
    (createdJob) => {
      pulseStage('producer');
      pulseStage('redis');
      setSessionJobs((prev) => [
        createdJob,
        ...prev.filter((j) => j.id !== createdJob.id),
      ]);
      loadJobs();
    },
    [loadJobs, pulseStage]
  );

  // Merge DLQ jobs with session/backend jobs for unified inspection
  const unifiedJobs = useMemo(() => {
    const map = new Map();

    const baseList = backendJobs !== null ? backendJobs : sessionJobs;
    for (const j of baseList) {
      const normalizedStatus =
        j.failureCategory === 'security_tamper'
          ? 'tampered'
          : j.status || 'pending';
      map.set(j.id, {
        ...j,
        normalizedStatus,
        timestampLabel: j.createdAt
          ? new Date(j.createdAt).toLocaleTimeString()
          : '—',
      });
    }

    for (const d of dlqJobs) {
      const normalizedStatus =
        d.failureCategory === 'security_tamper' ? 'tampered' : 'dlq';
      map.set(d.id, {
        ...d,
        normalizedStatus,
        timestampLabel: d.failedAt
          ? new Date(d.failedAt).toLocaleTimeString()
          : '—',
      });
    }

    return Array.from(map.values());
  }, [backendJobs, sessionJobs, dlqJobs]);

  function handleKpiClick(filterId) {
    setStatusFilter((prev) => (prev === filterId ? 'all' : filterId));
    setRightTab('inspector');
  }

  return (
    <div className="min-h-screen bg-[#050811] bg-engineering-grid text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-radial-spotlight" />

      {/* Sticky Top Navigation */}
      <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-[#050811]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-400">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight text-white">
                Secure Distributed Job Queue
              </h1>
              <p className="font-mono text-xs text-slate-400">
                Node.js • Redis TLS • HMAC-SHA256 • Lua Sliding-Window
              </p>
            </div>
          </div>

          {/* Interactive SSE Status Pill with Tooltip & Manual Reconnect */}
          <div className="group relative">
            <button
              type="button"
              onClick={() => streamControllerRef.current?.reconnect()}
              title="Click to manually reconnect SSE stream"
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-xs font-medium transition ${
                streamStatus === 'connected'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
              }`}
            >
              <span className="relative flex h-2 w-2">
                <span
                  className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                    streamStatus === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    streamStatus === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
              </span>
              <span>SSE {streamStatus}</span>
              <RefreshCw className="h-3 w-3 opacity-75" />
            </button>

            <div
              role="tooltip"
              className="pointer-events-none absolute right-0 mt-2 w-64 rounded-xl border border-slate-700 bg-slate-950/95 p-3 font-mono text-xs text-slate-300 opacity-0 shadow-xl transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
            >
              <p className="flex justify-between">
                <span className="text-slate-400">Last Heartbeat:</span>
                <span className="tabular-nums text-white">
                  {lastHeartbeat || 'Waiting…'}
                </span>
              </p>
              <p className="mt-1 flex justify-between">
                <span className="text-slate-400">Reconnect Attempts:</span>
                <span className="tabular-nums text-white">{reconnectAttempts}</span>
              </p>
              <p className="mt-1.5 border-t border-slate-800 pt-1.5 text-cyan-400">
                Click pill to force reconnect
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-7xl space-y-6 px-6 py-6">
        {/* Clickable State-Driven KPI Row */}
        <div
          aria-label="Queue status filters"
          className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-6"
        >
          <StatCard
            label="Pending"
            value={metrics.queues.pending}
            subtext="jobs:pending"
            accent="sky"
            icon={Inbox}
            isSelected={statusFilter === 'pending'}
            onClick={() => handleKpiClick('pending')}
          />
          <StatCard
            label="Processing"
            value={metrics.queues.processing}
            subtext="BLMOVE active"
            accent="amber"
            icon={Activity}
            isSelected={statusFilter === 'processing'}
            onClick={() => handleKpiClick('processing')}
          />
          <StatCard
            label="Delayed"
            value={metrics.queues.delayed}
            subtext="ZSET scheduled"
            accent="indigo"
            icon={Clock}
            isSelected={statusFilter === 'delayed'}
            onClick={() => handleKpiClick('delayed')}
          />
          <StatCard
            label="Completed"
            value={metrics.totals.completed}
            subtext={`${metrics.totals.retried} retried`}
            accent="emerald"
            icon={CheckCircle2}
            isSelected={statusFilter === 'completed'}
            onClick={() => handleKpiClick('completed')}
          />
          <StatCard
            label="DLQ"
            value={metrics.queues.dlq}
            subtext={`${metrics.totals.failed} failed`}
            accent="rose"
            icon={Skull}
            isSelected={statusFilter === 'dlq'}
            onClick={() => handleKpiClick('dlq')}
          />
          <StatCard
            label="Tampered"
            value={metrics.totals.tampered}
            subtext="HMAC rejected"
            accent="rose"
            icon={ShieldAlert}
            isSelected={statusFilter === 'tampered'}
            onClick={() => handleKpiClick('tampered')}
          />
        </div>

        {/* Collapsible Live Pipeline Visualization */}
        <PipelineVisualizer
          pulsedStages={pulsedStages}
          throughputPerMin={throughputPerMin}
          rateLimitInfo={rateLimitInfo}
        />

        {/* 2-Column Desktop Control Plane */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Column: Producer & Quick Tests */}
          <div className="lg:col-span-5">
            <JobSubmitForm
              activeWorkers={metrics.workers.length}
              onJobDispatched={handleJobDispatched}
              onSecurityTrigger={() => pulseStage('security')}
              onRateLimitUpdate={setRateLimitInfo}
            />
          </div>

          {/* Right Column: Live Observability Workspace */}
          <div className="space-y-4 lg:col-span-7">
            {/* Workspace Tab Bar + Stacked/Tabbed Mode Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-900/65 p-2 backdrop-blur-md">
              <div className="flex flex-wrap gap-1.5" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!stackRightPanels && rightTab === 'inspector'}
                  onClick={() => {
                    setStackRightPanels(false);
                    setRightTab('inspector');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition tabular-nums ${
                    !stackRightPanels && rightTab === 'inspector'
                      ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/50'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  Job Inspector
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-slate-300">
                    {unifiedJobs.length}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={!stackRightPanels && rightTab === 'workers'}
                  onClick={() => {
                    setStackRightPanels(false);
                    setRightTab('workers');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition tabular-nums ${
                    !stackRightPanels && rightTab === 'workers'
                      ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/50'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  Worker Pool
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-slate-300">
                    {metrics.workers.length}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={!stackRightPanels && rightTab === 'security'}
                  onClick={() => {
                    setStackRightPanels(false);
                    setRightTab('security');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition tabular-nums ${
                    !stackRightPanels && rightTab === 'security'
                      ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-500/50'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  Security Alerts
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-slate-300">
                    {metrics.securityAlerts.length}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setStackRightPanels((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 font-mono text-xs text-slate-300 hover:bg-slate-700"
              >
                {stackRightPanels ? (
                  <>
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Tabbed View
                  </>
                ) : (
                  <>
                    <Layers className="h-3.5 w-3.5" />
                    Stack All
                  </>
                )}
              </button>
            </div>

            {(stackRightPanels || rightTab === 'inspector') && (
              <JobInspector
                jobs={unifiedJobs}
                activeFilter={statusFilter}
                onFilterChange={setStatusFilter}
                onRefresh={loadJobs}
                onRateLimitUpdate={setRateLimitInfo}
              />
            )}

            {(stackRightPanels || rightTab === 'workers') && (
              <WorkerPoolPanel workers={metrics.workers} />
            )}

            {(stackRightPanels || rightTab === 'security') && (
              <SecurityAlertsFeed
                alerts={metrics.securityAlerts}
                onTestTriggered={() => pulseStage('security')}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}