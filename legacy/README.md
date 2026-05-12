# Legacy MVP

이 폴더는 기존 단일 Node + vanilla JS MVP를 보관하는 구버전입니다.

## 실행

```bash
npm run start:legacy
```

## 구성

- `server.js`: 단일 Node 서버
- `public/`: 기존 프런트엔드
- `src/`: 기존 서비스 로직
- `data/`: 로컬 JSON 원장
- `contracts/`: 테스트용 mock token 계약

새 구조는 루트의 `apps/web`, `apps/api`를 기준으로 개발합니다.
