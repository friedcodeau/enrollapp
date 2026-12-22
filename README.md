# EnrollApp

[![CI](https://github.com/friedcodeau/enrollapp/actions/workflows/ci.yml/badge.svg)](https://github.com/friedcodeau/enrollapp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](LICENSE)

**EnrollApp** is an open-source childcare and early education enrollment and operations platform. Built as a type-safe TypeScript monorepo with **Next.js**, **Fastify**, **Prisma**, and **Turborepo**, it connects institute directors, teachers, and parents across the full lifecycle—from public cohort discovery and QR-link admissions to daily attendance, active care feeds, real-time family messaging, and automated PDF tuition invoicing.

---

## Screenshots

| Public Institute Network | Director Dashboard |
| --- | --- |
| ![EnrollApp Landing Page](docs/screenshots/home.png) | ![EnrollApp Director Dashboard](docs/screenshots/dashboard.png) |

| Grades & Classroom Roster | Portal Sign In |
| --- | --- |
| ![Grades and Classes](docs/screenshots/grades.png) | ![Login Portal](docs/screenshots/login.png) |

---

## Key Capabilities

- **Enrollment Campaigns & Public Admissions**: Publish open enrollment periods with shareable links and QR codes, capacity tracking, waitlists, and parent application review.
- **Grades, Classes & Staff Directory**: Organize divisions (Toddlers, Preschoolers), rooms, seat capacities, teacher assignments, and role-based staff invitations (`OWNER`, `ADMIN`, `TEACHER`, `ACCOUNTANT`, `PARENT`).
- **Daily Care & Operations**: Track attendance check-ins/check-outs, parent absence reports, chronological child activity feeds (meals, naps, milestones, photos), incident reports with parent acknowledgment, document requests, and school calendar RSVPs.
- **Real-Time Family Messaging**: Direct and class-group chat channels powered by Socket.io with Redis pub/sub and attachment uploads.
- **Automated Tuition Invoicing & Analytics**: Batch-generate PDF tuition invoices per enrollment period, record payments, and monitor enrollment, attendance, and revenue metrics across branches.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Monorepo & Tooling** | Turborepo, npm workspaces, TypeScript, ESLint, Prettier |
| **Frontend (`apps/web`)** | Next.js 14 (App Router), React 18, Tailwind CSS, `next-intl`, TanStack React Query, Zustand, React Hook Form, Recharts, Lucide React |
| **Backend (`apps/api`)** | Fastify 4, Prisma Client, `@fastify/jwt` (token rotation & Redis revocation), `@fastify/rate-limit`, `@fastify/multipart`, Socket.io, BullMQ, `pdf-lib`, `qrcode` |
| **Data & Shared Packages** | PostgreSQL 16, Redis 7, Prisma ORM (`packages/database`), Zod schemas & shared DTOs (`packages/shared`) |

---

## Architecture Overview

```mermaid
flowchart LR
  Browser["Next.js 14 Web App<br/>(apps/web · :3000)"]
  API["Fastify 4 REST & Socket.io API<br/>(apps/api · :4000)"]
  Shared["Shared Types & Zod<br/>(packages/shared)"]
  DBPkg["Prisma Schema & Client<br/>(packages/database)"]
  PG[("PostgreSQL 16")]
  Redis[("Redis 7<br/>Sessions · Queues · Socket.io")]

  Browser -- "REST (/api/v1) & WebSockets" --> API
  Browser -. "imports" .-> Shared
  API -. "imports" .-> Shared
  API -. "imports" .-> DBPkg
  API --> PG
  API --> Redis
```

### Monorepo Layout

```text
├── apps/
│   ├── web/          # @enroll/web — Next.js 14 localized frontend (App Router, next-intl)
│   └── api/          # @enroll/api — Fastify 4 API, RBAC middleware, Socket.io, BullMQ, PDF invoicing
└── packages/
    ├── database/     # @enroll/database — Prisma schema, client export, and seed script
    ├── shared/       # @enroll/shared — Shared TypeScript types and Zod validation schemas
    └── tsconfig/     # @enroll/tsconfig — Shared TypeScript compiler presets
```

API route modules are mounted under `/api/v1` (`auth`, `chat`, `classes`, `enrollment`, `grades`, `invoices`, `operations`, `profiles`, `staff`) with role-based access control in `apps/api/src/middleware/rbac.ts`.

---

## Getting Started

### Prerequisites

- **Node.js** 20+ and **npm** 10+
- **Docker** and **Docker Compose**

### Option 1: Run Full Stack with Docker Compose

1. Clone the repository and enter the project directory:
   ```bash
   git clone https://github.com/friedcodeau/enrollapp.git
   cd enrollapp
   ```
2. Create your local environment file:
   ```bash
   cp .env.example .env
   ```
3. Boot PostgreSQL, Redis, API, and Web containers:
   ```bash
   docker compose up -d
   ```
4. Sync the database schema and load sample data:
   ```bash
   docker compose exec api npx prisma db push --schema=packages/database/prisma/schema.prisma
   docker compose exec api npm run db:seed --workspace=@enroll/database
   ```
5. Verify running services:
   ```bash
   docker compose ps
   ```

### Option 2: Local Development (Docker for Postgres & Redis)

1. Clone and configure environment variables:
   ```bash
   git clone https://github.com/friedcodeau/enrollapp.git
   cd enrollapp
   cp .env.example .env
   ```
2. Install dependencies and generate the Prisma client:
   ```bash
   npm ci
   npm run db:generate --workspace=@enroll/database
   ```
3. Start PostgreSQL and Redis:
   ```bash
   docker compose up -d postgres redis
   ```
4. Push the Prisma schema and seed demo data:
   ```bash
   npx prisma db push --schema=packages/database/prisma/schema.prisma
   npm run db:seed --workspace=@enroll/database
   ```
5. Start the API and Web dev servers:
   ```bash
   npm run dev
   ```

### Local URLs

- **Frontend App**: [http://localhost:3000](http://localhost:3000)
- **Backend API**: [http://localhost:4000/api/v1](http://localhost:4000/api/v1)
- **PostgreSQL**: `localhost:5432`
- **Redis**: `localhost:6379`

---

## Seeded Demo Accounts

Running `npm run db:seed --workspace=@enroll/database` creates a sample institute (**Sunny Days Daycare & Preschool**) with the following accounts:

| Role | Email | Password |
| --- | --- | --- |
| Institute Owner / Director | `owner@sunnydays.com` | `password123` |
| Lead Teacher | `teacher@sunnydays.com` | `password123` |
| Parent | `parent1@gmail.com` | `password123` |

---

## Workspace Scripts

Run from the repository root:

```bash
npm run lint       # Lint all workspaces via Turborepo
npm run typecheck  # Typecheck all workspaces via Turborepo
npm run build      # Build shared package, API, and Next.js web app
npm run dev        # Run dev servers in parallel
npm run format     # Format files with Prettier
```

---

## Contributing & Community

- [Contributing Guide](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)
- [AI Agent Guide](AGENTS.md)

## License

Licensed under the [MIT License](LICENSE) &copy; Fried Code.
