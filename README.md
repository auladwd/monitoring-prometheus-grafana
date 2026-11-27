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