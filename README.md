<img width="957" height="1014" alt="Screenshot 2026-12-07 205146" src="https://github.com/user-attachments/assets/e47c6b11-4194-42a8-a830-4c42d94a32af" />
<img width="956" height="1015" alt="Screenshot 2026-12-07 205036" src="https://github.com/user-attachments/assets/a6bbf202-d0fb-4262-bd55-86d839f5cce1" />
# Project 04: Full-Stack Monitoring & Logging (Prometheus + Grafana + Loki)

A Docker Compose demonstration of application metrics, infrastructure monitoring, alerting, and centralized logging using Prometheus, Grafana, Alertmanager, Node Exporter, cAdvisor, Loki, and Promtail.

> This README follows the supplied project description. Repository files and runtime behavior have not been independently verified. Check service names, published ports, metric labels, dashboard names, and thresholds against the actual configuration.
>
> Maintenance: [Promtail reached end of life on March 2, 2026](https://grafana.com/docs/loki/latest/send-data/promtail/). The architecture below describes the existing Promtail design; migration to Grafana Alloy requires changes to the Compose service and collector configuration. [Node.js 20 is also EOL](https://nodejs.org/en/about/previous-releases/); if the Dockerfile uses it, upgrade to a supported LTS version and test compatibility.

## System Architecture

Arrows indicate requests, log delivery, or alert notifications as labeled.

```mermaid
flowchart LR
    Client([Traffic Generator / Client]) -->|HTTP| API["Demo API :5000<br/>Node.js + prom-client"]

    subgraph Metrics_Pipeline ["Metrics & Alerting"]
        Prom["Prometheus :9090"] -->|Scrape /metrics| API
        Prom -->|Scrape| NE["Node Exporter :9100<br/>Host metrics"]
        Prom -->|Scrape| CA["cAdvisor :8080<br/>Container metrics"]
        Prom -->|Firing alerts| AM["Alertmanager :9093"]
        AM -->|Webhook notification| API
    end

    subgraph Logging_Pipeline ["Centralized Logging"]
        API -->|stdout JSON via Docker| PT["Promtail (EOL)<br/>Docker discovery"]
        PT -->|Push logs| Loki["Loki :3100"]
    end

    Graf["Grafana :3000"] -->|Query with PromQL| Prom
    Graf -->|Query with LogQL| Loki
```

## Observability Features

The supplied project description includes:

- A Node.js Express API instrumented with `prom-client`, exposing `http_requests_total`, `http_request_duration_seconds`, `http_active_requests`, `app_errors_total`, and runtime metrics.
- Host telemetry through Node Exporter and container telemetry through cAdvisor.
- Prometheus rules named `InstanceDown`, `HighHostCPUUsage`, `HighHostMemoryUsage`, `ContainerHighCPU`, `HighHttpErrorRate`, and `HighRequestLatencyP95`. Confirm expressions, thresholds, and durations in `prometheus/alert.rules.yml`.
- Alertmanager routing, grouping, inhibition, and webhook notifications. Prometheus evaluates alert rules; Alertmanager handles notifications.
- Provisioned Grafana datasources and dashboards, plus JSON log collection with Loki and Promtail.

## Expected Project Structure

```text
monitoring-prometheus-grafana/
├── app/
│   ├── Dockerfile
│   ├── package.json
│   └── server.js
├── prometheus/
│   ├── prometheus.yml
│   └── alert.rules.yml
├── alertmanager/
│   └── alertmanager.yml
├── grafana/
│   ├── provisioning/
│   │   ├── datasources/datasources.yml
│   │   └── dashboards/dashboards.yml
│   └── dashboards/full-stack-observability.json
├── loki/loki-config.yml
├── promtail/promtail-config.yml
├── scripts/generate-traffic.sh
├── docker-compose.yml
├── .env.example
└── README.md
```

## Quick Start

### Prerequisites

Install Docker Engine and Docker Compose v2. The commands below use Bash. Host exporters require appropriate Linux host mounts and permissions. On Windows or macOS, verify which Linux VM or host the exporters actually monitor.

### 1. Clone and Configure

```bash
git clone https://github.com/auladwd/monitoring-prometheus-grafana.git
cd monitoring-prometheus-grafana
cp .env.example .env
```

Review `.env`, including Grafana credentials, and confirm the Compose file references those variables. A value in `.env` only configures a container when the Compose configuration uses it.

### 2. Validate and Launch

```bash
docker compose config --quiet
docker compose up -d --build
```

### 3. Check Services

```bash
docker compose ps
curl -fsS http://localhost:5000/health
curl -fsS http://localhost:5000/metrics
```

Check the Prometheus Targets page to confirm that configured scrape targets are healthy.

### 4. Access Services

These URLs assume the following ports are published to the host. Confirm actual mappings with `docker compose ps`.

| Service | URL |
| --- | --- |
| Grafana | http://localhost:3000 |
| Prometheus | http://localhost:9090 |
| Alertmanager | http://localhost:9093 |
| cAdvisor | http://localhost:8080 |
| Node Exporter metrics | http://localhost:9100/metrics |
| Demo API | http://localhost:5000/api/tasks |

Use the Grafana credentials configured by Compose. In Grafana, open **Dashboards** and find the provisioned dashboard. The supplied description names the folder **DevOps Portfolio** and the dashboard **Full-Stack Observability Dashboard**; confirm these against the provisioning files.

## Testing Dashboards and Alerts

If the script supports the modes described in the project:

```bash
bash scripts/generate-traffic.sh normal
bash scripts/generate-traffic.sh error
bash scripts/generate-traffic.sh slow
bash scripts/generate-traffic.sh stress
```

These modes generate baseline traffic, errors, slow requests, and CPU load respectively. Generating traffic does not guarantee an alert: the condition must exceed the configured threshold for the rule's required duration, with enough samples for its query window.

Inspect alert state at `http://localhost:9090/alerts`. Rules with a nonzero `for` duration remain **Pending** until the condition holds for that duration, then become **Firing**. Rules without that delay can fire at the first matching evaluation. Alertmanager receives firing alerts; it does not show Prometheus's pending state. Notification timing also depends on Alertmanager grouping, inhibition, and silences. See [Prometheus alerting rules](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/) and the [alerting overview](https://prometheus.io/docs/alerting/latest/overview/).

If the webhook receiver logs notifications as JSON and the collector ships those logs, inspect them through Grafana Explore using the Loki datasource.

## Example Queries

These queries assume the metric and label names shown exist in your deployment.

```promql
# Request rate by route
sum by (route) (rate(http_requests_total[1m]))

# Overall P95 HTTP latency in seconds, across matching routes and instances
histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[1m])))

# Host CPU utilization (%) by instance
100 - (avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[2m])) * 100)
```

```logql
{container="demo-api"} | json | level="error"
```

The LogQL example assumes a `container` label whose value is `demo-api`, and JSON log lines with a `level` field. Check available labels in Grafana Explore and adjust the selector to match collector relabeling.

## Cleanup

```bash
docker compose down
```

This retains named volumes. To also delete Compose-managed named volumes and attached anonymous volumes, run `docker compose down -v`. That removes persisted data in those volumes; external volumes and bind-mounted host directories are not removed.

## CV / Resume Summary

Use these statements after implementing and verifying the described features:

- Implemented application and infrastructure monitoring using Prometheus, Grafana, Node Exporter, and cAdvisor.
- Configured Prometheus alert rules and Alertmanager notifications for CPU usage, P95 latency, and HTTP error rates, alongside centralized JSON logging with Loki and Promtail.
