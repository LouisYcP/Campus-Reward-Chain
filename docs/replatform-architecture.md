# Replatform Architecture

## Goal

- Public service for students and advertisers
- Admin access hidden behind a separate allowlist/bootstrap flow
- Testnet-based token flows with near-zero infra cost
- Free-tier friendly deployment target

## Stack

- Web: React + TypeScript + Vite
- API: Hono + TypeScript + Cloudflare Workers
- DB: Cloudflare D1 (next step)
- Object storage: Cloudflare R2 (only if proof uploads are needed)
- Auth:
  - Google Sign-In
  - Wallet login
  - Admin allowlist instead of public admin signup

## Deployment Shape

- `apps/web`
  - Deploy to Cloudflare Pages
- `apps/api`
  - Deploy to Cloudflare Workers
- Frontend calls `/api/*`

## Auth Policy

- Students and advertisers:
  - Google login
  - Wallet login
- Admin:
  - No public signup
  - Restricted by email or Google subject allowlist
  - Optional bootstrap key only for first-time setup

## Product Rules

- Advertiser approval settles reward into internal balance
- Student withdrawal triggers automatic on-chain transfer
- Admin monitors chain state and manages bans only
- Recovery phrase or private key entry is never supported in product UI

## Migration Order

1. Ship React login shell
2. Port Google auth
3. Port wallet auth
4. Add D1 schema and replace local JSON store
5. Move advertiser/student flows
6. Add hidden admin route and admin allowlist
7. Deploy Pages + Workers
