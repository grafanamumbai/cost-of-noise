---
last_mapped_commit: 33f78ae63ee3d8b74617bef110e13e16892c9321
last_mapped_at: 2026-12-19
---
# Coding Conventions

**Analysis Date:** 2026-12-19

## Naming Patterns

**Files:**
- Python: `snake_case.py` (`app.py`, `telemetry.py`, `runner.py`, `test_payment_flow.py`)
- TypeScript / React: `PascalCase.tsx` for React component (`App.tsx`), `camelCase.ts` for non-component modules (`api.ts`, `main.tsx`)

**Functions:**
- Python: `snake_case` (`setup_telemetry`, `process_payment`, `record_high_cardinality_metric`)
- TypeScript: `camelCase` (`submitPayment`, `checkAllServicesHealth`, `formatInr`)

**Variables & Constants:**
- Python constants/metrics: `UPPER_SNAKE_CASE` (`SERVICE_NAME`, `VALID_MODES`, `FINTECH_REQUESTS_TOTAL`)
- TypeScript constants: `UPPER_SNAKE_CASE` (`INITIAL_SERVICES`, `INVOICE_ITEMS`, `CORRIDOR_OPTIONS`)

**Types:**
- Python: Pydantic `BaseModel` subclasses in `PascalCase` (`PayRequest`, `FaultModeRequest`, `LedgerRecord`, `FraudRequest`)
- TypeScript: `PascalCase` interfaces and union types (`PayPayload`, `TxRecord`, `ServiceStatus`, `Corridor`, `MerchantTier`)

## Code Style

**Formatting:**
- Python: 4-space indentation, `from __future__ import annotations`, explicit type annotations on functions, docstrings on modules and helpers
- TypeScript: 2-space indentation, double quotes, semicolons, `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true` (`services/frontend/tsconfig.json`)

**Linting:**
- No ESLint, Prettier, Ruff, or Black config files present in repository; type-checking enforced via `tsc -b` during `npm run build`

## Import Organization

**Python Order:**
1. `from __future__ import annotations`
2. Standard library (`asyncio`, `logging`, `os`, `random`, `time`, `uuid`, `contextlib`)
3. Third-party packages (`httpx`, `fastapi`, `opentelemetry`, `pydantic`, `prometheus_client`)
4. Local `services.*` imports (`from services.common.telemetry import ...`)

**TypeScript Order:**
1. React hooks/types (`react`)
2. Icon library (`lucide-react`)
3. Local relative imports (`./api`, `./index.css`)

## Error Handling

**Python:**
- Validate inputs with Pydantic + explicit checks raising `HTTPException(status_code=400, ...)`
- Catch `httpx.HTTPError` when calling downstream services, set `span.set_attribute("error", True)`, log `ERROR`, raise `HTTPException(status_code=504, ...)`
- Always record request metrics in `finally:` blocks (`services/payment_gateway/app.py:188`, `services/fraud_check/app.py:81`)

**Frontend:**
- API helpers (`services/frontend/src/api.ts`) catch network/JSON errors and return structured `TxRecord` with `errorDetail` rather than throwing uncaught rejections

## Logging

**Framework:** Python `logging` routed to stdout and OpenTelemetry `OTLPLogExporter` (`services/common/telemetry.py`).
**Patterns:**
- Key-value structured message format: `"event_name key=%s key2=%.2f"`
- Automatic `trace_id`, `span_id`, and `service_name` enrichment via `_TraceJsonFilter`

## Comments

**When to Comment:**
- Module-level docstrings explaining service role and port
- Inline comments highlighting intentional Track 2 observability traps and security boundaries (e.g., `nginx.conf` line 18)

## Module Design

**Exports:**
- Python microservices expose module-level `app = FastAPI(...)` for Uvicorn
- Frontend `src/api.ts` exports domain types, preset constants, and async fetch functions

---

*Convention analysis: 2026-12-19*
