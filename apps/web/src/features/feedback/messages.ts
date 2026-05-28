export type FlashTone = "error" | "success" | "info";

export type FlashMessage = {
  tone: FlashTone;
  message: string;
};

export const flashMessages = {
  setupLoadFailed: (message: string): FlashMessage => ({
    tone: "error",
    message
  }),
  googleRegistrationReady: (): FlashMessage => ({
    tone: "info",
    message: "인증이 성공적으로 완료되었습니다!"
  }),
  googleLoginFailed: (message: string): FlashMessage => ({
    tone: "error",
    message
  }),
  walletRegistrationReady: (): FlashMessage => ({
    tone: "info",
    message: "인증이 성공적으로 완료되었습니다!"
  }),
  walletLoginFailed: (message: string): FlashMessage => ({
    tone: "error",
    message
  }),
  googleResetRemoved: (email: string): FlashMessage => ({
    tone: "success",
    message: `${email} 테스트 계정을 초기화했습니다.`
  }),
  googleResetMissing: (email: string): FlashMessage => ({
    tone: "info",
    message: `${email}에 연결된 테스트 계정을 찾지 못했습니다.`
  }),
  googleResetFailed: (message: string): FlashMessage => ({
    tone: "error",
    message
  }),
  registrationResetRemoved: (count: number): FlashMessage => ({
    tone: "success",
    message: `가입 테스트 데이터 ${count}건을 초기화했습니다.`
  }),
  registrationResetMissing: (): FlashMessage => ({
    tone: "info",
    message: "초기화할 가입내역을 찾지 못했습니다."
  }),
  registrationResetFailed: (message: string): FlashMessage => ({
    tone: "error",
    message
  }),
  devLoginSuccess: (role: "student" | "advertiser"): FlashMessage => ({
    tone: "success",
    message: role === "advertiser" ? "개발용 광고주 계정으로 로그인했습니다." : "개발용 학생 계정으로 로그인했습니다."
  }),
  devLoginFailed: (message: string): FlashMessage => ({
    tone: "error",
    message
  }),
  walletLinkSuccess: (): FlashMessage => ({
    tone: "success",
    message: "지갑 연결이 성공적으로 완료되었습니다!"
  }),
  walletUnlinkSuccess: (): FlashMessage => ({
    tone: "success",
    message: "지갑 연결이 해제되었습니다."
  }),
  walletLinkFailed: (message: string): FlashMessage => ({
    tone: "error",
    message
  }),
  walletUnlinkFailed: (message: string): FlashMessage => ({
    tone: "error",
    message
  }),
  walletResetUnlinked: (walletAddress: string): FlashMessage => ({
    tone: "success",
    message: `${walletAddress} 지갑 연결을 해제했습니다.`
  }),
  walletResetDeleted: (walletAddress: string): FlashMessage => ({
    tone: "success",
    message: `${walletAddress} 테스트 데이터를 초기화했습니다.`
  }),
  walletResetMissing: (walletAddress: string): FlashMessage => ({
    tone: "info",
    message: `${walletAddress}에 연결된 데이터를 찾지 못했습니다.`
  }),
  walletResetFailed: (message: string): FlashMessage => ({
    tone: "error",
    message
  }),
  missingRegisterTicket: (): FlashMessage => ({
    tone: "error",
    message: "가입 정보를 찾지 못했습니다."
  }),
  registerSuccess: (): FlashMessage => ({
    tone: "success",
    message: "가입이 완료되었습니다."
  }),
  registerFailed: (message: string): FlashMessage => ({
    tone: "error",
    message
  }),
  logoutFailed: (message: string): FlashMessage => ({
    tone: "error",
    message
  })
};
