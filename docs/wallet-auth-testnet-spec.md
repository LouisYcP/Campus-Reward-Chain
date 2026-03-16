# 지갑 로그인 및 테스트넷 연동 설계

## 1. 목표

- 이메일 기반 데모 로그인 대신 `지갑 서명 기반 로그인`으로 전환한다.
- 지급과 출금은 `실제 테스트넷 트랜잭션`을 사용한다.
- UI는 체인 상태를 `pending`, `confirmed`, `failed` 기준으로 보여준다.

## 2. 지갑 로그인 흐름

### Step 1. 지갑 연결

- 프론트엔드가 MetaMask를 호출해 주소를 가져온다.

### Step 2. nonce 발급

- 프론트엔드가 서버에 지갑 주소를 전달한다.
- 서버는 1회용 nonce를 만든다.

예상 API:

- `POST /api/auth/wallet/nonce`

```json
{
  "walletAddress": "0x1234..."
}
```

응답:

```json
{
  "nonce": "login:usr_adv_demo:1711111111",
  "message": "Campus Reward Chain login nonce: login:usr_adv_demo:1711111111"
}
```

### Step 3. 서명

- 프론트엔드는 지갑으로 `message`를 서명한다.

### Step 4. 서명 검증

- 서버는 주소와 서명을 검증한다.
- 성공 시 JWT와 사용자 정보를 내려준다.

예상 API:

- `POST /api/auth/wallet/verify`

```json
{
  "walletAddress": "0x1234...",
  "signature": "0xabcdef...",
  "nonce": "login:usr_adv_demo:1711111111"
}
```

### Step 5. 세션 유지

- 프론트엔드는 JWT를 저장한다.
- 모든 API는 `Authorization: Bearer <token>`로 호출한다.

## 3. 계정 연결 규칙

- 한 지갑 주소는 한 사용자에게만 연결
- 광고주/학생 역할은 최초 가입 시 선택
- 이미 연결된 지갑은 다른 계정에 중복 연결 금지

## 4. 권장 백엔드 API

### 인증

- `POST /api/auth/wallet/nonce`
- `POST /api/auth/wallet/verify`
- `POST /api/auth/logout`
- `GET /api/auth/me`

### 지갑 연결

- `PATCH /api/users/me/wallet`
- `POST /api/users/me/wallet/disconnect`

## 5. 테스트넷 트랜잭션 흐름

### 광고주 예치

1. 광고주가 플랫폼 지갑 또는 계약 주소로 토큰 전송
2. 서버가 txHash 저장
3. 서버가 receipt 확인 후 `confirmed`로 변경
4. 광고주 잔액 반영

### 광고주 승인 후 지급

1. 광고주가 제출 승인
2. 서버가 payout job 생성
3. 운영 지갑이 학생 주소로 토큰 전송
4. txHash 저장
5. receipt 확인 후 `paid` 처리

### 학생 출금

1. 학생이 출금 요청
2. 관리자 또는 자동 워커가 출금 실행
3. txHash 저장
4. receipt 확인 후 완료 처리

## 6. 트랜잭션 상태 모델

현재 `pending/confirmed/failed`만으로는 부족하다.

추천 상태:

- `created`
- `signing_required`
- `submitted`
- `pending_onchain`
- `confirmed`
- `failed`
- `replaced`

## 7. 저장해야 할 필드

### WalletNonce

```json
{
  "walletAddress": "string",
  "nonce": "string",
  "message": "string",
  "expiresAt": "Date",
  "usedAt": "Date | null"
}
```

### BlockchainTransaction

```json
{
  "id": "string",
  "type": "deposit | payout | withdrawal",
  "status": "created | submitted | pending_onchain | confirmed | failed",
  "fromAddress": "string",
  "toAddress": "string",
  "tokenAddress": "string",
  "amount": 0,
  "txHash": "string | null",
  "blockNumber": "number | null",
  "failureReason": "string | null",
  "relatedEntityType": "campaign | participation | withdrawal",
  "relatedEntityId": "string",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

## 8. 테스트넷 기준 권장 선택

- 네트워크: `Sepolia`
- 토큰: `mock USDT` 또는 직접 배포한 ERC-20
- 운영 지갑: 서버 전용 1개
- 광고주/학생: MetaMask 지갑

## 9. `.env`에 넣을 값

이 값들은 [.env.example](/Users/farrell/Documents/Playground/.env.example) 기준으로 관리한다.

- `CHAIN_NAME`
- `CHAIN_ID`
- `RPC_URL`
- `BLOCK_EXPLORER_URL`
- `USDT_TOKEN_ADDRESS`
- `MISSION_REWARD_CONTRACT_ADDRESS`
- `PLATFORM_PAYOUT_WALLET_ADDRESS`
- `PLATFORM_PAYOUT_PRIVATE_KEY`
- `JWT_SECRET`

## 10. 로컬 테스트 순서

1. 서버 실행
2. MetaMask에서 Sepolia 연결
3. 광고주 지갑 연결
4. nonce 발급
5. 서명 로그인
6. 학생 지갑 연결
7. 제출 승인
8. 관리자 payout 실행
9. txHash 확인
10. explorer에서 receipt 확인

## 11. 완료 기준

- 이메일 없이 지갑 서명으로 로그인 가능
- 지급 시 실제 테스트넷 txHash가 표시됨
- 실패 트랜잭션이 `failed`로 남고 재시도 가능
- 같은 tx가 중복 반영되지 않음
