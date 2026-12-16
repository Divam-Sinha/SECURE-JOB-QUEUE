import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Inbox,
  Layers,
  LayoutGrid,
  Lock,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Skull,
} from 'lucide-react';
import {
  fetchAllJobs,
  fetchDlqJobs,
  submitJob,
  subscribeMetrics,
} from './api/client';
import {
  EXPO_OUT,
  MaskedLineReveal,
  OrbitalIrisSection,
  ReactiveGridBackdrop,
  ScrollDirectionProvider,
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
  { id: 'page-1', num: '01', code: 'TELEMETRY WIPE', label: 'Telemetry' },
  { id: 'page-2', num: '02', code: 'PRODUCER GATE', label: 'Dispatch' },
  { id: 'page-3', num: '03', code: 'OBSERVABILITY', label: 'Inspector' },
  { id: 'page-4', num: '04', code: 'ZERO-TRUST SHIELD', label: 'Security' },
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
  const [autoPlay, setAutoPlay] = useState(false);
  const [gridActivityCount, setGridActivityCount] = useState(0);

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

  const currentPageMeta =
    PAGES.find((p) => p.id === activePage) || PAGES[0];

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActivePage(entry.target.id);
          }
        }
      },
      { threshold: 0.4 }
    );

    for (const p of PAGES) {
      const el = document.getElementById(p.id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, []);

  const pulseStage = useCallback((stageId) => {
    setPulsedStages((prev) => ({ ...prev, [stageId]: true }));
    setGridActivityCount((c) => c + 1);
    setTimeout(() => {
      setPulsedStages((prev) => ({ ...prev, [stageId]: false }));
    }, 950);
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

  // HANDit-inspired Auto-Play Demo walkthrough across all 4 pages
  useEffect(() => {
    if (!autoPlay) return;

    let stepIndex = Math.max(
      0,
      PAGES.findIndex((p) => p.id === activePage)
    );

    const interval = setInterval(async () => {
      stepIndex = (stepIndex + 1) % PAGES.length;
      const target = PAGES[stepIndex];
      scrollToPage(target.id);

      if (target.id === 'page-1') {
        pulseStage('producer');
        setTimeout(() => pulseStage('security'), 250);
        setTimeout(() => pulseStage('redis'), 500);
        setTimeout(() => pulseStage('workers'), 750);
      } else if (target.id === 'page-2') {
        try {
          const res = await submitJob(
            {
              type: 'email',
              payload: {
                to: 'autoplay@example.com',
                subject: 'Auto-Play Demo Signed Workload',
                body: 'Dispatched automatically during kinetic showcase walkthrough.',
              },
              delayMs: 0,
              maxRetries: 2,
              timeoutMs: 5000,
            },
            { onRateLimitUpdate: setRateLimitInfo }
          );
          handleJobDispatched({
            ...res.job,
            payload: { demo: true },
            createdAt: new Date().toISOString(),
            attempts: 0,
          });
        } catch {
          // If backend API is offline during demo, still pulse visual stages
          pulseStage('producer');
          pulseStage('redis');
        }
      } else if (target.id === 'page-3') {
        loadJobs();
        setGridActivityCount((c) => c + 1);
      } else if (target.id === 'page-4') {
        pulseStage('security');
      }
    }, 5200);

    return () => clearInterval(interval);
  }, [autoPlay, activePage, handleJobDispatched, loadJobs, pulseStage]);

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

  const securityStats = useMemo(() => {
    const alerts = metrics.securityAlerts || [];
    const rateLimitBlocks = alerts.filter((a) =>
      String(a.type || a.category || '')
        .toLowerCase()
        .includes('rate_limit')
    ).length;
    const authBlocks = alerts.filter((a) => {
      const kind = String(a.type || a.category || '').toLowerCase();
      return kind.includes('auth') || kind.includes('key') || kind.includes('unauthorized');
    }).length;

    return {
      rateLimitBlocks,
      authBlocks,
      totalAlerts: alerts.length,
    };
  }, [metrics.securityAlerts]);

  function handleKpiClick(filterId) {
    setAutoPlay(false);
    setStatusFilter(filterId);
    setRightTab('inspector');
    scrollToPage('page-3');
  }

  return (
    <ScrollDirectionProvider>
      <div className="relative min-h-screen text-[#ecfdf5]">
        {/* Reactive 64px architectural forest grid */}
        <ReactiveGridBackdrop activityCount={gridActivityCount} />

        {/* HANDit-Inspired Frosted Forest Header */}
        <header className="sticky top-0 z-50 border-b border-[#b8f3c6]/[0.14] bg-[#081813]/85 backdrop-blur-xl">
          <motion.div
            style={{ scaleX }}
            className="absolute top-0 right-0 left-0 h-[2px] origin-left bg-[#b8f3c6]"
          />

          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-6">
            {/* Left: 4-square mint mark + Brand */}
            <div className="flex items-center gap-3">
              <div className="grid h-7 w-7 grid-cols-2 gap-1 rounded-md border border-[#b8f3c6]/25 bg-[#0d231c] p-1.5">
                <span className="rounded-[2px] bg-[#b8f3c6]" />
                <span className="rounded-[2px] bg-[#b8f3c6]/45" />
                <span className="rounded-[2px] bg-[#b8f3c6]/45" />
                <span className="rounded-[2px] bg-[#b8f3c6]" />
              </div>
              <span className="font-display text-lg font-bold tracking-tight text-white">
                Secure<span className="text-[#b8f3c6]">Queue</span>
              </span>
            </div>

            {/* Center: Stage Counter Badge + Direct Page Links */}
            <div className="hidden items-center gap-3 lg:flex">
              <div className="flex items-center gap-2.5">
                <span className="rounded border border-[#b8f3c6]/35 bg-[#0d231c] px-2.5 py-1 font-mono text-xs font-semibold text-white tabular-nums">
                  {currentPageMeta.num} / 04
                </span>
                <span className="font-mono text-xs tracking-widest text-[#b8f3c6]">
                  {currentPageMeta.code}
                </span>
              </div>

              <span className="h-4 w-px bg-[#b8f3c6]/20" aria-hidden="true" />

              <nav aria-label="Dashboard pages" className="flex items-center gap-1">
                {PAGES.map((page) => {
                  const isCurrent = activePage === page.id;
                  return (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() => {
                        setAutoPlay(false);
                        scrollToPage(page.id);
                      }}
                      className={`relative rounded-md px-2.5 py-1 font-mono text-xs transition ${
                        isCurrent
                          ? 'text-[#b8f3c6]'
                          : 'text-emerald-100/60 hover:text-white'
                      }`}
                    >
                      {isCurrent && (
                        <motion.span
                          layoutId="activePageTab"
                          transition={{ duration: 0.35, ease: EXPO_OUT }}
                          className="absolute inset-0 rounded-md border border-[#b8f3c6]/30 bg-[#b8f3c6]/10"
                        />
                      )}
                      <span className="relative z-10">{page.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Right: Interactive SSE Status + Mint Auto-Play Demo Pill */}
            <div className="flex items-center gap-3">
              <div className="group relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => streamControllerRef.current?.reconnect()}
                  title="Click to manually reconnect SSE stream"
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition ${
                    streamStatus === 'connected'
                      ? 'border-[#b8f3c6]/30 bg-[#0d231c] text-[#b8f3c6] hover:border-[#b8f3c6]/60'
                      : 'border-amber-400/45 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20'
                  }`}
                >
                  <span className="relative flex h-2 w-2">
                    <span
                      className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                        streamStatus === 'connected' ? 'bg-[#b8f3c6]' : 'bg-amber-400'
                      }`}
                    />
                    <span
                      className={`relative inline-flex h-2 w-2 rounded-full ${
                        streamStatus === 'connected' ? 'bg-[#b8f3c6]' : 'bg-amber-400'
                      }`}
                    />
                  </span>
                  <span>SSE {streamStatus}</span>
                  <RefreshCw className="h-3 w-3 opacity-75" />
                </button>

                <div
                  role="tooltip"
                  className="pointer-events-none absolute top-full right-0 mt-2 w-64 rounded-xl border border-[#b8f3c6]/25 bg-[#081813]/95 p-3 font-mono text-xs text-emerald-100/85 opacity-0 shadow-2xl transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                >
                  <p className="flex justify-between">
                    <span className="text-emerald-100/60">Last Heartbeat:</span>
                    <span className="tabular-nums text-white">
                      {lastHeartbeat || 'Waiting…'}
                    </span>
                  </p>
                  <p className="mt-1 flex justify-between">
                    <span className="text-emerald-100/60">Reconnects:</span>
                    <span className="tabular-nums text-white">{reconnectAttempts}</span>
                  </p>
                  <p className="mt-1.5 border-t border-[#b8f3c6]/15 pt-1.5 text-[#b8f3c6]">
                    Click pill to force reconnect
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAutoPlay((prev) => !prev)}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 font-mono text-xs font-semibold transition ${
                  autoPlay
                    ? 'bg-emerald-300 text-[#081813] shadow-[0_0_24px_-4px_rgba(184,243,198,0.7)]'
                    : 'bg-[#b8f3c6] text-[#081813] hover:bg-[#d2f9dc]'
                }`}
              >
                {autoPlay ? (
                  <>
                    <Pause className="h-3.5 w-3.5 fill-current" />
                    <span>Stop Demo</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Auto-Play Demo</span>
                  </>
                )}
              </button>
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
                onClick={() => {
                  setAutoPlay(false);
                  scrollToPage(page.id);
                }}
                title={`${page.num} — ${page.label}`}
                className="group flex items-center gap-2 focus:outline-none"
              >
                <span
                  className={`font-mono text-xs transition-opacity ${
                    isCurrent
                      ? 'font-semibold text-[#b8f3c6] opacity-100'
                      : 'text-emerald-100/50 opacity-0 group-hover:opacity-100'
                  }`}
                >
                  {page.num}
                </span>
                <span
                  className={`block rounded-full transition-all duration-300 ${
                    isCurrent
                      ? 'h-7 w-1.5 bg-[#b8f3c6] shadow-[0_0_12px_rgba(184,243,198,0.8)]'
                      : 'h-2 w-1.5 bg-[#b8f3c6]/25 group-hover:bg-[#b8f3c6]/60'
                  }`}
                />
              </button>
            );
          })}
        </aside>

        <main className="relative z-10">
          {/* ==============================================================
              PAGE 01: FULL-BLEED TELEMETRY & SINE-WAVE PIPELINE (max-w-7xl)
          =============================================================== */}
          <OrbitalIrisSection
            id="page-1"
            watermark="TELEMETRY"
            containerClass="max-w-7xl"
            isFirst
          >
            <div className="space-y-7">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <MaskedLineReveal>
                    <span className="inline-block rounded-full border border-[#b8f3c6]/25 bg-[#0d231c] px-3 py-1 font-mono text-xs uppercase tracking-widest text-[#b8f3c6]">
                      01 / 04 • Control Plane Telemetry
                    </span>
                  </MaskedLineReveal>

                  <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
                    <MaskedLineReveal
                      lines={['Zero-Trust', 'Distributed Job Queue']}
                      delay={0.05}
                    />
                  </h1>

                  <SlideReveal delay={0.16}>
                    <p className="mt-2 max-w-xl text-sm text-emerald-100/75">
                      HMAC-SHA256 signed envelopes, atomic Lua sliding-window rate
                      limiting, and concurrent Redis BLMOVE workers.
                    </p>
                  </SlideReveal>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToPage('page-2')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#b8f3c6]/25 bg-[#0d231c] px-4 py-2 font-mono text-xs text-[#b8f3c6] transition hover:border-[#b8f3c6]/60 hover:bg-[#122e25]"
                >
                  <span>02 Dispatch</span>
                  <ArrowDown className="h-3.5 w-3.5" />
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
          </OrbitalIrisSection>

          {/* ==============================================================
              PAGE 02: 2-COLUMN SIGNED PRODUCER & LIVE FEEDBACK (max-w-6xl)
          =============================================================== */}
          <OrbitalIrisSection
            id="page-2"
            watermark="DISPATCH"
            containerClass="max-w-6xl"
          >
            <div className="space-y-6 border-t border-[#b8f3c6]/[0.1] pt-10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <MaskedLineReveal>
                    <span className="inline-block rounded-full border border-[#b8f3c6]/25 bg-[#0d231c] px-3 py-1 font-mono text-xs uppercase tracking-widest text-[#b8f3c6]">
                      02 / 04 • Producer &amp; Chaos Simulation
                    </span>
                  </MaskedLineReveal>

                  <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                    <MaskedLineReveal
                      lines={['Sign & Enqueue Workloads']}
                      delay={0.05}
                    />
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToPage('page-3')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#b8f3c6]/25 bg-[#0d231c] px-4 py-2 font-mono text-xs text-[#b8f3c6] transition hover:border-[#b8f3c6]/60 hover:bg-[#122e25]"
                >
                  <span>03 Inspector</span>
                  <ArrowDown className="h-3.5 w-3.5" />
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
          </OrbitalIrisSection>

          {/* ==============================================================
              PAGE 03: JOB INSPECTOR & DLQ RECOVERY (max-w-6xl)
          =============================================================== */}
          <OrbitalIrisSection
            id="page-3"
            watermark="INSPECTOR"
            containerClass="max-w-6xl"
          >
            <div className="space-y-6 border-t border-[#b8f3c6]/[0.1] pt-10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <MaskedLineReveal>
                    <span className="inline-block rounded-full border border-[#b8f3c6]/25 bg-[#0d231c] px-3 py-1 font-mono text-xs uppercase tracking-widest text-[#b8f3c6]">
                      03 / 04 • Live Observability &amp; DLQ Recovery
                    </span>
                  </MaskedLineReveal>

                  <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                    <MaskedLineReveal
                      lines={['Inspector & Quarantine Replay']}
                      delay={0.05}
                    />
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#b8f3c6]/[0.14] bg-[#0d231c] p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setStackRightPanels(false);
                        setRightTab('inspector');
                      }}
                      className={`rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition tabular-nums ${
                        !stackRightPanels && rightTab === 'inspector'
                          ? 'bg-[#b8f3c6]/15 text-[#b8f3c6] ring-1 ring-[#b8f3c6]/50'
                          : 'text-emerald-100/65 hover:text-white'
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
                      className={`rounded-lg px-3 py-1.5 font-mono text-xs font-medium transition tabular-nums ${
                        !stackRightPanels && rightTab === 'workers'
                          ? 'bg-[#b8f3c6]/15 text-[#b8f3c6] ring-1 ring-[#b8f3c6]/50'
                          : 'text-emerald-100/65 hover:text-white'
                      }`}
                    >
                      Workers ({metrics.workers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setStackRightPanels((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#b8f3c6]/20 bg-[#122e25] px-2.5 py-1.5 font-mono text-xs text-[#b8f3c6] hover:bg-[#183b30]"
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

                  <button
                    type="button"
                    onClick={() => scrollToPage('page-4')}
                    className="inline-flex items-center gap-2 rounded-full border border-[#b8f3c6]/25 bg-[#0d231c] px-4 py-2 font-mono text-xs text-[#b8f3c6] transition hover:border-[#b8f3c6]/60 hover:bg-[#122e25]"
                  >
                    <span>04 Security</span>
                    <ArrowDown className="h-3.5 w-3.5" />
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
              </SlideReveal>
            </div>
          </OrbitalIrisSection>

          {/* ==============================================================
              PAGE 04: DEDICATED ZERO-TRUST SECURITY & AUDIT FEED (max-w-6xl)
          =============================================================== */}
          <OrbitalIrisSection
            id="page-4"
            watermark="SECURITY"
            containerClass="max-w-6xl"
            isLast
          >
            <div className="space-y-6 border-t border-[#b8f3c6]/[0.1] pt-10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <MaskedLineReveal>
                    <span className="inline-block rounded-full border border-[#b8f3c6]/25 bg-[#0d231c] px-3 py-1 font-mono text-xs uppercase tracking-widest text-[#b8f3c6]">
                      04 / 04 • Zero-Trust Guardrails &amp; Audit Feed
                    </span>
                  </MaskedLineReveal>

                  <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                    <MaskedLineReveal
                      lines={['Security Perimeter & Intrusion Log']}
                      delay={0.05}
                    />
                  </h2>

                  <SlideReveal delay={0.14}>
                    <p className="mt-2 max-w-xl text-sm text-emerald-100/75">
                      Live telemetry for HMAC-SHA256 payload verification, Lua
                      sliding-window rate limits, and API key perimeter rejections.
                    </p>
                  </SlideReveal>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToPage('page-1')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#b8f3c6]/25 bg-[#0d231c] px-4 py-2 font-mono text-xs text-[#b8f3c6] transition hover:border-[#b8f3c6]/60 hover:bg-[#122e25]"
                >
                  <span>01 Telemetry</span>
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
              </div>

              <StaggerGrid
                staggerDelay={0.055}
                className="grid grid-cols-1 gap-3.5 sm:grid-cols-3"
              >
                <StaggerItem>
                  <StatCard
                    label="HMAC Tampered"
                    value={metrics.totals.tampered}
                    subtext="Signature mismatch rejected"
                    accent="rose"
                    icon={ShieldAlert}
                  />
                </StaggerItem>
                <StaggerItem>
                  <StatCard
                    label="Rate Limit Blocks"
                    value={securityStats.rateLimitBlocks}
                    subtext="Lua sliding-window HTTP 429"
                    accent="amber"
                    icon={Activity}
                  />
                </StaggerItem>
                <StaggerItem>
                  <StatCard
                    label="Audit Events"
                    value={securityStats.totalAlerts}
                    subtext={`${securityStats.authBlocks} auth / key blocks`}
                    accent="sky"
                    icon={Lock}
                  />
                </StaggerItem>
              </StaggerGrid>

              <SlideReveal delay={0.1}>
                <SecurityAlertsFeed
                  alerts={metrics.securityAlerts}
                  onTestTriggered={() => pulseStage('security')}
                />
              </SlideReveal>
            </div>
          </OrbitalIrisSection>
        </main>
      </div>
    </ScrollDirectionProvider>
  );
}