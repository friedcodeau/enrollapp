# Contributing to EnrollApp

Thanks for your interest in contributing to **EnrollApp**! This guide covers how to set up your local environment, follow project conventions, and submit changes.

## Prerequisites

- **Node.js** 20+ and **npm** 10+
- **Docker** & **Docker Compose** (for PostgreSQL 16 and Redis 7)

## Local Setup

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/friedcodeau/enrollapp.git
   cd enrollapp
   ```
2. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```
3. Install workspace dependencies:
   ```bash
   npm ci
   ```
4. Generate the Prisma client:
   ```bash
   npm run db:generate --workspace=@enroll/database
   ```
5. Start PostgreSQL and Redis (or the entire stack) with Docker Compose:
   ```bash
   docker compose up -d postgres redis
   ```
   Or boot all services including `api` and `web`:
   ```bash
   docker compose up -d
   ```
6. Run migrations and seed the database (when running locally outside Docker):
   ```bash
   npm run db:migrate --workspace=@enroll/database
   npm run db:seed --workspace=@enroll/database
   ```
7. Start the dev servers:
   ```bash
   npm run dev
   ```

## Development Workflow

- Create a feature or fix branch from `main` (for example, `feat/waitlist-notifications` or `fix/invoice-pdf-totals`).
- Keep pull requests focused and scoped to a single concern.
- Run all verification checks before opening a PR:
  ```bash
  npm run lint
  npm run typecheck
  npm run build
  ```
- Format changed files with Prettier when appropriate:
  ```bash
  npm run format
  ```

## Code Style & Conventions

- **TypeScript**: Strict typing across all workspaces; avoid `any` and unused variables.
- **Validation**: Share Zod schemas and TypeScript interfaces in `packages/shared` so both `apps/api` and `apps/web` stay in sync.
- **Database**: Define schema changes in `packages/database/prisma/schema.prisma` and regenerate the Prisma client (`npm run db:generate --workspace=@enroll/database`).
- **Commits**: Use clear, concise commit messages describing the change and motivation.

## Submitting a Pull Request

1. Push your branch to your fork and open a pull request against `main`.
2. Fill out the PR template, including verification steps and screenshots for UI changes.
3. Ensure all GitHub Actions CI checks pass.

## Code of Conduct

Participation in this project is governed by the [Code of Conduct](CODE_OF_CONDUCT.md).
