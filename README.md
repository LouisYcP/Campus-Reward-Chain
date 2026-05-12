# Campus Reward Chain

광고주-학생 보상 흐름을 주제로 만든 졸업작품 저장소입니다.
현재 레포는 `기존 MVP`와 `재구성 중인 web/api 앱`을 함께 담고 있습니다.

## Repository Layout

- [`legacy/`](legacy): 기존 데모 MVP
- [`apps/web`](apps/web): React + TypeScript + Vite 웹 앱
- [`apps/api`](apps/api): Hono + Cloudflare Workers API
- [`docs/`](docs): 구조/로드맵/테스트넷 관련 문서

새 구조는 `Node 20.19+` 기준이며, 루트 [`.nvmrc`](.nvmrc)에 `22`를 고정해두었습니다.

## Current Status

### `legacy/`

- 교수님 시연용으로 유지 중인 단일 MVP
- 정적 프론트엔드 + Node 서버 기반
- 기존 흐름을 깨지 않고 보존하는 용도

### `apps/web`

- 로그인 랜딩 및 가입 UI
- Google / MetaMask 기반 인증 진입
- 세션 기반 사용자 상태 렌더링

### `apps/api`

- Google 검증
- wallet nonce/signature 인증
- 공개 회원가입과 관리자 allowlist 분기
- Cloudflare D1 기반 API 구조 준비

## Quick Start

### 1. Legacy MVP 실행

```bash
npm install
npm run start:legacy
```

브라우저에서 `http://127.0.0.1:3000`으로 접속합니다.

### 2. Replatformed Web/API 실행

```bash
npm install
npm run dev:web
npm run dev:api
```

중요:

- `apps/web`는 `Node 20.19+` 이상이 필요합니다.
- `apps/api`는 D1 바인딩과 `.dev.vars`가 준비돼야 실제 인증이 동작합니다.
- API 준비물은 [`apps/api/README.md`](apps/api/README.md)에 정리했습니다.

셋업 상태만 빠르게 확인하려면:

```bash
npm run setup:api
```

## Authentication Flow

### 공개 사용자

- Google 로그인
- MetaMask 로그인
- 본인 확인 후 `student` 또는 `advertiser` 회원가입

### 관리자

- 공개 회원가입 없음
- Google 로그인 후 allowlist 일치 시 관리자 세션 생성

## What Is Implemented

- 학생/광고주 공개 로그인 화면
- Google 로그인 버튼 렌더링 구조
- MetaMask nonce/signature 로그인 구조
- 본인 확인 후 학생/광고주 회원가입 폼
- `/admin` 경로의 숨은 관리자 로그인 구조

## What Is Next

1. D1 실제 연결
2. `campaign / mission / participation` API 이식
3. advertiser deposit / student withdrawal testnet 흐름 이식
4. hidden `/admin` 운영 화면 이식
5. Cloudflare Pages + Workers 배포

## Setup Files

- 환경변수 템플릿: [`.env.example`](.env.example)
- API 로컬 개발 변수 예시: [`apps/api/.dev.vars.example`](apps/api/.dev.vars.example)
- 교수님 면담 준비 문서: [`docs/professor-demo-prep.md`](docs/professor-demo-prep.md)
- MVP 구조/우선순위 로드맵: [`docs/mvp-hardening-roadmap.md`](docs/mvp-hardening-roadmap.md)
- 지갑 로그인/테스트넷 설계: [`docs/wallet-auth-testnet-spec.md`](docs/wallet-auth-testnet-spec.md)
- 아키텍처 메모: [`docs/replatform-architecture.md`](docs/replatform-architecture.md)

## GitHub Upload Notes

- 실제 비밀값은 절대 커밋하지 않습니다.
- `.env`, `apps/api/.dev.vars`, `node_modules`, build 산출물, Codex 렌더 산출물은 `.gitignore`에 제외했습니다.
- 로컬 보고서용 `.docx`, `.png` 자료는 포함 여부를 확인한 뒤 따로 올리는 것을 권장합니다.
