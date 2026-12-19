---
last_mapped_commit: 33f78ae63ee3d8b74617bef110e13e16892c9321
last_mapped_at: 2026-12-19
---
# Codebase Structure

**Analysis Date:** 2026-12-19

## Directory Layout

```text
.
├── .env.example                 # Default Compose environment variables
├── .github/workflows/ci.yml     # CI pipeline (pytest, Vite build, compose validation)
├── .gitignore                   # Git exclusions (.env, __pycache__, .venv, *.db)
├── PROBLEM_STATEMENT.md         # Track 2 hackathon challenge specification & 5 deliverables
├── README.md                    # Quick start, baseline commands, fault replay instructions
├── docker-compose.yml           # 10-service full-stack Compose definition
├── pyproject.toml               # Pytest root configuration
├── services/                    # Python microservices + React frontend
│   ├── Dockerfile               # Shared Python 3.12-slim image for backend + traffic-gen
│   ├── requirements.txt         # Pinned Python dependencies
│   ├── common/telemetry.py      # Shared OTel/Prometheus setup & intentional telemetry traps
│   ├── payment_gateway/app.py   # Gateway API (:8011) + chaos toggles
│   ├── ledger_service/app.py    # Double-entry ledger API (:8012)
│   ├── fraud_check/app.py       # Fraud scoring API (:8013)
│   ├── traffic_gen/runner.py    # Load generator + --replay-faults runner
│   ├── tests/                   # Pytest unit tests
│   └── frontend/                # React + TypeScript + Vite + Tailwind v4 SPA (:8080)
└── telemetry/                   # Observability configuration
    ├── alloy/config.alloy       # Grafana Alloy pipeline (currently passthrough)
    ├── grafana/provisioning/    # Grafana datasources and alerting rules (no dashboards yet)
    ├── loki/loki.yaml           # Loki v13 TSDB config
    ├── prometheus/prometheus.yml # Prometheus scrape config
    └── tempo/tempo.yaml         # Tempo local block storage config
```

## Directory Purposes

**`services/`:**
- Purpose: Contains all application microservices, shared telemetry library, load generator, tests, and frontend UI
- Contains: Python packages (`common`, `payment_gateway`, `ledger_service`, `fraud_check`, `traffic_gen`, `tests`) and Node/React workspace (`frontend`)

**`services/frontend/`:**
- Purpose: KuberPay Merchant Checkout & Settlement UI served via Nginx
- Key files: `services/frontend/src/App.tsx`, `services/frontend/src/api.ts`, `services/frontend/src/index.css`, `services/frontend/nginx.conf`, `services/frontend/vite.config.ts`

**`telemetry/`:**
- Purpose: Configuration for Alloy, Prometheus, Loki, Tempo, and Grafana provisioning
- Key files: `telemetry/alloy/config.alloy`, `telemetry/prometheus/prometheus.yml`, `telemetry/loki/loki.yaml`, `telemetry/tempo/tempo.yaml`, `telemetry/grafana/provisioning/datasources/datasources.yaml`, `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml`

## Key File Locations

**Entry Points:**
- `services/payment_gateway/app.py`: Payment gateway FastAPI app (`:8011`)
- `services/ledger_service/app.py`: Ledger FastAPI app (`:8012`)
- `services/fraud_check/app.py`: Fraud check FastAPI app (`:8013`)
- `services/traffic_gen/runner.py`: Traffic & fault replay script
- `services/frontend/src/main.tsx`: React root mount

**Configuration:**
- `docker-compose.yml`: Service topology, ports, memory limits, volumes
- `telemetry/alloy/config.alloy`: Telemetry collection, filtering, sampling, relabeling pipeline
- `telemetry/grafana/provisioning/alerting/noisy-alerts.yaml`: Grafana alerting rules
- `telemetry/grafana/provisioning/datasources/datasources.yaml`: Prometheus/Loki/Tempo cross-links

**Core Logic:**
- `services/common/telemetry.py`: Metric definitions, OTLP setup, trace log filter, debug traps
- `services/frontend/src/App.tsx`: Checkout & settlement UI

**Testing:**
- `services/tests/test_payment_flow.py`: End-to-end mocked payment & fault mode tests
- `services/tests/test_telemetry_traps.py`: Health & `/metrics` sanity checks

## Naming Conventions

**Files:**
- Python modules: `snake_case.py` (`app.py`, `runner.py`, `telemetry.py`, `test_*.py`)
- React/TS files: `PascalCase.tsx` for components (`App.tsx`), `camelCase.ts` for utilities (`api.ts`, `main.tsx`)

**Directories:**
- Python packages: `snake_case` (`payment_gateway`, `ledger_service`, `fraud_check`, `traffic_gen`)
- Telemetry configs: lowercase service name (`alloy`, `loki`, `tempo`, `prometheus`, `grafana`)

## Where to Add New Code

**New Frontend Views/Components (Samyak):**
- Primary code: `services/frontend/src/components/` or `services/frontend/src/pages/` (currently flat under `services/frontend/src/`)
- API client helpers: `services/frontend/src/api.ts`
- Nginx proxy routes (if needed for read-only Grafana embeds or service endpoints): `services/frontend/nginx.conf` and `services/frontend/vite.config.ts`

**Observability Optimizations & Dashboards (Sanshrey):**
- Alloy pipeline stages: `telemetry/alloy/config.alloy`
- Grafana dashboards: `telemetry/grafana/provisioning/dashboards/` (plus dashboard provider YAML)
- Cleaned alert rules: `telemetry/grafana/provisioning/alerting/`

**Tests:**
- Backend tests: `services/tests/test_*.py`

## Special Directories

**`.planning/`:**
- Purpose: GSD planning, codebase map, requirements, design contract, and roadmap
- Generated: By GSD workflows
- Committed: Yes (`commit_docs: true`)

---

*Structure analysis: 2026-12-19*
