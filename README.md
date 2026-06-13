# EnrollApp

EnrollApp is a premium early education and childcare institute management system designed to coordinate parents, educators, and administrators seamlessly. Built as a high-performance monorepo using Turborepo, Next.js, Fastify, and Prisma, the platform features a clean, minimalist aesthetic with ample white space, professional typography, and a modern, light-themed user experience.

---

## 🏗️ Architecture & Project Structure

EnrollApp is structured as a monorepo to ensure seamless sharing of schemas and database layers across the stack:

```
├── apps/
│   ├── web/          # Next.js frontend (App Router, Tailwind CSS, next-intl)
│   └── api/          # Fastify backend API (TypeScript, JWT, Socket.io, Redis)
└── packages/
    ├── database/     # Prisma Schema, migrations, and database client export
    ├── shared/       # Shared TS interfaces, types, and Zod validator schemas
    └── tsconfig/     # Shared TypeScript configurations
```

---

## ⚡ Tech Stack

### Frontend (`apps/web`)
- **Framework**: Next.js 14 (App Router)
- **Styling**: Tailwind CSS (Minimalist light-theme remapping)
- **Icons**: Lucide React
- **Internationalization**: `next-intl` (Fully localized route layout)
- **State & Queries**: React Query, Zustand, React Hook Form

### Backend (`apps/api`)
- **Framework**: Fastify (TypeScript)
- **Database client**: Prisma ORM
- **Cache & Queues**: Redis (Rate-limiting, OTP codes, session tokens)
- **Authentication**: Fastify JWT (Token-rotation, Redis blacklist revocation)
- **Real-Time**: Socket.io-client (Direct family-teacher chats)
- **File Uploads**: Fastify Multipart

### Database & Shared
- **Relational DB**: PostgreSQL
- **Data Validation**: Zod schemas (Shared between backend validation and frontend forms)

---

## ✨ Key Features

1. **The Education Network**: Redesigned, minimalist homepage showcasing registered early education institutes and active cohort periods with open admission spots.
2. **Interactive Timeline Diagrams**: Process blueprints mapping the admin onboarding, cohort publishing, parent application, and active care phases.
3. **Roster & Class Setup**: Roster creation by divisions (Toddlers, Preschoolers), room assignment, and capacity management.
4. **Real-Time Active Care Feed**: Activity log tracking meals, naps, photo updates, and incidents.
5. **Secure Family Messaging**: Direct and group messaging channels between parents and facility staff.
6. **Automated Tuition Invoicing**: Generate billing profiles, schedule monthly PDF statements, and manage invoices.

---

## 🚀 Getting Started

The easiest way to run the entire stack (PostgreSQL, Redis, API, and Frontend) is using Docker Compose.

### Prerequisites
- Docker & Docker Compose installed.

### Run with Docker Compose
1. Clone the repository and navigate to the project root:
   ```bash
   cd Enroll-App
   ```
2. Initialize environment variables:
   ```bash
   cp .env.example .env
   ```
3. Boot all services:
   ```bash
   docker compose up -d
   ```
4. Verify running containers:
   ```bash
   docker compose ps
   ```

### Local URLs
- **Frontend App**: [http://localhost:3000](http://localhost:3000)
- **Backend API**: [http://localhost:4000/api/v1](http://localhost:4000/api/v1)
- **Postgres Database**: `localhost:5432`
- **Redis Cache**: `localhost:6379`

---

## 🔑 Default Credentials (Seeded Data)

The database is seeded automatically with initial credentials for testing:

- **Institute Owner / Director**:
  - Email: `owner@sunnydays.com`
  - Password: `password123`
- **Lead Teacher**:
  - Email: `teacher@sunnydays.com`
  - Password: `password123`
- **Parent**:
  - Email: `parent1@gmail.com`
  - Password: `password123`
