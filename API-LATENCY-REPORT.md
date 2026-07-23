# API Latency Report — 2026-05-24T18:44:00.083Z

**Base URL:** http://localhost:5002  
**Concurrency:** 10  
**Login:** Set STRESS_PASSWORD or --pass

| Scenario | Count | p50 ms | p95 ms | p99 ms | max ms | errors |
|----------|-------|--------|--------|--------|--------|--------|
| GET /api/health | 10 | 469 | 564 | 564 | 564 | 0 |
| GET /api/build-info | 10 | 41 | 49 | 49 | 49 | 0 |
| GET /dashboard.html | 10 | 28 | 46 | 46 | 46 | 0 |
| GET /api/templates | 0 | NaN | NaN | NaN | NaN | 0 |
| POST /api/auth/otp/request (expect 4xx without phone) | 10 | 108 | 137 | 137 | 137 | 10 |
