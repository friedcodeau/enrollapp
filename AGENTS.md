# AGENTS.md

Guidance for AI coding agents working in the `friedcodeau/enrollapp` repository.

## Project Overview

EnrollApp is a TypeScript monorepo for childcare and early education enrollment and institute operations, managed with **npm workspaces** and **Turborepo**.

```
apps/
  web/         # @enroll/web — Next.js 14 (App Router), Tailwind CSS, next-intl, React Query, Zustand
  api/         # @enroll/api — Fastify 4, Prisma, Redis, JWT auth, Socket.io, BullMQ, pdf-lib
packages/
  database/    # @enroll/database — Prisma schema, client export, seed script (PostgreSQL)
  shared/      # @enroll/shared — Shared TypeScript types and Zod validation schemas
  tsconfig/    # @enroll/tsconfig — Shared tsconfig presets
```

## Key Commands

Run from the repository root:

- **Install dependencies**: `npm ci`
- **Generate Prisma client**: `npm run db:generate --workspace=@enroll/database`
- **Lint all workspaces**: `npm run lint`
- **Typecheck all workspaces**: `npm run typecheck`
- **Build all workspaces**: `npm run build`
- **Format code**: `npm run format`
- **Start local dev servers**: `npm run dev`

> Note: `@enroll/database` generates the Prisma client into `node_modules/.prisma/client`. Always run `npm run db:generate --workspace=@enroll/database` before typechecking or building `@enroll/api` in a fresh environment.

## Conventions & Architecture Notes

- **API routes** live in `apps/api/src/routes/` (`auth`, `chat`, `classes`, `enrollment`, `grades`, `invoices`, `operations`, `profiles`, `staff`) and are mounted under `/api/v1` in `apps/api/src/app.ts`.
- **RBAC middleware** is in `apps/api/src/middleware/rbac.ts`.
- **Web App Router** is localized under `apps/web/src/app/[locale]/` via `next-intl` (`apps/web/src/i18n.ts` and `apps/web/src/middleware.ts`).
- **Shared contracts**: Put shared Zod schemas and DTO types in `packages/shared/src/` and rebuild `@enroll/shared` (`npm run build --workspace=@enroll/shared`) when modifying them.
- **Uploads & build artifacts**: Never commit `.turbo/`, `*.tsbuildinfo`, `.env`, or runtime uploads under `apps/api/public/uploads/` (only `.gitkeep` belongs there).

## Verification Before Finishing

Always verify your changes from the repository root before committing or opening a PR:

1. `npm run db:generate --workspace=@enroll/database` (if Prisma schema or dependencies changed)
2. `npm run lint`
3. `npm run typecheck`
4. `npm run build`
