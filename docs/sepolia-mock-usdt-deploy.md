# Sepolia Mock USDT 배포 가이드

이 문서는 현재 MVP에서 사용하는 `USDT_TOKEN_ADDRESS`를 직접 만들기 위한 최소 절차다.

대상 파일:

- 컨트랙트: [contracts/MockUSDT.sol](/Users/farrell/Documents/Playground/contracts/MockUSDT.sol)
- 환경변수 예시: [.env.example](/Users/farrell/Documents/Playground/.env.example)

## 1. 준비물

- MetaMask
- Sepolia 네트워크
- Sepolia ETH가 들어 있는 배포용 계정 1개
- Remix IDE

권장 역할:

- 계정 A: 광고주
- 계정 B: 학생
- 계정 C: 관리자
- 계정 D: 플랫폼 전송 지갑 겸 컨트랙트 배포 지갑

배포는 계정 D로 진행한다.

## 2. 배포 전 체크

- MetaMask에서 현재 네트워크를 `Sepolia`로 맞춘다.
- 계정 D에 Sepolia ETH가 있어야 한다.
- 서버에서 사용할 플랫폼 전송 지갑 주소와 MetaMask 현재 계정이 같아야 관리가 쉽다.

## 3. Remix에서 컨트랙트 열기

1. [Remix IDE](https://remix.ethereum.org/) 접속
2. `contracts/MockUSDT.sol` 내용을 새 파일로 붙여넣기
3. Solidity compiler 탭으로 이동
4. Compiler 버전을 `0.8.20` 이상으로 맞추고 `Compile MockUSDT.sol` 실행

## 4. Sepolia에 배포

1. `Deploy & Run Transactions` 탭 이동
2. Environment를 `Injected Provider - MetaMask`로 선택
3. MetaMask 연결 승인
4. 네트워크가 `Sepolia`인지 확인
5. Constructor 인자 입력

예시:

- `tokenName`: `Mock USDT`
- `tokenSymbol`: `USDT`
- `initialSupply`: `1000000000000`

설명:

- 이 토큰은 `decimals = 6`
- `1,000,000 USDT`를 만들고 싶으면 `1000000 * 10^6 = 1000000000000`

6. `Deploy` 클릭
7. MetaMask에서 가스비 승인
8. 배포 완료 후 컨트랙트 주소 복사

## 5. 플랫폼 지갑에 토큰 확보

배포 직후 초기 물량은 배포한 계정 D로 들어간다.

즉, 계정 D를 그대로 플랫폼 지갑으로 쓸 거면 추가 작업이 거의 없다.

다른 플랫폼 지갑을 쓸 경우:

1. Remix에서 배포된 컨트랙트 선택
2. `mint(to, value)` 호출
3. `to`에 플랫폼 지갑 주소 입력
4. `value`는 6 decimals 기준 수량 입력

예시:

- 5,000 USDT 민팅: `5000000000`

## 6. 프로젝트 `.env`에 넣기

프로젝트 루트 `.env` 파일에 아래 값을 넣는다.

```env
BLOCKCHAIN_MODE=testnet
CHAIN_NAME=sepolia
CHAIN_ID=11155111
RPC_URL=여기에_세폴리아_RPC
BLOCK_EXPLORER_URL=https://sepolia.etherscan.io

USDT_TOKEN_ADDRESS=방금_배포한_컨트랙트_주소

PLATFORM_PAYOUT_WALLET_ADDRESS=계정D_주소
PLATFORM_PAYOUT_PRIVATE_KEY=계정D_개인키
```

## 7. 로컬 서버 검증 순서

1. `node server.js`
2. 브라우저에서 `http://127.0.0.1:3000` 접속
3. 광고주, 학생, 관리자 계정 각각 MetaMask로 회원가입/로그인
4. 광고주가 캠페인/미션 생성
5. 학생이 미션 참여 후 증빙 제출
6. 광고주가 승인
7. 관리자가 지급 전송
8. 필요하면 관리자 화면에서 `pending tx 동기화`
9. 학생이 출금 요청
10. 관리자가 출금 전송

## 8. 자주 막히는 지점

- `PLATFORM_PAYOUT_PRIVATE_KEY`와 `PLATFORM_PAYOUT_WALLET_ADDRESS`가 서로 다름
- 플랫폼 지갑에 Sepolia ETH가 없음
- 플랫폼 지갑에 Mock USDT가 없음
- MetaMask 네트워크가 Sepolia가 아님
- `USDT_TOKEN_ADDRESS`를 잘못 넣음
- 배포는 성공했지만 receipt가 늦어서 잠시 `pending` 상태로 남음

## 9. 발표용 팁

- 배포 지갑과 플랫폼 전송 지갑을 같은 계정으로 잡는 게 가장 단순하다.
- 교수님 시연 직전에는 새로 배포하지 말고, 이미 민팅된 토큰 주소를 재사용하는 편이 안정적이다.
- 발표에서는 `실제 USDT가 아니라 Sepolia 테스트용 mock USDT`라고 명확히 말하면 된다.
