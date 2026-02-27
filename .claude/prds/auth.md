---
name: auth
description: JWT-based authentication with sign up and login for the NestJS application
status: backlog
created: 2026-02-27T11:23:48Z
---

# PRD: auth

## Executive Summary

Add JWT-based authentication to the existing NestJS application, enabling users to register and log in. The system will issue access and refresh tokens, protect routes via guards, and store user credentials securely in PostgreSQL.

## Problem Statement

The application currently has no authentication layer. Any endpoint is publicly accessible, which prevents building user-specific features and exposes the API to unauthorized use. Authentication is a foundational requirement before any user-facing functionality can be developed.

## User Stories

### US-1: User Registration
**As a** new user, **I want to** create an account with my email and password **so that** I can access the application.

**Acceptance Criteria:**
- User provides email and password
- Email must be unique and valid format
- Password must be at least 8 characters with one uppercase, one lowercase, and one number
- Password is hashed before storage (bcrypt)
- Returns access token and refresh token on success
- Returns 409 if email already exists

### US-2: User Login
**As a** registered user, **I want to** log in with my credentials **so that** I can receive an authentication token.

**Acceptance Criteria:**
- User provides email and password
- Validates credentials against stored hash
- Returns access token (short-lived) and refresh token (long-lived) on success
- Returns 401 for invalid credentials

### US-3: Token Refresh
**As an** authenticated user, **I want to** refresh my expired access token **so that** I stay logged in without re-entering credentials.

**Acceptance Criteria:**
- User provides a valid refresh token
- Returns a new access token
- Returns 401 if refresh token is invalid or expired

### US-4: Protected Route Access
**As an** authenticated user, **I want** my requests to be authorized via my token **so that** only I can access my data.

**Acceptance Criteria:**
- Requests with a valid access token in the Authorization header are allowed
- Requests without a token or with an expired/invalid token return 401
- A reusable `AuthGuard` protects any route decorated with it

## Requirements

### Functional Requirements

1. **POST /auth/register** — Create a new user account, return tokens
2. **POST /auth/login** — Authenticate with email/password, return tokens
3. **POST /auth/refresh** — Exchange a refresh token for a new access token
4. **AuthGuard** — NestJS guard that validates the JWT on protected routes
5. **@CurrentUser() decorator** — Extract the authenticated user from the request
6. **Password hashing** — bcrypt with a configurable salt rounds value
7. **Token configuration** — Access token expiry (15 min) and refresh token expiry (7 days) configurable via environment variables

### Non-Functional Requirements

1. **Security**
   - Passwords stored as bcrypt hashes, never in plain text
   - JWT secret loaded from environment variable, never hardcoded
   - Refresh tokens stored hashed in the database
   - Rate limiting on login and register endpoints (10 requests/min per IP)

2. **Performance**
   - Auth endpoints respond within 200ms under normal load
   - Token validation adds less than 5ms overhead per request

3. **Maintainability**
   - Auth module is self-contained and follows NestJS module conventions
   - DTOs validated with class-validator
   - All configuration via environment variables with sensible defaults

## Success Criteria

| Metric | Target |
|--------|--------|
| Registration success rate | > 99% for valid inputs |
| Login response time (p95) | < 200ms |
| Token validation overhead | < 5ms |
| Test coverage for auth module | > 80% |

## Technical Design

### Module Structure
```
src/
  auth/
    auth.module.ts
    auth.controller.ts
    auth.service.ts
    guards/
      jwt-auth.guard.ts
    strategies/
      jwt.strategy.ts
    decorators/
      current-user.decorator.ts
    dto/
      register.dto.ts
      login.dto.ts
      refresh-token.dto.ts
  users/
    users.module.ts
    users.service.ts
    entities/
      user.entity.ts
```

### Database Schema (User Table)
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK, generated |
| email | VARCHAR(255) | UNIQUE, NOT NULL |
| password | VARCHAR(255) | NOT NULL (bcrypt hash) |
| refresh_token | VARCHAR(255) | NULLABLE (hashed) |
| created_at | TIMESTAMP | DEFAULT now() |
| updated_at | TIMESTAMP | DEFAULT now() |

### Key Dependencies
- `@nestjs/jwt` — JWT signing and verification
- `@nestjs/passport` + `passport-jwt` — Passport strategy integration
- `bcrypt` — Password hashing
- `typeorm` + `pg` — PostgreSQL ORM
- `class-validator` + `class-transformer` — DTO validation

### Environment Variables
```
JWT_SECRET=<random-secret>
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d
BCRYPT_SALT_ROUNDS=10
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_NAME=app
```

## Constraints & Assumptions

- PostgreSQL is available and accessible from the application
- A single application instance (no distributed token revocation needed)
- Email is the sole identifier — no username-based login
- No email verification or password reset in this iteration
- HTTPS is handled at the infrastructure layer (reverse proxy / load balancer)

## Out of Scope

- Social / OAuth login (Google, GitHub, etc.)
- Multi-factor authentication (MFA)
- Role-based access control (RBAC)
- Email verification flow
- Password reset flow
- Account deletion
- Session management / token revocation list

## Dependencies

- **PostgreSQL** — Must be running and accessible
- **NestJS config module** — For environment variable management
- **Infrastructure** — HTTPS termination at the proxy level
