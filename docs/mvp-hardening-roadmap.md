# MVP 하드닝 로드맵

## 1. 현재 상태 진단

현재 코드는 `데모용 단일 파일 구조`에 가깝다.

- 프론트엔드 핵심 로직이 [app.js](/Users/farrell/Documents/Playground/public/app.js) 에 집중되어 있다.
- 백엔드 API, 비즈니스 로직, 저장소 로직이 [server.js](/Users/farrell/Documents/Playground/server.js) 하나에 모여 있다.
- 지갑 로그인, 실제 테스트넷 트랜잭션, 트랜잭션 상태 추적이 아직 없다.
- DB는 로컬 JSON 기반이며, 실제 제품 단계의 동시성/복구/감사 요구사항을 만족하지 못한다.

## 2. 우선순위

### P0. 졸업작품 MVP 필수

- 지갑 연결 기반 로그인
- nonce 서명 검증 기반 인증
- 테스트넷 트랜잭션 전송 및 조회
- 트랜잭션 상태 모델 도입
- 프론트/백엔드 파일 분리
- 역할별 권한 검증 강화

### P1. 발표 품질과 안정성 강화

- 증빙 파일 업로드 분리
- 감사 로그
- 실패 재시도와 중복 지급 방지
- 관리자 모니터링 고도화
- 테스트 코드 추가

### P2. 마감 전 UI 개선

- 레이아웃 간격과 카드 정렬 정리
- 상태 뱃지/알림 문구 통일
- 모바일 반응형 보강

## 3. 추천 작업 순서

### Phase 1. 구조 분리

- 프론트엔드 공통 유틸 분리
- 백엔드 런타임 설정 분리
- 기능 단위 디렉터리 구조 도입

완료 기준:

- `app.js`, `server.js`가 각각 40% 이상 축소
- 공통 함수가 별도 모듈에서 재사용됨

### Phase 2. 지갑 인증

- MetaMask 연결
- 서버 nonce 발급
- 서명 검증
- JWT 발급
- 사용자 계정과 지갑 주소 매핑

완료 기준:

- 이메일 하드코딩 로그인 제거 가능
- 지갑 서명 없이는 로그인 불가

### Phase 3. 테스트넷 결제

- 테스트넷 RPC 연결
- mock USDT 또는 테스트용 토큰 연결
- 보상 지급 트랜잭션 생성
- txHash 저장
- receipt polling 또는 event sync

완료 기준:

- 지급 시 실제 테스트넷 txHash가 생성됨
- 실패/성공 상태가 UI에 반영됨

### Phase 4. 데이터 계층 정리

- MongoDB 전환
- repository/service 계층 분리
- 미션, 제출, 지급, 출금 상태 정규화

완료 기준:

- JSON 파일 제거
- DB 상태와 비즈니스 규칙이 분리됨

## 4. 목표 폴더 구조

```text
Playground/
  public/
    app.js
    index.html
    styles.css
    lib/
      client-state.js
      formatters.js
      http.js
    features/
      auth/
      advertiser/
      student/
      admin/
  src/
    config/
      runtime.js
    routes/
    controllers/
    services/
    repositories/
    blockchain/
    validators/
    store/
```

## 5. 백엔드 모듈 분리 기준

### routes

- URL 라우팅만 담당

### controllers

- 요청 파싱, 응답 포맷팅

### services

- 승인, 지급, 출금 같은 비즈니스 규칙

### repositories

- DB 또는 저장소 접근

### blockchain

- nonce 생성
- 서명 검증
- 토큰 전송
- receipt 조회

## 6. 프론트엔드 모듈 분리 기준

### lib

- 공통 상태
- HTTP 호출
- 포맷 함수

### features/auth

- 지갑 연결
- 서명 요청
- 로그인 상태 관리

### features/advertiser

- 캠페인/미션 생성
- 제출 검토

### features/student

- 미션 참여
- 증빙 제출
- 출금 요청

### features/admin

- 지급 큐
- 출금 큐
- 전체 원장 모니터링

## 7. 실제 MVP에서 빠지면 안 되는 것

- 지갑 소유권 증명
- 중복 지급 방지
- 승인/반려 감사 로그
- tx 실패 재처리
- 온체인/오프체인 정합성 체크
- 파일 업로드 보안 검증
- 권한 검증
- 최소 통합 테스트

## 8. 바로 다음 구현 추천

1. 지갑 로그인용 API 추가
2. MetaMask 연결 UI 추가
3. 테스트넷 mock USDT 기준 지급 서비스 추가
4. `server.js`를 `routes/controllers/services`로 분할
5. `app.js`를 `auth/advertiser/student/admin`로 분할
