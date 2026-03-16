# Campus Reward Chain MVP

교수님 면담 전에 빠르게 시연할 수 있도록 만든 단일 웹 MVP입니다.  
외부 의존성 없이 `Node.js`만 있으면 바로 실행됩니다.

## 실행

```bash
node server.js
```

`npm start`로 실행해도 됩니다.  
서버가 뜨면 브라우저에서 `http://127.0.0.1:3000`으로 접속합니다.

## 로그인 방식

- MetaMask 연결 후 메시지 서명으로 로그인합니다.
- 회원가입 시 연결된 지갑 주소가 계정에 귀속됩니다.
- 관리자도 현재 로컬 MVP에서는 지갑 기반으로 생성할 수 있습니다.

## 구현 범위

- MetaMask 지갑 연결
- nonce 발급 및 서명 로그인
- 광고주 MetaMask 예치
- 캠페인 생성
- 미션 생성
- 학생 미션 참여
- 학생 증빙 제출
- 광고주 제출 승인/반려
- 광고주 승인 즉시 보상 적립
- 학생 자동 출금 실행
- 관리자 유저 벤/해제
- 전체 트랜잭션 원장 확인
- pending 트랜잭션 동기화

## 발표용 추천 시나리오

1. 광고주 계정으로 로그인
2. MetaMask로 예치 후 캠페인/미션 생성
3. 학생 계정으로 전환
4. 미션 참여 후 증빙 제출
5. 광고주 계정으로 돌아가 제출 승인
6. 학생 계정으로 돌아가 플랫폼 잔액과 자동 출금 실행 확인
7. 관리자 계정으로 전환해 벤/해제와 체인 모니터링 확인

## 데이터 초기화

관리자 화면의 `데모 데이터 초기화` 버튼을 누르면 시드 상태로 되돌아갑니다.

## 준비 체크리스트

- 교수님 면담 준비 문서: [docs/professor-demo-prep.md](/Users/farrell/Documents/Playground/docs/professor-demo-prep.md)
- 환경변수 템플릿: [.env.example](/Users/farrell/Documents/Playground/.env.example)
- MVP 구조/우선순위 로드맵: [docs/mvp-hardening-roadmap.md](/Users/farrell/Documents/Playground/docs/mvp-hardening-roadmap.md)
- 지갑 로그인/테스트넷 설계: [docs/wallet-auth-testnet-spec.md](/Users/farrell/Documents/Playground/docs/wallet-auth-testnet-spec.md)

## 참고

- 로그인은 실제 지갑 서명 기반입니다.
- `BLOCKCHAIN_MODE=testnet`이며 RPC/토큰/플랫폼 지갑이 설정되어 있으면 광고주 예치와 학생 출금은 실제 테스트넷 ERC-20 전송을 사용합니다.
- 광고주 승인 시 보상은 플랫폼 내부 원장에서 즉시 적립되고, 학생 출금 요청 시 자동으로 온체인 전송을 시도합니다.
- 관리자는 정산 승인자가 아니라 운영 모니터링과 유저 벤/해제 역할만 가집니다.
- 테스트넷에서는 전송 직후 `pending` 상태가 될 수 있으며, 관리자 화면의 `pending tx 동기화` 버튼이나 `/api/state` 호출 시 receipt를 조회해 `confirmed` 또는 `failed`로 반영합니다.
- 데이터는 첫 실행 시 `/Users/farrell/Documents/Playground/data/db.json`에 생성됩니다.
