# TokenShield Load & Concurrency Tests (Sub-Group 1 — Issue #3)

## Overview
Verifies high-concurrency gateway behavior against:
- **NFR-01**: Cache-hit `p95` middleware latency `< 50 ms`
- **NFR-03**: Zero leaked tokens under `200` concurrent clients/threads

## Running the Automated 200-Concurrency Suite (pytest)
```bash
cd backend
.venv/bin/pytest tests/load/test_concurrency_and_overhead.py -v
```

## Running the Live 200-User Locust Stress Test
Start PostgreSQL/Redis, `mock_llm` (port `8001`), and the FastAPI gateway (port `8000`), then run:

```bash
cd backend
TOKENSHIELD_LOAD_API_KEY="ts_live_..." .venv/bin/locust \
  -f tests/load/locustfile.py \
  --host http://localhost:8000 \
  --users 200 \
  --spawn-rate 50 \
  --run-time 30s \
  --headless
```

## Observed 200-Concurrency Verification Targets
- **Burst Atomicity (`capacity=25`, `200` concurrent requests)**: `25` allowed (`HTTP 200`), `175` rejected (`HTTP 429` with `Retry-After`), `0` leaked tokens, `0` HTTP `500`s.
- **Cache-Hit Overhead (`200` concurrent cache hits)**: `p50 < 25 ms`, `p95 < 50 ms`.
