import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  ArrowRight,
  Brain,
  Check,
  Clipboard,
  Cpu,
  Database,
  ExternalLink,
  GitBranch,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Terminal,
  X,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fetchIncidents, fetchModelStatus } from '@/lib/api'
import { useTheme } from '@/lib/hooks/useTheme'
import type { Incident } from '@/types'

const incidentFallback: Incident[] = [
  { id: 'INC-01', title: 'Null reference in order handler', description: 'Order placement fails while reading missing order state.' },
  { id: 'INC-02', title: 'SQLite lock contention', description: 'Order writes are delayed and concurrent requests can time out.' },
  { id: 'INC-03', title: 'Missing payment configuration', description: 'Order handling fails when payment gateway configuration is absent.' },
  { id: 'INC-04', title: 'Memory growth per request', description: 'Order traffic retains unnecessary request state.' },
  { id: 'INC-05', title: 'Authentication failure spike', description: 'Order tokens are rejected as expired.' },
  { id: 'INC-06', title: 'Slow dependency', description: 'A simulated external payment call stalls order handling.' },
  { id: 'INC-07', title: 'Pagination boundary error', description: 'A page can omit an item at a boundary.' },
  { id: 'INC-08', title: 'Concurrent stock update', description: 'Simultaneous orders can overwrite stock updates.' },
]

const chartData = [
  { time: '10:00', errors: 2 },
  { time: '10:05', errors: 3 },
  { time: '10:10', errors: 2 },
  { time: '10:15', errors: 5 },
  { time: '10:20', errors: 4 },
  { time: '10:25', errors: 11 },
  { time: '10:30', errors: 16 },
  { time: '10:35', errors: 9 },
  { time: '10:40', errors: 5 },
]

const endpointRows = [
  { method: 'POST', path: '/api/investigations', description: 'Start an investigation' },
  { method: 'GET', path: '/api/investigations/{id}/stream', description: 'Stream investigation events (SSE)' },
  { method: 'GET', path: '/api/models/status', description: 'Check configured model services' },
  { method: 'GET', path: '/api/logs', description: 'Read and filter bundled logs' },
]

function NavigationBar() {
  const { theme, toggleTheme } = useTheme()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5 sm:gap-3 text-text-primary no-underline shrink-0" aria-label="Incident Agent home">
          <img src="/favicon.png" alt="Logo" className="h-8 w-8 rounded-lg border border-border shrink-0" />
          <span className="text-sm font-semibold tracking-tight whitespace-nowrap">
            Incident Agent
          </span>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Main navigation">
          <Link className="hidden rounded-md px-3 py-2 text-sm text-text-secondary no-underline transition-colors hover:bg-surface hover:text-text-primary md:inline-flex" to="/logs">
            Log Explorer
          </Link>
          <Link className="hidden rounded-md px-3 py-2 text-sm text-text-secondary no-underline transition-colors hover:bg-surface hover:text-text-primary md:inline-flex" to="/code">
            Source & Git
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface text-text-secondary transition-colors hover:text-text-primary shrink-0"
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          </button>
          <Link
            to="/investigate"
            className="inline-flex h-9 items-center gap-1.5 sm:gap-2 rounded-md bg-accent px-3 text-xs sm:text-sm font-semibold text-white no-underline transition-colors hover:bg-accent-hover sm:px-4 whitespace-nowrap shrink-0"
          >
            <span>Launch Console</span>
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface text-text-secondary transition-colors hover:text-text-primary md:hidden shrink-0"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
          </button>
        </nav>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-border bg-background-raised px-4 py-3 space-y-1 md:hidden">
          <Link
            to="/investigate"
            onClick={() => setMobileMenuOpen(false)}
            className="block rounded-md px-3 py-2 text-sm font-medium text-text-primary no-underline hover:bg-surface"
          >
            Investigate Console
          </Link>
          <Link
            to="/logs"
            onClick={() => setMobileMenuOpen(false)}
            className="block rounded-md px-3 py-2 text-sm font-medium text-text-secondary no-underline hover:bg-surface hover:text-text-primary"
          >
            Log Explorer
          </Link>
          <Link
            to="/code"
            onClick={() => setMobileMenuOpen(false)}
            className="block rounded-md px-3 py-2 text-sm font-medium text-text-secondary no-underline hover:bg-surface hover:text-text-primary"
          >
            Source & Git
          </Link>
        </div>
      )}
    </header>
  )
}

function ConsolePreview() {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background-raised shadow-md dark:shadow-none">
      {/* Terminal Window Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-status-error/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-status-warning/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-status-success/70" />
          </div>
          <span className="truncate font-mono text-xs font-medium text-text-primary">
            INC-07 · Pagination Boundary Error
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-status-warning-border bg-status-warning-bg px-2 py-0.5 font-mono text-[11px] font-medium text-status-warning shrink-0">
          <span className="h-1.5 w-1.5 rounded-full bg-status-warning" />
          ILLUSTRATIVE SAMPLE
        </span>
      </div>

      <div className="grid gap-0 lg:grid-cols-[1.08fr_0.92fr]">
        {/* Left: ReAct Thought Trace + Sparkline */}
        <div className="min-w-0 border-b border-border p-4 lg:border-b-0 lg:border-r space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              ReAct Diagnostic Trace
            </span>
            <span className="font-mono text-[11px] text-text-muted">sample_app.jsonl</span>
          </div>

          <div className="space-y-2 rounded-lg border border-border bg-surface/60 p-3 font-mono text-[11px] leading-relaxed">
            <div className="flex items-start gap-2">
              <span className="text-text-muted shrink-0">01</span>
              <span className="text-text-secondary break-words">
                <span className="text-accent font-semibold">[LOG]</span> WARN: Pagination returned unexpected item count on GET /orders?page=4
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-text-muted shrink-0">02</span>
              <span className="text-text-secondary break-words">
                <span className="text-accent font-semibold">[TOOL: search_code]</span> Located <code className="text-text-primary">paginate()</code> in <code className="text-text-primary">sample_app/incidents.py</code>
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-text-muted shrink-0">03</span>
              <span className="text-text-secondary break-words">
                <span className="text-accent font-semibold">[TOOL: git_log]</span> Correlated recent commit touching slice offset bounds
              </span>
            </div>
            <div className="flex items-start gap-2 rounded bg-status-error-bg px-2 py-1">
              <span className="text-status-error shrink-0">04</span>
              <span className="text-status-error break-words">
                <strong>[ROOT CAUSE]</strong> Slice offset exceeds bounds when page &gt; 1
              </span>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Error Velocity · Sample
              </span>
              <span className="font-mono text-[11px] text-text-muted">Illustrative</span>
            </div>
            <div className="h-24 w-full" role="img" aria-label="Illustrative error count chart with a spike around 10:30">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="landing-error-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--accent))" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="hsl(var(--accent))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="time" tick={{ fill: 'hsl(var(--text-muted))', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'hsl(var(--text-muted))', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--bg-raised))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                      color: 'hsl(var(--text-primary))',
                      fontSize: 12,
                    }}
                  />
                  <Area type="monotone" dataKey="errors" name="Errors" stroke="hsl(var(--accent))" strokeWidth={2} fill="url(#landing-error-fill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Right: Evidence Anchors & Suggested Fix */}
        <div className="min-w-0 p-4 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            {/* Confidence Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="uppercase tracking-wider text-text-muted font-semibold">
                  Evidence Verification
                </span>
                <span className="text-status-success font-semibold">Repo Verified</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                <div className="h-full w-4/5 rounded-full bg-accent" />
              </div>
            </div>

            {/* Verifiable Evidence Anchors */}
            <div className="space-y-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Cited Evidence Anchors
              </p>
              <div className="space-y-1.5 font-mono text-[11px]">
                <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5">
                  <span className="truncate text-text-primary">sample_app/incidents.py</span>
                  <span className="shrink-0 text-accent">paginate()</span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5">
                  <span className="truncate text-text-primary">sample_app.jsonl</span>
                  <span className="shrink-0 text-status-warning">WARN / ERROR</span>
                </div>
              </div>
            </div>

            {/* Suggested Fix Preview */}
            <div className="space-y-1.5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Suggested Fix (Review Only)
              </p>
              <div className="rounded-md border border-border bg-surface p-2.5 font-mono text-[11px] leading-relaxed">
                <div className="text-rose-600 dark:text-rose-400">- return items[offset:offset + limit]</div>
                <div className="text-emerald-600 dark:text-emerald-400">+ return items[max(0, offset):offset + limit]</div>
              </div>
            </div>
          </div>

          <Link
            to="/investigate"
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-border bg-surface text-xs font-semibold text-text-primary no-underline transition-colors hover:border-accent hover:text-accent"
          >
            <span>Open Live Investigator</span>
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  )
}

function HeroSection() {
  return (
    <section id="sandbox" className="py-16 lg:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14 lg:px-8">
        <div>
          <div className="mb-6 inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-border bg-surface px-3 py-1.5 text-xs text-text-secondary">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            <span>Incident reasoning engine</span>
            <span className="text-text-muted">·</span>
            <span>Gemini Flash + FAISS RAG</span>
          </div>
          <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight text-text-primary sm:text-5xl lg:text-6xl">
            Diagnose production failures{' '}
            <span className="text-accent">before customers notice.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-text-secondary sm:text-lg">
            Cluster related telemetry, correlate stack traces with repository and Git context, and get an evidence-backed diagnosis with actionable next steps.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/investigate"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-accent px-5 text-sm font-semibold text-white no-underline transition-colors hover:bg-accent-hover"
            >
              Launch Autonomous Investigator
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link
              to="/logs"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-surface px-5 text-sm font-semibold text-text-primary no-underline transition-colors hover:bg-surface-hover"
            >
              <Terminal size={16} aria-hidden="true" />
              Inspect Log Stream
            </Link>
          </div>
          <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs text-text-muted">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-status-success" /> Evidence references</span>
            <span className="inline-flex items-center gap-1.5"><Search size={14} className="text-accent" /> Source and Git search</span>
            <span className="inline-flex items-center gap-1.5"><Activity size={14} className="text-accent" /> HDFS-only anomaly model</span>
          </div>
          <p className="mt-4 max-w-2xl text-xs leading-5 text-text-muted">
            Accepted logs: .txt, .log, .jsonl, or pasted plain text (up to 5 MB). Local anomaly scoring applies only to HDFS block-session logs; other log formats can still use general investigation. Error screenshots are also supported as PNG, JPEG, GIF, or WebP (up to 10 MB; Gemini required).
          </p>
        </div>
        <ConsolePreview />
      </div>
    </section>
  )
}

function CapabilityStrip() {
  const items = [
    {
      value: '6 Categories',
      label: 'LOG FORMATS & ERRORS',
      detail: 'Code tracebacks, DB failures, HTTP 5xx, 3rd-party APIs, security spikes, JSON/XML parse errors',
    },
    {
      value: '8 Scenarios',
      label: 'REPRODUCIBLE SANDBOX',
      detail: 'Built-in INC-01 through INC-08 failure modes in sample_app for end-to-end testing',
    },
    {
      value: 'Offline Ready',
      label: 'RULE & CACHE FALLBACK',
      detail: 'Deterministic rule engine and signature cache keep diagnostics running without cloud access',
    },
    {
      value: 'Multi-Modal',
      label: 'LOGS & SCREENSHOTS',
      detail: 'Accepts .log, .jsonl, .txt (up to 5 MB) plus PNG, JPEG, GIF, and WebP error screenshots',
    },
  ]

  return (
    <section className="border-t border-border bg-background-raised/60 py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => (
            <div key={item.label} className="space-y-1.5 border-l-2 border-accent/40 pl-4">
              <div className="text-2xl font-bold tracking-tight text-text-primary font-mono">
                {item.value}
              </div>
              <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                {item.label}
              </div>
              <p className="text-xs leading-relaxed text-text-muted">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function ArchitectureGrid() {
  const capabilities = [
    {
      num: '01',
      icon: Brain,
      eyebrow: 'AUTONOMOUS REASONING',
      title: 'ReAct AI Agent with Rule & Cache Fallback',
      description: 'Uses Google Gemini Flash with tool-calling to inspect logs and source context, backed by a deterministic rule engine and signature cache when offline.',
      detail: 'Every finding cites line numbers from your logs.',
      tag: 'GEMINI + OFFLINE ENGINE',
    },
    {
      num: '02',
      icon: Database,
      eyebrow: 'TELEMETRY RETRIEVAL',
      eyebrowColor: 'text-accent',
      title: 'FAISS Documentation RAG',
      description: 'In-memory FAISS index built from TF-IDF vectors over the project README and incident catalog to ground investigations in documented patterns.',
      detail: 'Local index scoped to bundled project documentation.',
      tag: 'FAISS + TF-IDF',
    },
    {
      num: '03',
      icon: GitBranch,
      eyebrow: 'REPOSITORY CONTEXT',
      title: 'Source & Git Forensics',
      description: 'Inspect repository files, search code symbols, and audit recent Git commits with unified diffs directly inside the Source & Git Inspector.',
      detail: 'Read-only inspection; never auto-modifies your code.',
      tag: 'GIT DIFF + SOURCE VIEW',
    },
    {
      num: '04',
      icon: Cpu,
      eyebrow: 'ANOMALY SIGNALS',
      title: 'Drain3 / Random Forest Classification',
      description: 'Local ML anomaly detector trained on HDFS block-session logs to rank suspicious sequences alongside an optional external ranking service.',
      detail: 'Scoped to HDFS logs; general logs bypass ML scoring cleanly.',
      tag: 'ML LINE RANKING',
    },
  ]

  return (
    <section id="architecture" className="border-y border-border bg-surface/40 py-16 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
              Diagnostic Subsystem Architecture
            </p>
            <h2 className="mt-2.5 text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">
              Engineered for reviewable, evidence-backed precision.
            </h2>
          </div>
          <p className="max-w-md text-sm leading-6 text-text-secondary">
            Every subsystem below is implemented in this workspace with explicit verification guardrails and transparent confidence scoring.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          {capabilities.map((capability) => {
            const Icon = capability.icon
            return (
              <article
                key={capability.title}
                className="group flex flex-col justify-between rounded-xl border border-border bg-background-raised p-5 shadow-sm transition-colors hover:border-border-hover dark:shadow-none sm:p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-accent">
                      <Icon size={19} aria-hidden="true" />
                    </div>
                    <span className="rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-text-secondary">
                      {capability.tag}
                    </span>
                  </div>
                  <p className="mt-5 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                    {capability.num} / {capability.eyebrow}
                  </p>
                  <h3 className="mt-1.5 text-lg font-semibold text-text-primary">{capability.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-text-secondary">{capability.description}</p>
                </div>
                <p className="mt-5 border-t border-border pt-3 font-mono text-[11px] text-text-muted">
                  {capability.detail}
                </p>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function TriageComparison() {
  return (
    <section className="py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
            Before vs. After Incident Agent
          </p>
          <h2 className="mt-2.5 text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">
            Stop digging through scattered log tabs.
          </h2>
          <p className="mt-3 text-sm leading-6 text-text-secondary sm:text-base">
            Turn raw tracebacks, JSONL streams, or error screenshots into a structured root-cause report in one workspace.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {/* Traditional Manual Triage */}
          <div className="rounded-xl border border-border bg-background-raised p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-status-error">
                Manual Log Triage
              </span>
              <span className="font-mono text-[11px] text-text-muted">Context Switching</span>
            </div>
            <ul className="space-y-2.5 font-mono text-xs text-text-secondary list-none p-0 m-0">
              <li className="flex items-start gap-2">
                <span className="text-status-error shrink-0">&gt;</span>
                <span>Manually grepping thousands of INFO lines to isolate the primary exception</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-status-error shrink-0">&gt;</span>
                <span>Switching between log files, stack traces, and git log in separate terminals</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-status-error shrink-0">&gt;</span>
                <span>Missing secondary failures buried behind the first error</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-status-error shrink-0">&gt;</span>
                <span>Writing up incident summaries and remediation steps from scratch</span>
              </li>
            </ul>
          </div>

          {/* Incident Agent Workflow */}
          <div className="rounded-xl border border-accent/40 bg-background-raised p-5 sm:p-6 space-y-4 shadow-sm dark:shadow-none">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                Incident Agent Diagnosis
              </span>
              <span className="font-mono text-[11px] text-status-success">Evidence-Backed</span>
            </div>
            <ul className="space-y-2.5 font-mono text-xs text-text-secondary list-none p-0 m-0">
              <li className="flex items-start gap-2">
                <span className="text-accent shrink-0">&gt;</span>
                <span>Streams ReAct thoughts &amp; tool calls in real time via SSE</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-accent shrink-0">&gt;</span>
                <span>Extracts exact failing line numbers, file paths, and function names</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-accent shrink-0">&gt;</span>
                <span>Separates primary root cause from secondary incidents automatically</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-accent shrink-0">&gt;</span>
                <span>Verifies citations against repo/log content to flag unverified claims</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

function IncidentSandbox() {
  const [selectedIncidentId, setSelectedIncidentId] = useState('INC-07')
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const { data: incidentData, isError: incidentsUnavailable } = useQuery({
    queryKey: ['landingIncidents'],
    queryFn: fetchIncidents,
    staleTime: 60_000,
  })
  const { data: modelStatus, isPending: checkingStatus, isError: statusUnavailable } = useQuery({
    queryKey: ['modelStatus'],
    queryFn: fetchModelStatus,
    refetchInterval: 30_000,
  })

  const incidents = incidentData?.length ? incidentData : incidentFallback
  const selectedIncident = incidents.find((incident) => incident.id === selectedIncidentId) ?? incidents[0]
  const command = `python -m sample_app.traffic --url http://127.0.0.1:8001 --incident ${selectedIncident.id}`

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(command)
      setCopyState('copied')
    } catch {
      setCopyState('error')
    }
  }

  const apiStatus = checkingStatus
    ? 'Checking API'
    : statusUnavailable
      ? 'API unavailable'
      : modelStatus
        ? 'API connected'
        : 'API unavailable'

  return (
    <section id="sandbox" className="py-16 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">Incident simulation sandbox</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">Explore a reproducible failure mode.</h2>
            <p className="mt-4 max-w-xl text-base leading-7 text-text-secondary">
              Select one of the sample app’s eight incident modes to update the local traffic command. Start the sample API separately before running it.
            </p>

            <label htmlFor="incident-select" className="mt-7 block text-sm font-medium text-text-primary">Incident scenario</label>
            <select
              id="incident-select"
              value={selectedIncident.id}
              onChange={(event) => {
                setSelectedIncidentId(event.target.value)
                setCopyState('idle')
              }}
              className="mt-2 h-11 w-full rounded-md border border-border bg-background-raised px-3 text-sm text-text-primary outline-none focus:border-accent"
            >
              {incidents.map((incident) => (
                <option key={incident.id} value={incident.id}>{incident.id} · {incident.title}</option>
              ))}
            </select>
            <p className="mt-2 min-h-5 text-sm text-text-muted">{selectedIncident.description}</p>
            {incidentsUnavailable && (
              <p className="mt-1 text-xs text-text-muted">The API is unavailable; using the bundled incident catalog.</p>
            )}

            <div className="terminal-surface mt-5 overflow-hidden rounded-lg">
              <div className="flex items-center justify-between border-b border-slate-700 px-3 py-2">
                <span className="inline-flex items-center gap-2 text-xs text-slate-300"><Terminal size={14} /> PowerShell / terminal</span>
                <button
                  type="button"
                  onClick={copyCommand}
                  className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
                >
                  {copyState === 'copied' ? <Check size={13} /> : <Clipboard size={13} />}
                  {copyState === 'copied' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <code className="block overflow-x-auto px-4 py-4 font-mono text-xs leading-6 text-slate-100 sm:text-sm">{command}</code>
            </div>
            {copyState === 'error' && (
              <p role="status" className="mt-2 text-xs text-status-warning">Could not access the clipboard. Select and copy the command above.</p>
            )}
            {copyState === 'copied' && <p role="status" className="mt-2 text-xs text-status-success">Command copied to clipboard.</p>}

            <div className="mt-6 flex flex-wrap items-center gap-2 text-xs">
              <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 ${modelStatus
                ? 'border-status-success-border bg-status-success-bg text-status-success'
                : statusUnavailable
                  ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                  : 'border-border bg-surface text-text-muted'
                }`}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {apiStatus}
              </span>
              {modelStatus && <span className="text-text-muted">{modelStatus.active_provider} · {modelStatus.active_model}</span>}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-background-raised shadow-sm dark:shadow-none">
            <div className="border-b border-border px-5 py-4">
              <h3 className="text-sm font-semibold text-text-primary">Available API endpoints</h3>
              <p className="mt-1 text-xs text-text-muted">Backend routes used by the current application</p>
            </div>
            <div className="divide-y divide-border">
              {endpointRows.map((endpoint) => (
                <div key={endpoint.path} className="grid gap-1 px-5 py-3 sm:grid-cols-[48px_minmax(0,1fr)] sm:gap-3">
                  <span className={`font-mono text-[10px] font-semibold ${endpoint.method === 'POST' ? 'text-status-warning' : 'text-status-success'
                    }`}>{endpoint.method}</span>
                  <div className="min-w-0">
                    <code className="break-all font-mono text-xs text-text-primary">{endpoint.path}</code>
                    <p className="mt-1 text-xs text-text-muted">{endpoint.description}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-border bg-surface/50 px-5 py-3 text-xs text-text-muted">
              The log viewer reads bundled sample logs; this is not live telemetry ingestion.
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function SiteFooter() {
  return (
    <footer className="border-t border-border bg-background-raised/70 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-5">
          {/* Brand Info (2 cols) */}
          <div className="lg:col-span-2 space-y-4">
            <Link to="/" className="flex items-center gap-2.5 text-text-primary no-underline group">
              <img src="/favicon.png" alt="Logo" className="h-8 w-8 rounded-lg border border-border shrink-0 shadow-sm" />
              <span className="text-base font-semibold tracking-tight text-text-primary">
                Incident Agent
              </span>
            </Link>
            <p className="text-sm text-text-secondary leading-relaxed max-w-sm">
              Autonomous, evidence-grounded incident investigation and root-cause analysis for modern engineering teams.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-mono text-text-muted">
              <span className="h-2 w-2 rounded-full bg-status-success animate-pulse" />
              <span>All Systems Operational</span>
            </div>
          </div>

          {/* Column 1: Platform & Tools */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-primary font-mono">Platform</p>
            <ul className="space-y-2 text-sm list-none p-0 m-0">
              <li>
                <Link to="/investigate" className="text-text-secondary hover:text-text-primary no-underline transition-colors">
                  Investigation Console
                </Link>
              </li>
              <li>
                <Link to="/logs" className="text-text-secondary hover:text-text-primary no-underline transition-colors">
                  Log Explorer
                </Link>
              </li>
              <li>
                <Link to="/code" className="text-text-secondary hover:text-text-primary no-underline transition-colors">
                  Source & Git Inspector
                </Link>
              </li>
              <li>
                <a href="#sandbox" className="text-text-secondary hover:text-text-primary no-underline transition-colors">
                  Simulation Sandbox
                </a>
              </li>
            </ul>
          </div>

          {/* Column 2: Architecture */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-primary font-mono">Architecture</p>
            <ul className="space-y-2 text-sm list-none p-0 m-0">
              <li>
                <a href="#architecture" className="text-text-secondary hover:text-text-primary no-underline transition-colors">
                  ReAct Reasoning Engine
                </a>
              </li>
              <li>
                <Link to="/investigate" className="text-text-secondary hover:text-text-primary no-underline transition-colors">
                  Offline Rule Fallback
                </Link>
              </li>
              <li>
                <Link to="/investigate" className="text-text-secondary hover:text-text-primary no-underline transition-colors">
                  Diagnosis Signature Cache
                </Link>
              </li>
              <li>
                <Link to="/logs" className="text-text-secondary hover:text-text-primary no-underline transition-colors">
                  Multi-Format Normalizer
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Developers & API */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-primary font-mono">Developers</p>
            <ul className="space-y-2 text-sm list-none p-0 m-0">
              <li>
                <a
                  href="https://github.com/aryaman0406/LogAnalyzer"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-text-secondary hover:text-text-primary no-underline transition-colors flex items-center gap-1.5"
                >
                  <span>GitHub Repository</span>
                  <ExternalLink size={12} className="text-text-muted" />
                </a>
              </li>
              <li>
                <a
                  href="http://127.0.0.1:8000/docs"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-text-secondary hover:text-text-primary no-underline transition-colors flex items-center gap-1.5"
                >
                  <span>FastAPI Swagger Docs</span>
                  <ExternalLink size={12} className="text-text-muted" />
                </a>
              </li>
              <li>
                <a
                  href="http://127.0.0.1:8000/api/models/status"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-text-secondary hover:text-text-primary no-underline transition-colors flex items-center gap-1.5"
                >
                  <span>API Telemetry Health</span>
                  <ExternalLink size={12} className="text-text-muted" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-text-muted">
          <p>© {new Date().getFullYear()} Incident Agent. Designed for mission-critical reliability.</p>
          <div className="flex flex-wrap items-center gap-2">
            {['FastAPI', 'React 18', 'Gemini Flash', 'TailwindCSS', 'TypeScript'].map((tech) => (
              <span key={tech} className="rounded-md border border-border bg-surface px-2.5 py-0.5 font-mono text-[11px] text-text-secondary">
                {tech}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}

export function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-text-primary">
      <NavigationBar />
      <main>
        <HeroSection />
        <CapabilityStrip />
        <ArchitectureGrid />
        <TriageComparison />
        <IncidentSandbox />
      </main>
      <SiteFooter />
    </div>
  )
}
