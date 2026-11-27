```markdown
# Project 04: Full-Stack Monitoring & Logging (Prometheus + Grafana + Loki)

[![Prometheus](https://img.shields.io/badge/Prometheus-E6522C?style=for-the-badge&logo=prometheus&logoColor=white)](https://prometheus.io/)
[![Grafana](https://img.shields.io/badge/Grafana-F46800?style=for-the-badge&logo=grafana&logoColor=white)](https://grafana.com/)
[![Loki](https://img.shields.io/badge/Grafana_Loki-F46800?style=for-the-badge&logo=grafana&logoColor=white)](https://grafana.com/oss/loki/)
[![Docker](https://img.shields.io/badge/Docker_Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![Node.js](https://img.shields.io/badge/Node.js_20-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)

A production-style **Full-Stack Observability & Centralized Logging Stack** orchestrated with **Docker Compose**. Integrates **Prometheus**, **Grafana**, **Alertmanager**, **Node Exporter**, **cAdvisor**, and **Loki + Promtail** to monitor host infrastructure, container resource usage, application RED metrics (Rate, Errors, Duration), and structured JSON logs.

---

## System Architecture

```mermaid
flowchart LR
    Client([Traffic Generator / Client]) -->|HTTP| API[Demo API :5000\nNode.js + prom-client]

    subgraph Metrics_Pipeline [Metrics & Alerting]
        API -->|/metrics| Prom[Prometheus :9090]
        NE[Node Exporter :9100\nHost CPU/RAM/Disk] --> Prom
        CA[cAdvisor :8080\nContainer Stats] --> Prom
        Prom -->|Alert Rules| AM[Alertmanager :9093]
        AM -->|Webhook| API
    end

    subgraph Logging_Pipeline [Centralized Logging]
        API -->|stdout JSON| PT[Promtail\nDocker SD]
        PT -->|Push| Loki[Loki :3100]
    end

    Prom -->|PromQL| Graf[Grafana :3000\nProvisioned Dashboards]
    Loki -->|LogQL| Graf

```

---

## Key Observability Highlights

* **Application Instrumentation (`prom-client`):** Custom Node.js Express microservice exposing `/metrics` with `http_requests_total`, `http_request_duration_seconds` histograms, `http_active_requests` gauges, `app_errors_total`, and runtime metrics.
* **Host & Container Telemetry:** **Node Exporter** collects host CPU, memory, and disk metrics while **cAdvisor** tracks per-container CPU, memory, and network I/O.
* **Automated Alerting (`Alertmanager`):** Configured `alert.rules.yml` for `InstanceDown`, `HighHostCPUUsage`, `HighHostMemoryUsage`, `ContainerHighCPU`, `HighHttpErrorRate` (>5% 5xx), and `HighRequestLatencyP95` (>500ms), routing alerts through **Alertmanager** to a live webhook receiver.
* **Zero-Click Grafana Provisioning:** Datasources (`Prometheus`, `Loki`) and the **Full-Stack Observability Dashboard** are auto-provisioned via YAML/JSON on startup.
* **Centralized Logging (`Loki + Promtail`):** **Promtail** discovers Docker containers via `/var/run/docker.sock` and ships structured JSON logs to **Loki** for LogQL querying inside Grafana.

---

## Project Structure

```text
04-monitoring-prometheus-grafana/
├── app/
│   ├── Dockerfile                    # Multi-stage non-root Node.js 20 Alpine image
│   ├── package.json
│   └── server.js                     # Instrumented API (/metrics, /health, /api/tasks, /api/slow, /api/error, /api/stress)
├── prometheus/
│   ├── prometheus.yml                # Scrape configs for demo-api, node-exporter, cadvisor, alertmanager
│   └── alert.rules.yml               # Infrastructure & application alert rules
├── alertmanager/
│   └── alertmanager.yml              # Routing, inhibition rules, and webhook receiver
├── grafana/
│   ├── provisioning/
│   │   ├── datasources/datasources.yml
│   │   └── dashboards/dashboards.yml
│   └── dashboards/
│       └── full-stack-observability.json
├── loki/
│   └── loki-config.yml               # Loki storage & schema configuration
├── promtail/
│   └── promtail-config.yml           # Docker socket service discovery & log shipping
├── scripts/
│   └── generate-traffic.sh           # Load & fault-injection script (normal, error, slow, stress)
├── docker-compose.yml
├── .env.example
└── README.md

```

---

## Quick Start

### 1. Clone & Configure Environment

```bash
git clone [https://github.com/auladwd/devops-portfolio-projects.git](https://github.com/auladwd/devops-portfolio-projects.git)
cd devops-portfolio-projects/04-monitoring-prometheus-grafana
cp .env.example .env

```

### 2. Launch the Observability Stack

```bash
docker compose up -d --build

```

### 3. Verify Services & Metrics Endpoint

```bash
docker compose ps
curl http://localhost:5000/health
curl http://localhost:5000/metrics | head -n 20

```

### 4. Access Web UIs

| Service | URL | Credentials |
| --- | --- | --- |
| **Grafana** | `http://localhost:3000` | `admin` / `admin123` (via `.env`) |
| **Prometheus** | `http://localhost:9090` | — |
| **Alertmanager** | `http://localhost:9093` | — |
| **cAdvisor** | `http://localhost:8080` | — |
| **Node Exporter** | `http://localhost:9100/metrics` | — |
| **Demo API** | `http://localhost:5000/api/tasks` | — |

Open Grafana → **Dashboards** → **DevOps Portfolio** → **Full-Stack Observability Dashboard**.

---

## Testing Dashboards & Alert Rules

Use the traffic generator script to simulate baseline load, 5xx errors, high latency, and CPU spikes:

```bash
chmod +x scripts/generate-traffic.sh

./scripts/generate-traffic.sh normal   # Baseline HTTP traffic
./scripts/generate-traffic.sh error    # Triggers HighHttpErrorRate (>5% 5xx) alert
./scripts/generate-traffic.sh slow     # Triggers HighRequestLatencyP95 (>500ms) alert
./scripts/generate-traffic.sh stress   # Triggers container CPU spike

```

Observe alerts transitioning from `Pending` → `Firing` in **Prometheus (`http://localhost:9090/alerts`)** and **Alertmanager (`http://localhost:9093`)**. Fired alert webhooks are logged in JSON by `demo-api` and searchable in Grafana's **Loki** logs panel.

---

## Key PromQL & LogQL Queries

```promql
# Request rate by route
sum by (route) (rate(http_requests_total[1m]))

# 95th percentile HTTP latency
histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[1m])))

# Host CPU utilization (%)
100 - (avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[2m])) * 100)

```

```logql
# Filter demo-api error logs in Loki
{container="demo-api"} | json | level="error"

```

---

## Cleanup

```bash
docker compose down        # Add -v to remove Prometheus, Grafana, and Loki volumes

```

---

## CV / Resume Summary

* *Implemented full-stack observability using Prometheus, Grafana, Alertmanager, Node Exporter, and cAdvisor to monitor container health, host metrics, and application RED metrics.*
* *Configured automated alert rules for high CPU, latency (P95), and 5xx error rates alongside centralized JSON log aggregation using Loki and Promtail.*

```

```