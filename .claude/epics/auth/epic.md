---
name: auth
status: backlog
created: 2026-02-27T11:25:12Z
progress: 0%
prd: .claude/prds/auth.md
github: https://github.com/spencerglobex/demo-skills/issues/1
updated: 2026-02-27T11:29:00Z
---

# Epic: auth

## Overview

Implement JWT-based authentication for the NestJS application. This adds a `users` module (TypeORM entity + PostgreSQL), an `auth` module (register, login, refresh endpoints), JWT access/refresh token issuance, a reusable `AuthGuard`, and a `@CurrentUser()` decorator. The project currently has zero database or auth dependencies, so everything is built from scratch.

## Architecture Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| ORM | TypeORM | First-class NestJS integration via `@nestjs/typeorm`, mature PostgreSQL support |
| Auth strategy | Passport + JWT | `@nestjs/passport` is the standard NestJS approach; decouples strategy from guards |
| Password hashing | bcrypt | Industry standard, configurable cost factor |
| Config management | `@nestjs/config` | Centralized env-var handling with validation, already idiomatic in NestJS |
| Refresh tokens | Hashed in DB | Simple single-instance approach; no Redis needed |
| Rate limiting | `@nestjs/throttler` | Built-in NestJS solution, no external dependencies |

## Technical Approach

### Backend Services

**Users Module**
- `User` entity with UUID PK, email (unique), hashed password, hashed refresh token, timestamps
- `UsersService` for CRUD: `create`, `findByEmail`, `findById`, `updateRefreshToken`

**Auth Module**
- `AuthController` with three endpoints: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`
- `AuthService` with business logic: validate credentials, issue tokens, hash/verify refresh tokens
- `JwtStrategy` (Passport) extracts user from access token
- `JwtAuthGuard` extends `AuthGuard('jwt')` for route protection
- `@CurrentUser()` param decorator pulls user from `request.user`

**Configuration**
- `.env` file with JWT_SECRET, JWT_ACCESS_EXPIRY, JWT_REFRESH_EXPIRY, BCRYPT_SALT_ROUNDS, DB_* vars
- `@nestjs/config` with `ConfigModule.forRoot()` in AppModule
- `@nestjs/throttler` with 10 req/min on auth endpoints

### Infrastructure
- TypeORM `synchronize: true` for development (migrations out of scope for v1)
- PostgreSQL must be running locally or via Docker

## Implementation Strategy

Build bottom-up: database layer first, then user entity/service, then auth service/controller, then guards/decorators, then tests. Each task is independently testable.

## Task Breakdown Preview

- [ ] Task 1: Install dependencies and configure TypeORM + ConfigModule
- [ ] Task 2: Create User entity and UsersModule/UsersService
- [ ] Task 3: Implement AuthModule with register, login, and refresh endpoints
- [ ] Task 4: Add JwtStrategy, JwtAuthGuard, and @CurrentUser() decorator
- [ ] Task 5: Add rate limiting with @nestjs/throttler
- [ ] Task 6: Write unit and e2e tests for auth flows

## Dependencies

- **PostgreSQL** — Must be running and accessible (local or Docker)
- **npm packages** — `@nestjs/config`, `@nestjs/typeorm`, `typeorm`, `pg`, `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt`, `bcrypt`, `@nestjs/throttler`, `class-validator`, `class-transformer` (+ dev types)

## Success Criteria (Technical)

- `POST /auth/register` creates user and returns tokens
- `POST /auth/login` authenticates and returns tokens
- `POST /auth/refresh` rotates access token
- Protected endpoint returns 401 without valid token
- Passwords are never stored in plain text
- All auth config loaded from environment variables
- Auth module test coverage > 80%

## Tasks Created
- [ ] #2 - Install dependencies and configure TypeORM + ConfigModule (parallel: false)
- [ ] #3 - Create User entity and UsersModule (parallel: false)
- [ ] #4 - Implement AuthModule with register, login, and refresh endpoints (parallel: false)
- [ ] #5 - Add JwtStrategy, JwtAuthGuard, and @CurrentUser decorator (parallel: false)
- [ ] #6 - Add rate limiting with @nestjs/throttler (parallel: true)
- [ ] #7 - Write unit and e2e tests for auth flows (parallel: false)

Total tasks: 6
Parallel tasks: 1 (#6 can run alongside #5)
Sequential tasks: 5
Estimated total effort: 20 hours

## Estimated Effort

- **6 tasks**, buildable incrementally
- Each task is independently verifiable
- Critical path: Task 1 → Task 2 → Task 3 → Task 4 (linear dependency)
- Tasks 5 and 6 can run after Task 4
