import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import {
  Activity,
  ArrowDown,
  CheckCircle2,
  Clock,
  Inbox,
  Layers,
  LayoutGrid,
  RefreshCw,
  ShieldAlert,
  Skull,
} from 'lucide-react';
import { fetchAllJobs, fetchDlqJobs, subscribeMetrics } from './api/client';
import {
  EXPO_OUT,
  ScrollDirectionProvider,
  ScrollPageSection,
  SlideReveal,
  StaggerGrid,
  StaggerItem,
} from './components/MotionPrimitives';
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

const PAGES = [
  { id: 'page-1', num: '01', label: 'Telemetry' },
  { id: 'page-2', num: '02', label: 'Dispatch' },
  { id: 'page-3', num: '03', label: 'Observability' },
];

function scrollToPage(pageId) {
  const el = document.getElementById(pageId);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export default function App() {
  const [metrics, setMetrics] = useState(EMPTY_METRICS);
  const [streamStatus, setStreamStatus] = useState('connecting');
  const [lastHeartbeat, setLastHeartbeat] = useState(null);
  const [reconnectAttempts, setReconnectAttempts] = useState(0);
  const streamControllerRef = useRef(null);

  const [activePage, setActivePage] = useState('page-1');

  const [dlqJobs, setDlqJobs] = useState([]);
  const [sessionJobs, setSessionJobs] = useState([]);
  const [backendJobs, setBackendJobs] = useState(null);

  const [statusFilter, setStatusFilter] = useState('all');
  const [rightTab, setRightTab] = useState('inspector');
  const [stackRightPanels, setStackRightPanels] = useState(false);

  const [pulsedStages, setPulsedStages] = useState({});
  const [rateLimitInfo, setRateLimitInfo] = useState(null);
  const [throughputPerMin, setThroughputPerMin] = useState(0);

  const prevMetricsRef = useRef(EMPTY_METRICS);
  const completionHistoryRef = useRef([]);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActivePage(entry.target.id);
          }
        }
      },
      { threshold: 0.45 }
    );

    for (const p of PAGES) {
      const el = document.getElementById(p.id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, []);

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
    setStatusFilter(filterId);
    setRightTab('inspector');
    scrollToPage('page-3');
  }

  return (
    <ScrollDirectionProvider>
      <div className="min-h-screen bg-[#0D0D0F] bg-obsidian-grid text-zinc-100">
        {/* Firescript-style 1px Architectural Segmented Top Bar */}
        <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#0D0D0F]/90 backdrop-blur-xl">
          <motion.div
            style={{ scaleX }}
            className="absolute top-0 right-0 left-0 h-[2px] origin-left bg-[#FF4D4D]"
          />

          <div className="mx-auto flex max-w-7xl items-stretch justify-between">
            {/* Brand Cell */}
            <div className="flex items-center gap-3 border-r border-white/[0.08] px-6 py-3.5">
              <div className="grid h-7 w-7 grid-cols-2 gap-1 rounded-md bg-[#FF4D4D]/15 p-1.5">
                <span className="rounded-[2px] bg-[#FF4D4D]" />
                <span className="rounded-[2px] bg-[#FF4D4D]/50" />
                <span className="rounded-[2px] bg-[#FF4D4D]/50" />
                <span className="rounded-[2px] bg-[#FF4D4D]" />
              </div>
              <span className="font-display text-base font-bold tracking-tight text-white">
                SecureQueue
              </span>
            </div>

            {/* Center 3-Page Switcher */}
            <nav
              aria-label="Dashboard pages"
              className="hidden items-center gap-1 px-4 md:flex"
            >
              {PAGES.map((page) => {
                const isCurrent = activePage === page.id;
                return (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => scrollToPage(page.id)}
                    className={`relative rounded-lg px-3.5 py-1.5 font-mono text-xs font-medium transition ${
                      isCurrent
                        ? 'text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {isCurrent && (
                      <motion.span
                        layoutId="activePagePill"
                        transition={{ duration: 0.4, ease: EXPO_OUT }}
                        className="absolute inset-0 rounded-lg border border-white/15 bg-white/[0.06]"
                      />
                    )}
                    <span className="relative z-10">
                      <span className="mr-1.5 text-[#FF4D4D]">{page.num}</span>
                      {page.label}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Right Interactive SSE Status Cell */}
            <div className="group relative flex items-center border-l border-white/[0.08] px-6 py-3.5">
              <button
                type="button"
                onClick={() => streamControllerRef.current?.reconnect()}
                title="Click to manually reconnect SSE stream"
                className="inline-flex items-center gap-2 font-mono text-xs font-medium text-zinc-200 transition hover:text-white"
              >
                <span className="relative flex h-2 w-2">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                      streamStatus === 'connected' ? 'bg-emerald-400' : 'bg-[#FF4D4D]'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      streamStatus === 'connected' ? 'bg-emerald-400' : 'bg-[#FF4D4D]'
                    }`}
                  />
                </span>
                <span>SSE {streamStatus}</span>
                <RefreshCw className="h-3 w-3 text-zinc-400" />
              </button>

              <div
                role="tooltip"
                className="pointer-events-none absolute top-full right-4 mt-2 w-64 rounded-xl border border-white/[0.12] bg-[#131316] p-3 font-mono text-xs text-zinc-300 opacity-0 shadow-2xl transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
              >
                <p className="flex justify-between">
                  <span className="text-zinc-400">Last Heartbeat:</span>
                  <span className="tabular-nums text-white">
                    {lastHeartbeat || 'Waiting…'}
                  </span>
                </p>
                <p className="mt-1 flex justify-between">
                  <span className="text-zinc-400">Reconnects:</span>
                  <span className="tabular-nums text-white">{reconnectAttempts}</span>
                </p>
                <p className="mt-1.5 border-t border-white/[0.08] pt-1.5 text-[#FF4D4D]">
                  Click to force reconnect
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Floating Right-Hand Page Rail */}
        <aside
          aria-label="Page scroll indicator"
          className="fixed top-1/2 right-4 z-40 hidden -translate-y-1/2 flex-col items-center gap-3 xl:flex"
        >
          {PAGES.map((page) => {
            const isCurrent = activePage === page.id;
            return (
              <button
                key={page.id}
                type="button"
                onClick={() => scrollToPage(page.id)}
                title={`${page.num} — ${page.label}`}
                className="group flex items-center gap-2 focus:outline-none"
              >
                <span
                  className={`font-mono text-xs transition-opacity ${
                    isCurrent
                      ? 'font-semibold text-white opacity-100'
                      : 'text-zinc-400 opacity-0 group-hover:opacity-100'
                  }`}
                >
                  {page.num}
                </span>
                <span
                  className={`block rounded-full transition-all duration-300 ${
                    isCurrent
                      ? 'h-7 w-1.5 bg-[#FF4D4D]'
                      : 'h-2 w-1.5 bg-zinc-700 group-hover:bg-zinc-400'
                  }`}
                />
              </button>
            );
          })}
        </aside>

        <main>
          {/* ==============================================================
              PAGE 01: TELEMETRY & CRYPTOGRAPHIC PIPELINE
          =============================================================== */}
          <ScrollPageSection id="page-1" watermark="TELEMETRY">
            <div className="space-y-7">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="inline-block rounded-full border border-white/[0.1] bg-[#131316] px-3 py-1 font-mono text-xs uppercase tracking-widest text-zinc-400">
                    01 / 03 • Control Plane
                  </span>
                  <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                    Zero-Trust Distributed Queue
                  </h2>
                  <p className="mt-1 text-sm text-zinc-400">
                    HMAC-SHA256 signed payloads, Lua rate limiting, and atomic Redis BLMOVE workers.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToPage('page-2')}
                  className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#131316] px-4 py-2 font-mono text-xs text-zinc-200 transition hover:border-white/30 hover:text-white"
                >
                  <span>02 Dispatch</span>
                  <ArrowDown className="h-3.5 w-3.5 text-[#FF4D4D]" />
                </button>
              </div>

              <StaggerGrid
                staggerDelay={0.055}
                className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-6"
              >
                <StaggerItem>
                  <StatCard
                    label="Pending"
                    value={metrics.queues.pending}
                    subtext="jobs:pending"
                    accent="sky"
                    icon={Inbox}
                    isSelected={statusFilter === 'pending'}
                    onClick={() => handleKpiClick('pending')}
                  />
                </StaggerItem>
                <StaggerItem>
                  <StatCard
                    label="Processing"
                    value={metrics.queues.processing}
                    subtext="BLMOVE active"
                    accent="amber"
                    icon={Activity}
                    isSelected={statusFilter === 'processing'}
                    onClick={() => handleKpiClick('processing')}
                  />
                </StaggerItem>
                <StaggerItem>
                  <StatCard
                    label="Delayed"
                    value={metrics.queues.delayed}
                    subtext="ZSET scheduled"
                    accent="indigo"
                    icon={Clock}
                    isSelected={statusFilter === 'delayed'}
                    onClick={() => handleKpiClick('delayed')}
                  />
                </StaggerItem>
                <StaggerItem>
                  <StatCard
                    label="Completed"
                    value={metrics.totals.completed}
                    subtext={`${metrics.totals.retried} retried`}
                    accent="emerald"
                    icon={CheckCircle2}
                    isSelected={statusFilter === 'completed'}
                    onClick={() => handleKpiClick('completed')}
                  />
                </StaggerItem>
                <StaggerItem>
                  <StatCard
                    label="DLQ"
                    value={metrics.queues.dlq}
                    subtext={`${metrics.totals.failed} failed`}
                    accent="rose"
                    icon={Skull}
                    isSelected={statusFilter === 'dlq'}
                    onClick={() => handleKpiClick('dlq')}
                  />
                </StaggerItem>
                <StaggerItem>
                  <StatCard
                    label="Tampered"
                    value={metrics.totals.tampered}
                    subtext="HMAC rejected"
                    accent="rose"
                    icon={ShieldAlert}
                    isSelected={statusFilter === 'tampered'}
                    onClick={() => handleKpiClick('tampered')}
                  />
                </StaggerItem>
              </StaggerGrid>

              <SlideReveal delay={0.1}>
                <PipelineVisualizer
                  pulsedStages={pulsedStages}
                  throughputPerMin={throughputPerMin}
                  rateLimitInfo={rateLimitInfo}
                />
              </SlideReveal>
            </div>
          </ScrollPageSection>

          {/* ==============================================================
              PAGE 02: SIGNED JOB PRODUCER & CHAOS SIMULATOR
          =============================================================== */}
          <ScrollPageSection
            id="page-2"
            watermark="DISPATCH"
            className="border-t border-white/[0.08]"
          >
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="inline-block rounded-full border border-white/[0.1] bg-[#131316] px-3 py-1 font-mono text-xs uppercase tracking-widest text-zinc-400">
                    02 / 03 • Producer &amp; Chaos
                  </span>
                  <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white">
                    Sign &amp; Enqueue Workloads
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToPage('page-3')}
                  className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#131316] px-4 py-2 font-mono text-xs text-zinc-200 transition hover:border-white/30 hover:text-white"
                >
                  <span>03 Observability</span>
                  <ArrowDown className="h-3.5 w-3.5 text-[#FF4D4D]" />
                </button>
              </div>

              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <SlideReveal axis="x" distance={-24} className="lg:col-span-7">
                  <JobSubmitForm
                    activeWorkers={metrics.workers.length}
                    onJobDispatched={handleJobDispatched}
                    onSecurityTrigger={() => pulseStage('security')}
                    onRateLimitUpdate={setRateLimitInfo}
                  />
                </SlideReveal>

                <SlideReveal
                  axis="x"
                  distance={24}
                  delay={0.08}
                  className="space-y-4 lg:col-span-5"
                >
                  <WorkerPoolPanel workers={metrics.workers} />
                  <SecurityAlertsFeed
                    alerts={metrics.securityAlerts}
                    onTestTriggered={() => pulseStage('security')}
                  />
                </SlideReveal>
              </div>
            </div>
          </ScrollPageSection>

          {/* ==============================================================
              PAGE 03: JOB INSPECTOR, WORKERS & SECURITY FEED
          =============================================================== */}
          <ScrollPageSection
            id="page-3"
            watermark="INSPECTOR"
            className="border-t border-white/[0.08]"
          >
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="inline-block rounded-full border border-white/[0.1] bg-[#131316] px-3 py-1 font-mono text-xs uppercase tracking-widest text-zinc-400">
                    03 / 03 • Live Observability
                  </span>
                  <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white">
                    Inspector &amp; DLQ Recovery
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#131316] p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStackRightPanels(false);
                      setRightTab('inspector');
                    }}
                    className={`rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition ${
                      !stackRightPanels && rightTab === 'inspector'
                        ? 'bg-[#FF4D4D]/15 text-white ring-1 ring-[#FF4D4D]/60'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Inspector ({unifiedJobs.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStackRightPanels(false);
                      setRightTab('workers');
                    }}
                    className={`rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition ${
                      !stackRightPanels && rightTab === 'workers'
                        ? 'bg-[#FF4D4D]/15 text-white ring-1 ring-[#FF4D4D]/60'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Workers ({metrics.workers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStackRightPanels(false);
                      setRightTab('security');
                    }}
                    className={`rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition ${
                      !stackRightPanels && rightTab === 'security'
                        ? 'bg-[#FF4D4D]/15 text-white ring-1 ring-[#FF4D4D]/60'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Security ({metrics.securityAlerts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStackRightPanels((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#19191E] px-2.5 py-1.5 font-mono text-xs text-zinc-300 hover:bg-[#222228]"
                  >
                    {stackRightPanels ? (
                      <>
                        <LayoutGrid className="h-3.5 w-3.5" />
                        Tabs
                      </>
                    ) : (
                      <>
                        <Layers className="h-3.5 w-3.5" />
                        Stack All
                      </>
                    )}
                  </button>
                </div>
              </div>

              <SlideReveal className="space-y-5">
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
              </SlideReveal>
            </div>
          </ScrollPageSection>
        </main>
      </div>
    </ScrollDirectionProvider>
  );
}