# SYNTTRA Backend — Production Deployment Guide

> AI-Powered Multimodal Urban Mobility Platform  
> Version 1.0.0 | NestJS · PostgreSQL/PostGIS · Redis · RabbitMQ · Docker/K8s

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Local Development Setup](#2-local-development-setup)
3. [Environment Variables Reference](#3-environment-variables-reference)
4. [Database Setup](#4-database-setup)
5. [Redis Strategy](#5-redis-strategy)
6. [Docker Deployment](#6-docker-deployment)
7. [Kubernetes Deployment](#7-kubernetes-deployment)
8. [CI/CD Pipeline](#8-cicd-pipeline)
9. [Production Checklist](#9-production-checklist)
10. [Monitoring & Observability](#10-monitoring--observability)
11. [Scaling Guidelines](#11-scaling-guidelines)
12. [Security Hardening](#12-security-hardening)
13. [Troubleshooting](#13-troubleshooting)

---

## 1. Prerequisites

| Tool | Minimum Version | Purpose |
|------|----------------|---------|
| Node.js | 20.x LTS | Runtime |
| npm | 10.x | Package manager |
| PostgreSQL | 16.x + PostGIS 3.4 | Primary database |
| Redis | 7.x | Caching & queues |
| Docker | 24.x | Containerisation |
| Docker Compose | v2.x | Local orchestration |
| kubectl | 1.28+ | K8s deployments (prod) |

---

## 2. Local Development Setup

### Step 1 — Clone and install

```bash
git clone https://github.com/your-org/synttra-backend.git
cd synttra-backend
npm install
```

### Step 2 — Configure environment

```bash
cp .env.example .env
# Edit .env and fill in all required values (see Section 3)
```

### Step 3 — Start infrastructure services

```bash
# Start PostgreSQL + PostGIS, Redis, RabbitMQ
docker-compose up -d postgres redis rabbitmq
```

### Step 4 — Initialise database

```bash
# Creates DB, enables PostGIS, pg_trgm, uuid-ossp
docker exec synttra_postgres psql -U synttra -c "CREATE EXTENSION IF NOT EXISTS postgis;"
docker exec synttra_postgres psql -U synttra -d synttra_db -f /docker-entrypoint-initdb.d/01_schema.sql

# Or run migrations programmatically:
npm run migration:run
```

### Step 5 — Start the API

```bash
# Development (hot-reload)
npm run start:dev

# API:  http://localhost:3000/api/v1
# Docs: http://localhost:3000/docs
```

---

## 3. Environment Variables Reference

### Required Before First Start

| Variable | Example | Description |
|----------|---------|-------------|
| `DB_HOST` | `localhost` | PostgreSQL host |
| `DB_PASSWORD` | `strong_password` | PostgreSQL password |
| `JWT_ACCESS_SECRET` | `min_32_char_secret` | Access token signing key |
| `JWT_REFRESH_SECRET` | `min_32_char_secret` | Refresh token signing key |

### Full Reference

```bash
# ── Core ──────────────────────────────────────
NODE_ENV=production          # development | production | test
PORT=3000
APP_URL=https://api.synttra.app
FRONTEND_URL=https://synttra.app
CORS_ORIGIN=https://synttra.app,https://admin.synttra.app

# ── Database ──────────────────────────────────
DB_HOST=postgres
DB_PORT=5432
DB_USERNAME=synttra
DB_PASSWORD=REPLACE_ME
DB_NAME=synttra_db
DB_SSL=true                  # Enable in production
DB_POOL_MAX=20
DB_POOL_MIN=2
DB_MIGRATIONS_RUN=true
DB_SYNCHRONIZE=false         # NEVER true in production

# ── Redis ─────────────────────────────────────
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=REPLACE_ME
REDIS_KEY_PREFIX=synttra:
REDIS_TTL_ROUTE_CACHE=1800   # 30 minutes
REDIS_TTL_ETA_CACHE=60       # 1 minute
REDIS_TTL_TRANSIT_STOPS=300  # 5 minutes
REDIS_TTL_SCHEDULES=3600     # 1 hour

# ── JWT ───────────────────────────────────────
JWT_ACCESS_SECRET=REPLACE_ME_32_CHARS_MIN
JWT_REFRESH_SECRET=REPLACE_ME_32_CHARS_MIN
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# ── Google OAuth ──────────────────────────────
GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=REPLACE_ME
GOOGLE_CALLBACK_URL=https://api.synttra.app/api/v1/auth/google/redirect

# ── Firebase (Push Notifications) ─────────────
FIREBASE_PROJECT_ID=synttra-app
FIREBASE_CLIENT_EMAIL=firebase-adminsdk@synttra-app.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# ── Twilio (SMS/OTP) ──────────────────────────
TWILIO_ACCOUNT_SID=ACxxxxxxxx
TWILIO_AUTH_TOKEN=REPLACE_ME
TWILIO_PHONE_NUMBER=+1234567890

# ── Mapping ───────────────────────────────────
ORS_API_KEY=your_openrouteservice_key
MAPBOX_ACCESS_TOKEN=pk.eyJ1...

# ── Email ─────────────────────────────────────
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_USER=apikey
SMTP_PASS=SG.REPLACE_ME
SMTP_FROM=noreply@synttra.app

# ── Rate Limiting ─────────────────────────────
API_RATE_LIMIT_WINDOW_MS=60000
API_RATE_LIMIT_MAX=1000
```

---

## 4. Database Setup

### PostgreSQL + PostGIS Initialization

```sql
-- Run as superuser
CREATE DATABASE synttra_db;
\c synttra_db

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS postgis_topology;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Run schema
\i src/database/schema.sql
```

### PostGIS Spatial Indexes (key performance)

```sql
-- Already in schema.sql — verify with:
SELECT indexname FROM pg_indexes WHERE tablename IN ('users','transit_stops','safety_zones','sos_events');
```

### Key tables

| Table | Purpose |
|-------|---------|
| `users` | User accounts & auth |
| `user_preferences` | Language, accessibility, safety prefs |
| `drivers` | Driver profiles & verification |
| `driver_reviews` | Ratings and reviews |
| `routes` | Cached route results per user |
| `journeys` | Active & historical journeys |
| `transit_stops` | GTFS stop data (PostGIS point) |
| `transit_routes` | GTFS route definitions |
| `transit_schedules` | Timetables with real-time delay overlay |
| `safety_zones` | Polygon-based safety scoring areas |
| `sos_events` | Emergency SOS incidents |
| `emergency_contacts` | Per-user emergency contact list |
| `safety_reports` | Community-reported incidents |
| `notifications` | All notification history |
| `carbon_logs` | Per-journey carbon accounting |

---

## 5. Redis Strategy

### Key Namespacing

```
synttra:routes:{sha256_hash}        → Route plan cache (30 min)
synttra:eta:{journey_id}            → ETA prediction (60 sec)
synttra:nearby:{lat},{lng},{radius} → Nearby stops (5 min)
synttra:arrivals:{stop_id}          → Real-time arrivals (30 sec)
synttra:offline:schedule:{city}:{mode} → Offline bundle (24 h)
synttra:otp:{phone}                 → OTP code (5 min)
synttra:blacklist:{token}           → Revoked JWT refresh tokens
synttra:routes:mode:{mode}          → Routes by transport mode (1 h)
```

### Bull Queues

| Queue | Jobs | Purpose |
|-------|------|---------|
| `notifications` | `fcm-push`, `send-otp-sms`, `send-sos-sms`, `welcome-email` | Async notification delivery |

---

## 6. Docker Deployment

### Development

```bash
docker-compose up --build
# API at http://localhost:3000
# Docs at http://localhost:3000/docs
```

### Production build

```bash
# Build production image
docker build --target production -t synttra-backend:latest .

# Tag and push to registry
docker tag synttra-backend:latest ghcr.io/your-org/synttra-backend:1.0.0
docker push ghcr.io/your-org/synttra-backend:1.0.0
```

### Services in docker-compose

| Service | Port | Notes |
|---------|------|-------|
| `api` | 3000 | NestJS application |
| `postgres` | 5432 | PostgreSQL 16 + PostGIS 3.4 |
| `redis` | 6379 | Cache + Bull queues |
| `rabbitmq` | 5672 / 15672 | Message broker (management UI: 15672) |
| `pgadmin` | 8080 | Optional DB admin UI |
| `redis-commander` | 8081 | Optional Redis UI |

---

## 7. Kubernetes Deployment

### Namespace setup

```bash
kubectl create namespace synttra-prod
kubectl config set-context --current --namespace=synttra-prod
```

### Secrets

```bash
kubectl create secret generic synttra-secrets \
  --from-literal=DB_PASSWORD='your_db_password' \
  --from-literal=JWT_ACCESS_SECRET='your_jwt_secret' \
  --from-literal=JWT_REFRESH_SECRET='your_refresh_secret' \
  --from-literal=REDIS_PASSWORD='your_redis_password'
```

### Deploy

```bash
kubectl apply -f infrastructure/k8s/deployment.yml
kubectl rollout status deployment/synttra-api -n synttra-prod
```

### HPA (Auto-scaling)

```bash
kubectl autoscale deployment synttra-api \
  --cpu-percent=70 \
  --min=2 \
  --max=10 \
  -n synttra-prod
```

### Health checks

```bash
kubectl get pods -n synttra-prod
kubectl logs -f deployment/synttra-api -n synttra-prod
curl https://api.synttra.app/api/v1/health
```

---

## 8. CI/CD Pipeline

The GitHub Actions pipeline (`.github/workflows/ci-cd.yml`) runs:

| Stage | Trigger | Actions |
|-------|---------|---------|
| Lint | Every push/PR | ESLint + TypeScript type-check |
| Unit Tests | Every push/PR | Jest unit tests with coverage |
| Integration Tests | Every push/PR | Jest integration tests |
| Build | Main/release push | `npm run build` |
| Docker Build | Main/release push | Build & push image to GHCR |
| Deploy Staging | Push to `develop` | `kubectl set image` on staging |
| Deploy Production | Push to `main` | `kubectl set image` on production with rollback |

### Required Secrets (GitHub)

```
REGISTRY_TOKEN        → GitHub Container Registry token
KUBECONFIG_STAGING    → Kubernetes config for staging cluster
KUBECONFIG_PROD       → Kubernetes config for production cluster
SLACK_WEBHOOK         → Deploy notifications (optional)
```

---

## 9. Production Checklist

### Security
- [ ] All JWT secrets are ≥32 characters, randomly generated (`openssl rand -base64 48`)
- [ ] `DB_SSL=true` is set
- [ ] `DB_SYNCHRONIZE=false` is set
- [ ] `NODE_ENV=production` is set
- [ ] CORS_ORIGIN is set to exact frontend domains (no wildcard)
- [ ] Helmet, compression, and rate-limiting are active (default in `main.ts`)
- [ ] Redis password is set
- [ ] Swagger UI is disabled in production (automatic when `NODE_ENV=production`)

### Database
- [ ] PostGIS extensions are installed
- [ ] Migrations have been run (`npm run migration:run`)
- [ ] DB connection pool is tuned (`DB_POOL_MAX=20`)
- [ ] Regular backups are scheduled

### Firebase / Notifications
- [ ] Firebase Admin SDK credentials are configured
- [ ] FCM server key is valid
- [ ] Twilio credentials are configured (for SMS/OTP)

### Mapping
- [ ] ORS (OpenRouteService) API key is set
- [ ] API key rate limits are monitored

### Monitoring
- [ ] Health endpoint is reachable: `GET /api/v1/health`
- [ ] Log aggregation is configured (CloudWatch / ELK / Loki)
- [ ] Alerts on error rate > 1%, p95 latency > 2s

---

## 10. Monitoring & Observability

### Health Endpoint

```bash
GET /api/v1/health
# Returns: { status, timestamp, services: { database, api }, uptime }
```

### Logs

All logs use Winston with JSON format in production. Configure your log aggregator to parse JSON.

```bash
# Stream logs
kubectl logs -f deployment/synttra-api -n synttra-prod | jq .
```

### Recommended Monitoring Stack

| Tool | Purpose |
|------|---------|
| Prometheus + Grafana | Metrics (add `@willsoto/nestjs-prometheus`) |
| Loki | Log aggregation |
| Jaeger | Distributed tracing |
| Sentry | Error tracking (`@sentry/node`) |
| Uptime Robot / Pingdom | Uptime monitoring |

---

## 11. Scaling Guidelines

### API Tier (Stateless)
- Horizontal scaling: add pods behind load balancer
- Target: 2 replicas minimum, scale at 70% CPU
- 1000 RPS per pod (Node.js single-thread limit)

### Database Tier
- Read replicas for `GET /routes`, `GET /transport` queries
- Connection pooling via PgBouncer (recommended for >100 pods)
- PostGIS spatial queries are the main bottleneck — ensure GiST indexes exist

### Redis Tier
- Redis Cluster for >10M active sessions
- Sentinel for HA in production

### RabbitMQ Tier
- Clustered RabbitMQ for notification delivery guarantees
- Dead-letter queues for failed notifications

---

## 12. Security Hardening

### Production HTTP Headers (Helmet defaults in main.ts)
```
Strict-Transport-Security: max-age=31536000
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 1; mode=block
```

### JWT Rotation
- Access tokens expire in 15 minutes
- Refresh tokens expire in 7 days and are rotated on every use
- Old refresh tokens are blacklisted in Redis

### Rate Limiting Tiers
```
POST /auth/login         → 5 attempts / 15 min per IP
POST /auth/otp/request   → 3 requests / 10 min per phone
POST /routes/plan        → 60 requests / min per user
Global authenticated     → 1000 requests / min per user
Global unauthenticated   → 100 requests / min per IP
```

---

## 13. Troubleshooting

### Common Issues

**`Cannot connect to database`**
```bash
docker exec synttra_postgres pg_isready -U synttra -d synttra_db
# Check DB_HOST, DB_PORT, DB_PASSWORD in .env
```

**`PostGIS extension not found`**
```bash
docker exec -it synttra_postgres psql -U synttra -d synttra_db -c "CREATE EXTENSION postgis;"
```

**`Bull queue not connecting to Redis`**
```bash
redis-cli -h localhost -p 6379 ping
# Check REDIS_HOST and REDIS_PASSWORD
```

**`JWT secret too short`**
```bash
openssl rand -base64 48
# Use output as JWT_ACCESS_SECRET and JWT_REFRESH_SECRET
```

**`OTP always shows in dev mode`**
```bash
# Set NODE_ENV=production to stop debug_otp appearing in responses
```

**`Spatial queries slow`**
```bash
EXPLAIN ANALYZE SELECT * FROM transit_stops WHERE ST_DWithin(location::geography, ST_MakePoint(77.59, 12.97)::geography, 800);
# Ensure GiST index exists: CREATE INDEX ON transit_stops USING GIST(location);
```

---

## API Base URL

| Environment | URL |
|-------------|-----|
| Local | `http://localhost:3000/api/v1` |
| Docs | `http://localhost:3000/docs` |
| Staging | `https://staging-api.synttra.app/api/v1` |
| Production | `https://api.synttra.app/api/v1` |

---

*Generated for SYNTTRA v1.0.0 — June 2026*
