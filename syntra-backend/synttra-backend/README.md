# SYNTTRA Backend — Architecture & Folder Structure

## Project Overview

SYNTTRA is a production-ready NestJS backend for an AI-powered multimodal urban mobility platform.  
Stack: **NestJS · TypeScript · PostgreSQL/PostGIS · Redis · RabbitMQ · Docker/K8s**

---

## Folder Structure

```
synttra-backend/
├── src/
│   ├── main.ts                        # Bootstrap: Swagger, Helmet, CORS, Pipes
│   ├── app.module.ts                  # Root module — all feature imports
│   │
│   ├── config/                        # Configuration factories
│   │   ├── app.config.ts
│   │   ├── database.config.ts
│   │   ├── jwt.config.ts
│   │   └── logger.config.ts           # Winston config
│   │
│   ├── common/                        # Shared cross-cutting concerns
│   │   ├── decorators/                # @CurrentUser, @Roles, @Public
│   │   ├── enums/                     # UserRole, TransportMode, RouteCategory, etc.
│   │   ├── filters/                   # GlobalExceptionFilter
│   │   ├── guards/                    # JwtAuthGuard, RolesGuard
│   │   ├── interceptors/              # Transform, Logging, Timeout
│   │   ├── interfaces/                # JwtPayload, GeoPoint, PaginatedResponse
│   │   ├── pipes/                     # ValidationPipe config
│   │   └── utils/                     # Shared utilities
│   │
│   ├── database/
│   │   ├── schema.sql                 # Full PostgreSQL + PostGIS schema
│   │   ├── data-source.ts             # TypeORM DataSource for CLI migrations
│   │   ├── migrations/                # TypeORM migration files
│   │   └── seeds/                     # Development seed data
│   │
│   ├── ai/                            # AI/ML service stubs (swap for real models)
│   │   ├── ai.module.ts
│   │   └── ai.service.ts              # RouteOptimizer, SafetyScorer, EtaPredictor, etc.
│   │
│   └── modules/
│       │
│       ├── auth/                      # ✅ JWT + Google OAuth + Phone OTP
│       │   ├── dto/auth.dto.ts
│       │   ├── strategies/
│       │   │   ├── jwt.strategy.ts
│       │   │   └── google.strategy.ts
│       │   ├── auth.service.ts        # Register, Login, OTP, Token rotation
│       │   ├── auth.controller.ts
│       │   └── auth.module.ts
│       │
│       ├── users/                     # ✅ Profile + Preferences management
│       │   ├── entities/
│       │   │   ├── user.entity.ts
│       │   │   └── user-preferences.entity.ts
│       │   ├── users.service.ts
│       │   ├── users.controller.ts
│       │   └── users.module.ts
│       │
│       ├── routes/                    # ✅ Multi-modal route planning engine
│       │   ├── dto/route.dto.ts
│       │   ├── entities/route.entity.ts
│       │   ├── routes.service.ts      # Fastest/Cheapest/Greenest/Safest/Comfort
│       │   ├── routes.controller.ts
│       │   └── routes.module.ts
│       │
│       ├── journey/                   # ✅ Active journey lifecycle management
│       │   └── journey.module.ts      # Start, track, complete, cancel + live location
│       │
│       ├── transport/                 # ✅ GTFS transit stops, routes, arrivals
│       │   └── transport.module.ts    # Nearby stops, real-time arrivals, offline bundles
│       │
│       ├── fares/                     # ✅ Auto-rickshaw fare protection engine
│       │   └── fares.module.ts        # City-specific govt fare rules + surge risk
│       │
│       ├── safety/                    # ✅ Safety scoring + Women Safety Mode + SOS
│       │   ├── entities/safety.entity.ts
│       │   ├── safety.service.ts      # Route scoring, SOS, emergency contacts
│       │   ├── safety.controller.ts
│       │   └── safety.module.ts
│       │
│       ├── drivers/                   # ✅ Driver profiles + verification
│       │   ├── entities/driver.entity.ts
│       │   ├── drivers.service.ts
│       │   ├── drivers.controller.ts
│       │   └── drivers.module.ts
│       │
│       ├── reviews/                   # ✅ Driver review + rating + report system
│       │   ├── entities/review.entity.ts
│       │   ├── reviews.service.ts
│       │   ├── reviews.controller.ts
│       │   └── reviews.module.ts
│       │
│       ├── eta/                       # ✅ ETA prediction + traffic-aware adjustment
│       │   ├── eta.service.ts         # Hour-based traffic multipliers + confidence interval
│       │   └── eta.module.ts
│       │
│       ├── carbon/                    # ✅ CO₂ calculation engine + monthly dashboard
│       │   ├── carbon.service.ts      # Per-mode IPCC factors, eco-rating, gamification
│       │   └── carbon.module.ts
│       │
│       ├── notifications/             # ✅ Event-driven push/SMS/email/in-app
│       │   ├── notifications.service.ts  # Bull queue + EventEmitter listeners
│       │   ├── notifications.controller.ts
│       │   ├── notifications.processor.ts # Bull job processors
│       │   └── notifications.module.ts
│       │
│       ├── localization/              # ✅ 10 Indian languages + English
│       │   └── localization.module.ts # Full translation map: en/hi/mr/ta/te/kn/bn/gu/ml/pa
│       │
│       ├── offline/                   # ✅ Delta sync + offline bundle generation
│       │   └── offline.module.ts      # Bandwidth-efficient sync for low-network conditions
│       │
│       ├── admin/                     # ✅ Admin dashboard APIs
│       │   └── admin.module.ts        # Users, drivers, reviews, SOS, analytics
│       │
│       ├── about/                     # ✅ Platform information endpoints
│       │   └── about.module.ts        # Features, safety, accessibility, carbon info
│       │
│       └── health/                    # ✅ Health check endpoint
│           ├── health.controller.ts
│           └── health.module.ts
│
├── test/
│   ├── unit/
│   │   ├── auth.service.spec.ts       # Auth unit tests
│   │   ├── routes.service.spec.ts     # Route planning unit tests
│   │   └── fares.service.spec.ts      # Fare calculation unit tests
│   └── integration/
│       ├── auth.integration.spec.ts   # Auth flow integration tests
│       └── routes.integration.spec.ts # Route planning integration tests
│
├── infrastructure/
│   └── k8s/
│       └── deployment.yml             # K8s Deployment + Service + HPA
│
├── scripts/                           # Utility scripts
│
├── .github/
│   └── workflows/
│       └── ci-cd.yml                  # GitHub Actions: lint → test → build → deploy
│
├── Dockerfile                         # Multi-stage: deps → builder → dev → production
├── docker-compose.yml                 # Local stack: API + Postgres + Redis + RabbitMQ
├── .env.example                       # All environment variables documented
├── nest-cli.json
├── tsconfig.json
├── package.json
├── DEPLOYMENT.md                      # Full deployment guide
└── README.md                          # This file
```

---

## API Endpoints Summary

### Authentication (`/api/v1/auth`)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/register` | Email/phone registration |
| POST | `/login` | Email/phone + password login |
| POST | `/google` | Google ID token auth |
| GET | `/google/redirect` | Google OAuth callback |
| POST | `/otp/request` | Request SMS OTP |
| POST | `/otp/verify` | Verify OTP → tokens |
| POST | `/refresh` | Rotate access token |
| POST | `/logout` | Revoke refresh token |
| GET | `/me` | Current user from token |

### Route Planning (`/api/v1/routes`)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/plan` | Plan 5 route options |
| GET | `/recent` | Recent route history |
| GET | `/favorites` | Saved favorite routes |
| DELETE | `/history` | Clear history |

### Safety (`/api/v1/safety`)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/score-route` | Score route safety |
| POST | `/sos` | Trigger SOS alert |
| GET | `/sos/history` | SOS event history |
| POST | `/contacts` | Add emergency contact |
| GET | `/contacts` | List emergency contacts |
| DELETE | `/contacts/:id` | Remove contact |
| POST | `/report` | Community safety report |
| POST | `/journey/:id/share` | Generate share link |

### Transport (`/api/v1/transport`)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/stops/nearby` | Nearby stops (PostGIS) |
| GET | `/stops/search` | Search stops by name |
| GET | `/stops/:id/arrivals` | Real-time arrivals |
| GET | `/routes/:mode` | Routes by transport mode |
| GET | `/schedule/download` | Offline schedule bundle |

### Fares (`/api/v1/fares`)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/auto/estimate` | Auto-rickshaw fare + surge risk |
| GET | `/cab/estimate` | Cab fare estimate |

### Drivers (`/api/v1/drivers`)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/profile` | Create driver profile |
| GET | `/me` | Own profile |
| GET | `/:id` | Public driver profile |
| POST | `/location` | Update live location |
| GET | `/` | List all drivers (admin) |
| PATCH | `/:id/status` | Update status (admin) |

### Reviews (`/api/v1/reviews`)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/` | Submit driver review |
| GET | `/driver/:id` | Get driver reviews |
| POST | `/:id/report` | Report review |

### ETA (`/api/v1/eta`)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/predict` | Predict ETA with traffic |

### Carbon (`/api/v1/carbon`)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/calculate` | CO₂ breakdown for route |
| GET | `/monthly` | Monthly savings summary |

### Journey (`/api/v1/journeys`)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/` | Start journey |
| GET | `/active` | Get active journey |
| GET | `/history` | Journey history |
| PATCH | `/:id/location` | Live location update |
| PATCH | `/:id/complete` | Complete journey |
| PATCH | `/:id/cancel` | Cancel journey |

### Admin (`/api/v1/admin`) — Admin role required
| Method | Path | Description |
|--------|------|-------------|
| GET | `/dashboard` | System stats & KPIs |
| GET | `/users` | List users |
| PATCH | `/users/:id/suspend` | Suspend user |
| PATCH | `/drivers/:id/verify` | Verify driver |
| GET | `/reviews/flagged` | Flagged reviews |
| PATCH | `/reviews/:id/moderate` | Moderate review |
| GET | `/sos` | SOS incidents |

---

## Technology Decisions

| Decision | Choice | Reason |
|----------|--------|--------|
| Framework | NestJS | Modular, DI, decorators, built-in Swagger |
| ORM | TypeORM | Native PostGIS support, migrations |
| Spatial DB | PostGIS | Industry standard for geo queries |
| Cache | Redis | Speed, TTL, atomic ops, Bull queues |
| Queue | Bull + Redis | Reliable job queue for notifications |
| Auth | Passport + JWT | Extensible strategy pattern |
| Validation | class-validator | Decorator-based, integrates with NestJS pipes |
| Maps | OpenRouteService | Free tier, OSM-based, self-hostable |
| Push | Firebase Admin | Cross-platform FCM |
| SMS | Twilio | Reliable OTP/SOS delivery |
| Logging | Winston | Structured JSON logs, log rotation |
| Container | Docker multi-stage | Small production image, fast builds |

---

*SYNTTRA Backend v1.0.0 — Built for Indian urban commuters*
