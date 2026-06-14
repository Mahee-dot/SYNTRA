# SYNTTRA Redis Caching Strategy

## Overview

Redis serves two roles in SYNTTRA:
1. **Cache Layer** — route plans, ETA predictions, transit data, OTPs
2. **Queue Backend** — Bull job queues for async notification delivery

---

## Key Namespace Design

```
synttra:{category}:{identifier}
```

All keys are prefixed with `synttra:` (configurable via `REDIS_KEY_PREFIX`).

---

## Cache Buckets

| Key Pattern | TTL | Eviction | Description |
|-------------|-----|----------|-------------|
| `synttra:routes:{sha256_16}` | 30 min | LRU | Route plan result (5 options) |
| `synttra:eta:{journey_id}` | 60 sec | LRU | ETA prediction per journey |
| `synttra:nearby:{lat},{lng},{r},{mode}` | 5 min | LRU | PostGIS nearby stops result |
| `synttra:arrivals:{stop_id}` | 30 sec | LRU | Real-time stop arrivals |
| `synttra:routes:mode:{mode}` | 1 hr | LRU | All routes for a transport mode |
| `synttra:offline:schedule:{city}:{mode}` | 24 hr | LRU | Offline schedule bundle |
| `synttra:otp:{phone}` | 5 min | TTL | One-time password for phone login |
| `synttra:blacklist:{refresh_token}` | Token lifetime | TTL | Revoked JWT refresh tokens |

---

## Route Cache Key Construction

```typescript
// Route cache uses a 16-char SHA-256 hash of the canonical request:
const cacheKey = `routes:${sha256({
  o: `${origin.lat.toFixed(3)},${origin.lng.toFixed(3)}`,
  d: `${dest.lat.toFixed(3)},${dest.lng.toFixed(3)}`,
  w: womenSafetyMode,
  a: accessibilityMode,
  m: maxWalkingMeters,
}).slice(0, 16)}`;
```

Coordinates are rounded to 3 decimal places (~100m precision) before hashing,  
so nearby requests reuse the same cache entry.

---

## Bull Queue Configuration

```
Queue name:    notifications
Redis backend: shared Redis instance
Jobs:
  - fcm-push         Priority: 3   Attempts: 3  Backoff: exponential
  - send-otp-sms     Priority: 2   Attempts: 3  Backoff: 2s fixed
  - send-sos-sms     Priority: 1   Attempts: 5  Backoff: 1s fixed  ← HIGHEST PRIORITY
  - welcome-email    Priority: 5   Attempts: 3  Backoff: 5s
```

---

## Redis Memory Estimation

| Data | Entries | Avg Size | Total |
|------|---------|----------|-------|
| Route cache | 50,000 | 8 KB | 400 MB |
| ETA cache | 100,000 | 0.5 KB | 50 MB |
| Nearby stops | 10,000 | 4 KB | 40 MB |
| OTPs | 10,000 | 50 B | 0.5 MB |
| JWT blacklist | 100,000 | 100 B | 10 MB |
| Bull queues | variable | — | ~50 MB |
| **Total** | | | **~550 MB** |

Recommended Redis instance: **1 GB RAM** for up to 1M MAU.

---

## Offline Support Architecture

```
Client Request
     │
     ▼
API Server
     │
     ├── Redis HIT ──→ Return cached data immediately
     │
     └── Redis MISS
              │
              ├── Query PostgreSQL
              ├── Store result in Redis
              └── Return to client
                       │
                       ▼
              Client stores in IndexedDB / SQLite
                       │
                       ▼
              Network Lost → Serve from local storage
                       │
                       ▼
              Network Restored → POST /offline/sync
                       │
                       ▼
              Receive delta (only changed records)
              Update local storage
```

---

## Redis Configuration (production `redis.conf`)

```conf
maxmemory 1gb
maxmemory-policy allkeys-lru
save ""                         # Disable persistence for cache-only data
appendonly no
tcp-keepalive 300
timeout 0
```

For JWT blacklist data (must survive restart), use a separate Redis instance with:
```conf
appendonly yes
appendfsync everysec
```
