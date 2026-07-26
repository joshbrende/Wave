# Wave — Redis circuit breaker

Per-process circuit breaker for shared Redis I/O (rate-limit counters, chart freeze store). One breaker instance per API replica via Nest DI (`REDIS_CIRCUIT_BREAKER`).

Design reference: [`docs/superpowers/specs/2026-07-26-circuit-breakers-design.md`](../../docs/superpowers/specs/2026-07-26-circuit-breakers-design.md).

## States

| State | Meaning |
|-------|---------|
| `closed` | Normal — Redis calls proceed |
| `open` | Fail-fast — no Redis calls; `REQUIRE_REDIS=true` → **503** on guarded paths |
| `half_open` | One trial call allowed after cooldown |

State transitions: **closed → open** after `CIRCUIT_REDIS_FAILURE_THRESHOLD` consecutive failures (default **5**); **open → half_open** after `CIRCUIT_REDIS_OPEN_MS` (default **30s**); success closes, failure reopens.

**Lazy half-open:** `CircuitBreaker.state` may read `open` until the next `exec()` after cooldown — discovery reflects the stored state, not the post-cooldown trial. Ready probes **bypass** the breaker so `/v1/ready` can still PING Redis during recovery.

## Env overrides

| Variable | Default | Purpose |
|----------|---------|---------|
| `CIRCUIT_REDIS_FAILURE_THRESHOLD` | 5 | Failures before open |
| `CIRCUIT_REDIS_OPEN_MS` | 30000 | Open duration (ms) |

## Observability

`GET /v1/discovery` includes `dependencies.redis.circuit` (`closed` | `open` | `half_open`) alongside `configured` and `status`. No secrets.

```bash
curl -sS http://localhost:3000/v1/discovery | jq '.dependencies.redis'
```

## Related docs

- [`deploy/lb/SERVICE-DISCOVERY.md`](SERVICE-DISCOVERY.md) — dependency catalog and `/v1/discovery` vs `/v1/ready`
- [`deploy/lb/README.md`](README.md) — LB stack and `REQUIRE_REDIS`
