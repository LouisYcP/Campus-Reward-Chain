# API App

Cloudflare Workers + Hono 기반 API입니다.

## 역할

- 공개 서비스용 REST API
- Google / Wallet 인증
- 관리자 allowlist 정책
- 테스트넷 예치/출금 검증

## 현재 상태

- `GET /api/health`
- `GET /api/config`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `POST /api/auth/google/verify`
- `POST /api/auth/wallet/nonce`
- `POST /api/auth/wallet/verify`
- `POST /api/auth/register`

공개 가입은 `student`, `advertiser`만 허용합니다.
관리자는 공개 가입이 아니라 Google 로그인 후 allowlist 매칭 시 자동 생성되도록 설계했습니다.

## 실행 전 준비

1. Node `20.19+` 또는 `22`
2. Cloudflare D1 데이터베이스 생성
3. `wrangler.toml`에 D1 바인딩 추가
4. [`.dev.vars.example`](.dev.vars.example)를 복사해 `.dev.vars` 작성
5. 마이그레이션 적용

빠르게 셋업 상태만 확인하려면 루트에서 아래를 실행하면 됩니다.

```bash
npm run setup:api
```

`.dev.vars` 예시:

```bash
SESSION_SECRET=replace-with-a-long-random-string
GOOGLE_CLIENT_ID=replace-with-google-client-id
ADMIN_EMAIL_ALLOWLIST=admin@example.com
ADMIN_GOOGLE_SUB_ALLOWLIST=
```

예시 명령:

```bash
wrangler d1 create campus-reward-chain-db
wrangler d1 migrations apply campus-reward-chain-db --local
wrangler dev --port 8787
```

`wrangler.toml`에는 아래 D1 바인딩이 필요합니다.

```toml
[[d1_databases]]
binding = "DB"
database_name = "campus-reward-chain-db"
database_id = "REPLACE_WITH_D1_DATABASE_ID"
migrations_dir = "migrations"
```

## 지금 구현된 로그인 구조

- 공개 경로 `/`
  - Google 로그인
  - MetaMask 로그인
  - 본인 확인 후 학생/광고주 회원가입
- 숨은 관리자 경로 `/admin`
  - Google allowlist 로그인만 허용
  - 공개 회원가입과 MetaMask 가입은 비활성

## 다음 단계

1. D1 바인딩 실제 연결
2. campaign / mission / participation routes 구현
3. advertiser deposit / student withdrawal testnet 연동
4. admin hidden route와 운영 대시보드 구현
