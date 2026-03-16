# 블록체인 기반 광고 미션 플랫폼 데이터/API 초안

## 1. 도메인 모델

### User

```json
{
  "_id": "ObjectId",
  "role": "advertiser | student | admin",
  "authProvider": "local | google",
  "email": "string",
  "passwordHash": "string | null",
  "name": "string",
  "phone": "string",
  "profileImageUrl": "string | null",
  "walletAddress": "string | null",
  "twoFactorEnabled": true,
  "status": "active | suspended",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### AdvertiserProfile

```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "companyName": "string",
  "businessNumber": "string",
  "depositBalance": 0,
  "lockedBalance": 0,
  "availableBalance": 0,
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### StudentProfile

```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "schoolName": "string",
  "grade": "string",
  "rewardBalance": 0,
  "withdrawableBalance": 0,
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### Campaign

```json
{
  "_id": "ObjectId",
  "advertiserId": "ObjectId",
  "title": "string",
  "description": "string",
  "startDate": "Date",
  "endDate": "Date",
  "budgetUsdt": 0,
  "reservedUsdt": 0,
  "spentUsdt": 0,
  "status": "draft | active | paused | ended",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### Mission

```json
{
  "_id": "ObjectId",
  "campaignId": "ObjectId",
  "advertiserId": "ObjectId",
  "title": "string",
  "description": "string",
  "rewardUsdt": 0,
  "submissionType": "text | image | survey | mixed",
  "maxParticipants": 0,
  "currentParticipants": 0,
  "status": "draft | active | closed",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### MissionParticipation

```json
{
  "_id": "ObjectId",
  "missionId": "ObjectId",
  "studentId": "ObjectId",
  "status": "joined | submitted | approved | rejected | paid",
  "joinedAt": "Date",
  "submittedAt": "Date | null",
  "approvedAt": "Date | null",
  "rejectedAt": "Date | null",
  "rejectionReason": "string | null",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### MissionSubmission

```json
{
  "_id": "ObjectId",
  "participationId": "ObjectId",
  "studentId": "ObjectId",
  "textAnswer": "string | null",
  "imageUrls": ["string"],
  "externalUrl": "string | null",
  "submittedAt": "Date",
  "reviewedBy": "ObjectId | null",
  "reviewNote": "string | null"
}
```

### WalletTransaction

```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "type": "deposit | reward | withdraw",
  "direction": "in | out",
  "asset": "USDT",
  "amount": 0,
  "status": "pending | confirmed | failed",
  "txHash": "string | null",
  "network": "string",
  "relatedEntityType": "campaign | participation | withdrawal | none",
  "relatedEntityId": "ObjectId | null",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### WithdrawalRequest

```json
{
  "_id": "ObjectId",
  "studentId": "ObjectId",
  "amountUsdt": 0,
  "walletAddress": "string",
  "status": "requested | approved | sent | failed | rejected",
  "approvedBy": "ObjectId | null",
  "txHash": "string | null",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

### AuditLog

```json
{
  "_id": "ObjectId",
  "actorUserId": "ObjectId",
  "action": "string",
  "targetType": "string",
  "targetId": "ObjectId | null",
  "metadata": {},
  "createdAt": "Date"
}
```

## 2. 상태 전이

### MissionParticipation.status

- `joined` -> `submitted`
- `submitted` -> `approved`
- `submitted` -> `rejected`
- `approved` -> `paid`

### WithdrawalRequest.status

- `requested` -> `approved`
- `approved` -> `sent`
- `approved` -> `failed`
- `requested` -> `rejected`

## 3. 핵심 비즈니스 규칙

- 광고주의 `availableBalance` 이상으로 캠페인 예산을 설정할 수 없다.
- 캠페인의 `budgetUsdt`를 초과하는 미션 예약 금액을 허용하지 않는다.
- 학생은 동일 미션에 한 번만 참여할 수 있다.
- 승인되지 않은 제출 건은 지급할 수 없다.
- 지급 성공 전까지 참여 상태를 `paid`로 바꾸지 않는다.
- 출금 요청 금액은 학생의 `withdrawableBalance` 이하이어야 한다.

## 4. API 초안

모든 응답 포맷은 다음을 기본으로 한다.

```json
{
  "success": true,
  "data": {},
  "error": null
}
```

## 5. 인증 API

### POST /api/auth/register

- 설명: 이메일 회원가입
- body:

```json
{
  "role": "advertiser",
  "email": "user@example.com",
  "password": "secret1234",
  "name": "홍길동",
  "phone": "010-0000-0000"
}
```

### POST /api/auth/login

- 설명: 이메일 로그인

### POST /api/auth/oauth/google

- 설명: Google 로그인 처리

### POST /api/auth/refresh

- 설명: 액세스 토큰 재발급

## 6. 사용자 API

### GET /api/users/me

- 설명: 내 정보 조회

### PATCH /api/users/me

- 설명: 내 정보 수정

### PATCH /api/users/me/wallet

- 설명: 내 지갑 주소 등록/수정

## 7. 광고주 API

### POST /api/advertiser/campaigns

- 설명: 캠페인 생성

```json
{
  "title": "신학기 캠퍼스 홍보",
  "description": "대학생 대상 체험 미션",
  "startDate": "2026-03-15T00:00:00.000Z",
  "endDate": "2026-04-15T00:00:00.000Z",
  "budgetUsdt": 1000
}
```

### GET /api/advertiser/campaigns

- 설명: 내 캠페인 목록 조회

### GET /api/advertiser/campaigns/:campaignId

- 설명: 캠페인 상세 조회

### PATCH /api/advertiser/campaigns/:campaignId

- 설명: 캠페인 수정

### POST /api/advertiser/campaigns/:campaignId/missions

- 설명: 미션 생성

```json
{
  "title": "사진 인증 업로드",
  "description": "행사 현장 사진 1장 업로드",
  "rewardUsdt": 5,
  "submissionType": "image",
  "maxParticipants": 100
}
```

### GET /api/advertiser/missions/:missionId/participants

- 설명: 미션 참여/제출 현황 조회

### POST /api/advertiser/:advertiserId/submissions/:submissionId/approve

- 설명: 광고주가 제출을 승인하고 보상 지급 대상으로 넘김

### POST /api/advertiser/:advertiserId/submissions/:submissionId/reject

- 설명: 광고주가 제출을 반려

```json
{
  "reason": "브랜드 노출 조건이 충족되지 않음"
}
```

### GET /api/advertiser/wallet/transactions

- 설명: 광고주 입금 및 사용 내역 조회

## 8. 학생 API

### GET /api/student/missions

- 설명: 참여 가능한 미션 목록 조회
- query: `status`, `campaignId`, `page`, `limit`

### GET /api/student/missions/:missionId

- 설명: 미션 상세 조회

### POST /api/student/missions/:missionId/join

- 설명: 미션 참여

### POST /api/student/participations/:participationId/submissions

- 설명: 증빙 제출

```json
{
  "textAnswer": "현장 참여 완료",
  "imageUrls": ["https://cdn.example.com/image1.jpg"],
  "externalUrl": null
}
```

### GET /api/student/rewards

- 설명: 보상 내역 조회

### POST /api/student/withdrawals

- 설명: 출금 요청 생성

```json
{
  "amountUsdt": 20,
  "walletAddress": "0x1234..."
}
```

### GET /api/student/withdrawals

- 설명: 내 출금 요청 목록

## 9. 관리자 API

### GET /api/admin/dashboard

- 설명: 기본 통계 조회

### GET /api/admin/submissions

- 설명: 광고주 검토 대기 제출 및 승인 완료 건 모니터링

### POST /api/admin/payouts/:participationId/send

- 설명: 보상 지급 실행

### GET /api/admin/wallet/transactions

- 설명: 전체 입출금/보상 트랜잭션 모니터링

## 10. 스마트 계약 역할 분리

MVP에서는 스마트 계약이 모든 비즈니스 로직을 직접 처리하지 않는다.

- 플랫폼 서버:
  - 사용자 인증
  - 캠페인/미션/참여/제출 상태 관리
  - 광고주 검수 승인
  - 지급 요청 생성
- 스마트 계약:
  - 지정된 주소로 USDT 또는 토큰 지급
  - 지급 트랜잭션 결과 기록

## 11. 백엔드 모듈 제안

- `auth`
- `users`
- `campaigns`
- `missions`
- `participations`
- `submissions`
- `wallet`
- `withdrawals`
- `admin`
- `blockchain`
- `audit`

## 12. 초기 개발 우선순위

1. 인증/권한
2. 캠페인/미션 CRUD
3. 학생 참여/제출
4. 광고주 검수
5. 지급 트랜잭션 연동
6. 출금 요청
