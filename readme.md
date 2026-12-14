<div align="center">

<sub><code>01 // ZERO-TRUST DISTRIBUTED BACKGROUND EXECUTION ENGINE</code></sub>

# SECURE DISTRIBUTED JOB QUEUE

<a href="https://github.com/Divam-Sinha/SECURE-JOB-QUEUE">
  <img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=600&size=15&duration=3200&pause=1000&color=10B981&center=true&vCenter=true&width=740&lines=Sub-Millisecond+Ingestion+%E2%80%A2+Atomic+Lua+Sliding-Window+Rate+Limiter;HMAC-SHA256+Signed+Envelopes+%E2%80%A2+Concurrent+Redis+BLMOVE+Workers;Live+SSE+Observability+Control+Plane+%E2%80%A2+One-Click+DLQ+Replay" alt="System Capabilities" />
</a>

<p>
  <img src="https://img.shields.io/badge/Node.js-Express_API-081813?style=for-the-badge&logo=nodedotjs&logoColor=B8F3C6" alt="Node.js Express" />
  <img src="https://img.shields.io/badge/Redis-In--Memory_Broker-081813?style=for-the-badge&logo=redis&logoColor=B8F3C6" alt="Redis" />
  <img src="https://img.shields.io/badge/Security-HMAC--SHA256_%2B_Lua-081813?style=for-the-badge&logo=shield&logoColor=B8F3C6" alt="HMAC-SHA256 & Lua" />
  <img src="https://img.shields.io/badge/Frontend-React_%2B_Vite-081813?style=for-the-badge&logo=react&logoColor=B8F3C6" alt="React & Vite" />
  <img src="https://img.shields.io/badge/Stream-Server--Sent_Events-081813?style=for-the-badge&logo=lightning&logoColor=B8F3C6" alt="SSE" />
</p>

<br />

<img src="./docs/architecture.png" alt="Secure Distributed Job Queue Architecture" width="100%" />

</div>

<br />

> **Core Design Philosophy:** When multiple microservices fire bursts of requests in the same millisecond, executing heavy I/O (emails, webhooks, downstream calls) inside the HTTP lifecycle blocks callers and degrades availability. This engine decouples **ingestion** from **execution**—validating, rate-limiting, and cryptographically signing workloads into **Redis RAM** in milliseconds while background workers consume, verify, and recover jobs asynchronously.

---

## `02 //` ARCHITECTURAL PIPELINE

<table>
  <tr>
    <td width="50%" valign="top">
      <h3><code>STAGE 01</code> &nbsp;Producer API &amp; Security Gate</h3>
      <p>Every <kbd>POST /api/jobs</kbd> request clears four zero-trust checkpoints before touching the broker, returning <kbd>202 Accepted</kbd> immediately:</p>
      <ul>
        <li><strong>API Key Auth:</strong> Enforces <kbd>x-api-key</kbd> verification, logging <kbd>401</kbd> / <kbd>403</kbd> rejections in real time.</li>
        <li><strong>Zod Schema &amp; Size Cap:</strong> Validates <kbd>email</kbd> &amp; <kbd>webhook</kbd> payloads under a strict <kbd>10 KB</kbd> ceiling.</li>
        <li><strong>Lua Rate Limiter:</strong> Atomic Redis sliding-window script blocks burst floods with <kbd>HTTP 429</kbd>.</li>
        <li><strong>HMAC-SHA256 Signer:</strong> Stamps a canonical tamper-proof digest onto every job envelope.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3><code>STAGE 02</code> &nbsp;Redis In-Memory Broker</h3>
      <p>Workloads are partitioned across four dedicated RAM structures for sub-millisecond queueing and atomic state transitions:</p>
      <ul>
        <li><kbd>jobs:pending</kbd> — FIFO List for workloads ready for immediate worker pickup.</li>
        <li><kbd>jobs:delayed</kbd> — Sorted Set (<kbd>ZSET</kbd>) polled every <kbd>1s</kbd> by an atomic Lua scheduler.</li>
        <li><kbd>jobs:processing</kbd> — In-flight list populated via <kbd>BLMOVE</kbd> so worker crashes do not drop tasks.</li>
        <li><kbd>jobs:dlq</kbd> — Dead-Letter Queue isolating exhausted retries and tampered payloads.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3><code>STAGE 03</code> &nbsp;Concurrent Worker Pool</h3>
      <p>Independent consumer processes pull jobs at a controlled pace with built-in fault isolation:</p>
      <ul>
        <li><strong>Zero-Trust Verification:</strong> Re-computes <kbd>HMAC-SHA256</kbd> prior to execution; modified payloads quarantine immediately to <kbd>jobs:dlq</kbd>.</li>
        <li><strong>Hard Timeouts:</strong> Wraps handlers in <kbd>Promise.race</kbd> so hung external servers never stall a worker slot.</li>
        <li><strong>Exponential Backoff:</strong> Re-schedules transient errors with progressive delays up to <kbd>maxRetries</kbd>.</li>
        <li><strong>Admin Replay Engine:</strong> Re-signs and re-queues quarantined DLQ items in one click.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3><code>STAGE 04</code> &nbsp;Live SSE Control Plane</h3>
      <p>A dark-mode <kbd>React + Vite + Tailwind</kbd> dashboard streams live telemetry over <kbd>/api/metrics/stream</kbd> without page reloads:</p>
      <ul>
        <li><strong>6 Live KPI Cards:</strong> Real-time counters for <kbd>Pending</kbd>, <kbd>Processing</kbd>, <kbd>Delayed</kbd>, <kbd>Completed</kbd>, <kbd>DLQ</kbd>, and <kbd>Tampered</kbd>.</li>
        <li><strong>Interactive Pipeline:</strong> Live throughput (<kbd>jobs/min</kbd>) and sliding rate-window headroom.</li>
        <li><strong>Chaos &amp; Burst Simulator:</strong> Trigger <kbd>+5s</kbd> delays, bad keys, timeouts, or <kbd>10x</kbd> bursts from the UI.</li>
        <li><strong>Job Inspector &amp; Heartbeats:</strong> Inspect JSON payloads, retry logs, and live <kbd>idle</kbd> / <kbd>busy</kbd> workers.</li>
      </ul>
    </td>
  </tr>
</table>

---

## `03 //` TECHNOLOGY MATRIX

| Layer | Stack & Primitives | Responsibility |
| :--- | :--- | :--- |
| **Ingestion & Auth** | `Node.js` · `Express` · `Zod` · `crypto` | Schema validation, API key auth, and canonical `HMAC-SHA256` signing |
| **Broker & Atomicity** | `Redis` · `Lua Scripts` · `BLMOVE` · `ZSET` | Sub-millisecond queueing, race-free rate limiting, and delayed promotion |
| **Execution Engine** | `Worker Pool` · `Promise.race` · `Backoff` | Signature verification, timeout enforcement, retries, and `DLQ` quarantine |
| **Observability UI** | `React` · `Vite` · `Tailwind CSS` · `Framer Motion` · `SSE` | Persistent real-time telemetry, chaos testing, and `DLQ` replay controls |

---

<details open>
  <summary><strong><code>04 //</code> QUICKSTART &amp; LOCAL DEPLOYMENT</strong> <em>(Click to collapse)</em></summary>
  <br />

  **Prerequisites:** `Node.js v18+` and a running `Redis` instance (`redis://localhost:6379` or cloud TLS URL).

  ```bash
  # 1. Clone the repository
  git clone [https://github.com/Divam-Sinha/SECURE-JOB-QUEUE.git](https://github.com/Divam-Sinha/SECURE-JOB-QUEUE.git)
  cd SECURE-JOB-QUEUE

  # 2. Configure & launch the Producer API (Terminal 1)
  cd backend
  npm install
  cp .env.example .env   # Configure REDIS_URL, API_KEY, and HMAC_SECRET
  npm run dev

  # 3. Launch the Concurrent Worker Pool (Terminal 2)
  cd backend
  npm run worker:dev

  # 4. Launch the React Observability Control Plane (Terminal 3)
  cd frontend
  npm install
  npm run dev
  ```

  Open **`http://localhost:5173`** to dispatch signed jobs, run burst/tamper chaos tests, and watch live SSE metrics.
</details>

<br />

<details>
  <summary><strong><code>05 //</code> REPOSITORY ARCHITECTURE</strong> <em>(Click to expand)</em></summary>
  <br />

  ```text
  SECURE-JOB-QUEUE/
  ├── docs/
  │   └── architecture.png        # System architecture & data-flow diagram
  ├── backend/
  │   ├── src/
  │   │   ├── api/                # Express routes, API key guard, Zod schemas, SSE stream
  │   │   ├── queue/              # Redis client, atomic Lua scripts, HMAC signer/verifier
  │   │   └── workers/            # Concurrent BLMOVE consumers, timeouts & retry engine
  │   └── package.json
  ├── frontend/
  │   ├── src/
  │   │   ├── api/                # REST client & EventSource SSE stream controller
  │   │   ├── components/         # StatCard, PipelineVisualizer, JobSubmitForm, JobInspector, WorkerPoolPanel, SecurityAlertsFeed
  │   │   └── App.jsx
  │   └── package.json
  ├── docker-compose.yml
  └── readme.md
  ```
</details>

<br />

<details>
  <summary><strong><code>06 //</code> API ENDPOINT REFERENCE</strong> <em>(Click to expand)</em></summary>
  <br />

  | Method | Endpoint | Auth | Description |
  | :--- | :--- | :--- | :--- |
  | <kbd>POST</kbd> | `/api/jobs` | `x-api-key` | Validate, rate-limit, `HMAC-SHA256` sign, and enqueue an `email` or `webhook` job |
  | <kbd>GET</kbd> | `/api/jobs` | `x-api-key` | Retrieve recent jobs across `pending`, `processing`, `delayed`, and `completed` states |
  | <kbd>GET</kbd> | `/api/dlq` | `x-api-key` | List quarantined Dead-Letter Queue and tampered jobs with failure metadata |
  | <kbd>POST</kbd> | `/api/dlq/:id/replay` | `x-api-key` | Re-sign and re-queue a quarantined `DLQ` job back into `jobs:pending` |
  | <kbd>GET</kbd> | `/api/metrics/stream` | Public / Key | Persistent `SSE` stream broadcasting queue depths, throughput, heartbeats, and alerts |
</details>

---

<div align="center">
  <sub>Engineered by <a href="https://github.com/Divam-Sinha"><strong>Dibam Ranjan Sinha</strong></a> &nbsp;•&nbsp; Built for high-concurrency distributed reliability</sub>
</div>