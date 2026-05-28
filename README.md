# Campus Reward Chain

광고주-학생 보상 흐름을 주제로 만든 졸업작품 저장소입니다.
현재 레포는 광고주용 React 웹 앱, 학생용 React Native 모바일 앱, Cloudflare Workers API로 구성되어 있습니다.

## Repository Layout

- [`apps/web`](apps/web): React + TypeScript + Vite 광고주 웹 대시보드
- [`apps/api`](apps/api): Hono + Cloudflare Workers API
- [`apps/mobile`](apps/mobile): Expo + React Native 학생 모바일 앱
- [`docs/`](docs): 구조/로드맵/테스트넷 관련 문서

새 구조는 `Node 22.12+` 기준이며, 루트 [`.nvmrc`](.nvmrc)에 `22.12.0`을 고정해두었습니다.

## Current Status

### `apps/web`

- 로그인 랜딩 및 가입 UI
- Google / MetaMask 기반 인증 진입
- 세션 기반 사용자 상태 렌더링
- 광고주 워크스페이스 UI

### `apps/mobile`

- 학생 전용 로그인 / 회원가입 / 홈 / 미션 / 보상 / MY 네이티브 화면
- 기존 `/api/mobile/auth/*` 인증 분기 사용
- Expo 기반 iOS 개발 빌드

### `apps/api`

- Google 검증
- wallet nonce/signature 인증
- 공개 회원가입
- Cloudflare D1 기반 API 구조 준비

## Quick Start

### Web/API 실행

```bash
nvm use
npm install
npm run dev:web
npm run dev:mobile
npm run dev:api
```

중요:

- 전체 워크스페이스는 `Node 22.12+` 이상이 필요합니다.
- `apps/api`는 D1 바인딩과 `.dev.vars`가 준비돼야 실제 인증이 동작합니다.
- API 준비물은 [`apps/api/README.md`](apps/api/README.md)에 정리했습니다.

셋업 상태만 빠르게 확인하려면:

```bash
npm run setup:api
```

### iPhone 개발 빌드

학생 모바일 앱은 `apps/mobile` React Native 앱으로 분리되어 있습니다. iPhone에서 API를 붙여 테스트하려면 Mac과 iPhone을 같은 Wi-Fi에 연결한 뒤 API 개발 서버를 LAN에서 접근 가능하게 실행합니다.

```bash
npm run dev:api
```

iPhone Google 로그인은 Google Cloud Console에서 iOS OAuth Client를 하나 더 만든 뒤 사용합니다.

- Application type: `iOS`
- Bundle ID: `com.devchanpark.campusrewardchain`
- 생성된 Client ID를 `GOOGLE_IOS_CLIENT_ID` 또는 `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`에 입력

```bash
npm run prebuild:mobile:ios
npm run ios:mobile
```

로컬 iPhone에서 API가 `127.0.0.1`로 붙지 않으면 `EXPO_PUBLIC_API_BASE_URL=http://Mac의-LAN-IP:8787` 형태로 지정합니다.

## Authentication Flow

### 공개 사용자

- Google 로그인
- MetaMask 로그인
- 본인 확인 후 `student` 또는 `advertiser` 회원가입

## What Is Implemented

- 광고주 공개 로그인 화면
- 학생 React Native 로그인 화면
- Google 로그인 버튼 렌더링 구조
- MetaMask nonce/signature 로그인 구조
- 본인 확인 후 학생/광고주 회원가입 폼
- 광고주 Overview / Managing / Analytics / Deposit / Settings 화면
- 학생 모바일 Home / Missions / Rewards / My 네이티브 화면

## What Is Next

1. 광고주 대시보드 더미 데이터 API 연동
2. `campaign / mission / participation` API 구현
3. advertiser deposit / student withdrawal testnet 흐름 구현
4. 학생 모바일 화면의 실제 API 데이터 연동
5. iOS 네이티브 지갑 연결 흐름 검토
6. Cloudflare Pages + Workers 배포

## Setup Files

- 환경변수 템플릿: [`.env.example`](.env.example)
- API 로컬 개발 변수 예시: [`apps/api/.dev.vars.example`](apps/api/.dev.vars.example)
- 지갑 로그인/테스트넷 설계: [`docs/wallet-auth-testnet-spec.md`](docs/wallet-auth-testnet-spec.md)
- 아키텍처 메모: [`docs/replatform-architecture.md`](docs/replatform-architecture.md)

## GitHub Upload Notes

- 실제 비밀값은 절대 커밋하지 않습니다.
- `.env`, `apps/api/.dev.vars`, `node_modules`, build 산출물, Codex 렌더 산출물은 `.gitignore`에 제외했습니다.
- 로컬 보고서용 `.docx`, `.png` 자료는 포함 여부를 확인한 뒤 따로 올리는 것을 권장합니다.
