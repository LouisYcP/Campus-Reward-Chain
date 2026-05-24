import type { ChangeEvent, FormEvent } from "react";

import googleMark from "../../../assets/google.svg";
import metamaskMark from "../../../assets/metamask.svg";
import type { PendingRegistration } from "../../../lib/types";
import { shortenWalletAddress } from "../../../shared/lib/display";
import type { RegisterFormState } from "../model/register-form";

type AuthPanelProps = {
  showRegistration: boolean;
  pendingRegistration: PendingRegistration | null;
  registerForm: RegisterFormState;
  loading: boolean;
  setupIssues: string[];
  googleEnabled: boolean;
  showGoogleReset: boolean;
  showWalletButton: boolean;
  busyAction: string | null;
  isBusy: boolean;
  onGoogleAuth: () => void;
  onGoogleReset: () => void;
  onWalletAuth: () => void;
  onWalletReset: () => void;
  onRegisterSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onRegisterFieldChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onRegisterRoleChange: (role: "student" | "advertiser") => void;
  onBackToSignIn: () => void;
};

function renderSetupIssues(setupIssues: string[]) {
  if (!setupIssues.length) {
    return null;
  }

  return (
    <div className="setup-card">
      <p className="setup-title">환경 점검</p>
      <ul>
        {setupIssues.map((issue) => (
          <li key={issue}>{issue}</li>
        ))}
      </ul>
    </div>
  );
}

function renderLoadingState() {
  return (
    <div className="loading-card">
      <span className="loading-dot" />
      <p>로그인 환경을 준비하고 있습니다...</p>
    </div>
  );
}

function RegistrationSection({
  pendingRegistration,
  registerForm,
  busyAction,
  onRegisterSubmit,
  onRegisterFieldChange,
  onRegisterRoleChange,
  onBackToSignIn
}: {
  pendingRegistration: PendingRegistration;
  registerForm: RegisterFormState;
  busyAction: string | null;
  onRegisterSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onRegisterFieldChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onRegisterRoleChange: (role: "student" | "advertiser") => void;
  onBackToSignIn: () => void;
}) {
  const activeIdentityMark = pendingRegistration.authMethod === "wallet" ? metamaskMark : googleMark;
  const activeIdentityLabel = pendingRegistration.authMethod === "wallet" ? "MetaMask" : "Google";
  const activeIdentityValue = pendingRegistration.profile.walletAddress
    ? shortenWalletAddress(pendingRegistration.profile.walletAddress)
    : pendingRegistration.profile.email || "인증 완료";

  return (
    <div className="register-shell">
      <div className="identity-card">
        <img src={activeIdentityMark} alt="" className="identity-mark" />
        <div>
          <p className="identity-label">{activeIdentityLabel}로 연결됨</p>
          <strong>{activeIdentityValue}</strong>
        </div>
      </div>

      <div className="role-switch" role="tablist" aria-label="Role selection">
        <button
          type="button"
          className={registerForm.role === "student" ? "role-chip role-chip-active" : "role-chip"}
          onClick={() => onRegisterRoleChange("student")}
        >
          일반 사용자
        </button>
        <button
          type="button"
          className={registerForm.role === "advertiser" ? "role-chip role-chip-active" : "role-chip"}
          onClick={() => onRegisterRoleChange("advertiser")}
        >
          광고주
        </button>
      </div>

      <form className="register-form" onSubmit={onRegisterSubmit}>
        <label className="field field-full">
          <span>이름</span>
          <input
            name="name"
            value={registerForm.name}
            onChange={onRegisterFieldChange}
            placeholder="이름을 입력하세요"
            required
          />
        </label>

        {pendingRegistration.authMethod === "wallet" ? (
          <label className="field field-full">
            <span>이메일</span>
            <input
              name="email"
              type="email"
              value={registerForm.email}
              onChange={onRegisterFieldChange}
              placeholder="name@example.com"
              required
            />
          </label>
        ) : (
          <label className="field field-full">
            <span>이메일</span>
            <input value={pendingRegistration.profile.email || ""} disabled readOnly />
          </label>
        )}

        <label className="field field-full">
          <span>전화번호</span>
          <input
            name="phone"
            value={registerForm.phone}
            onChange={onRegisterFieldChange}
            placeholder="010-0000-0000"
            required
          />
        </label>

        {registerForm.role === "advertiser" ? (
          <label className="field field-full">
            <span>회사명</span>
            <input
              name="companyName"
              value={registerForm.companyName}
              onChange={onRegisterFieldChange}
              placeholder="회사 또는 브랜드명을 입력하세요"
              required
            />
          </label>
        ) : null}

        <button className="primary-button" type="submit" disabled={busyAction === "register"}>
          {busyAction === "register" ? "계정 생성 중..." : "가입 완료하기"}
        </button>
      </form>

      <button className="text-button" type="button" onClick={onBackToSignIn}>
        로그인으로 돌아가기
      </button>
    </div>
  );
}

function DevResetActions({
  googleEnabled,
  showResetButtons,
  busyAction,
  isBusy,
  onGoogleReset,
  onWalletReset
}: {
  googleEnabled: boolean;
  showResetButtons: boolean;
  busyAction: string | null;
  isBusy: boolean;
  onGoogleReset: () => void;
  onWalletReset: () => void;
}) {
  if (!showResetButtons) {
    return null;
  }

  return (
    <details className="dev-reset-panel">
      <summary>개발 도구</summary>
      <div className="dev-reset-actions">
        <button
          className="text-button text-button-muted"
          type="button"
          onClick={onGoogleReset}
          disabled={isBusy || !googleEnabled}
        >
          {busyAction === "google-reset" ? "초기화 중..." : "Google 테스트 계정 초기화"}
        </button>
        <button className="text-button text-button-muted" type="button" onClick={onWalletReset} disabled={isBusy}>
          {busyAction === "wallet-reset" ? "초기화 중..." : "MetaMask 테스트 계정 초기화"}
        </button>
      </div>
    </details>
  );
}

function SignInActions({
  googleEnabled,
  showGoogleReset,
  showWalletButton,
  busyAction,
  isBusy,
  onGoogleAuth,
  onGoogleReset,
  onWalletAuth,
  onWalletReset
}: {
  googleEnabled: boolean;
  showGoogleReset: boolean;
  showWalletButton: boolean;
  busyAction: string | null;
  isBusy: boolean;
  onGoogleAuth: () => void;
  onGoogleReset: () => void;
  onWalletAuth: () => void;
  onWalletReset: () => void;
}) {
  const showResetButtons = showGoogleReset;

  return (
    <div className="auth-stack">
      <button
        className="provider-button provider-button-google"
        type="button"
        onClick={onGoogleAuth}
        disabled={isBusy || !googleEnabled}
      >
        <span className="provider-copy-main">
          <img src={googleMark} alt="" className="provider-icon" />
          <span className="provider-button-label">Google로 계속하기</span>
        </span>
      </button>

      {showWalletButton ? (
        <>
          <button className="provider-button provider-button-wallet" type="button" onClick={onWalletAuth} disabled={isBusy}>
            <span className="provider-copy-main">
              <img src={metamaskMark} alt="" className="provider-icon provider-icon-wallet" />
              <span className="provider-button-label">MetaMask로 계속하기</span>
            </span>
          </button>
        </>
      ) : null}

      <DevResetActions
        googleEnabled={googleEnabled}
        showResetButtons={showResetButtons}
        busyAction={busyAction}
        isBusy={isBusy}
        onGoogleReset={onGoogleReset}
        onWalletReset={onWalletReset}
      />
    </div>
  );
}

export function AuthPanel({
  showRegistration,
  pendingRegistration,
  registerForm,
  loading,
  setupIssues,
  googleEnabled,
  showGoogleReset,
  showWalletButton,
  busyAction,
  isBusy,
  onGoogleAuth,
  onGoogleReset,
  onWalletAuth,
  onWalletReset,
  onRegisterSubmit,
  onRegisterFieldChange,
  onRegisterRoleChange,
  onBackToSignIn
}: AuthPanelProps) {
  const panelClassName = [
    "auth-panel",
    showRegistration ? "auth-panel-register" : "",
    showRegistration && registerForm.role === "advertiser" ? "auth-panel-register-advertiser" : ""
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={panelClassName}>
      {showRegistration ? <p className="auth-eyebrow">계정 만들기</p> : null}
      <h2>{showRegistration ? "회원가입" : "로그인"}</h2>
      <p className="auth-panel-copy">
        {showRegistration ? "몇 가지 정보만 입력하면 바로 워크스페이스로 이동합니다." : "Google 또는 MetaMask로 안전하게 시작하세요."}
      </p>

      {renderSetupIssues(setupIssues)}

      {loading ? (
        renderLoadingState()
      ) : showRegistration && pendingRegistration ? (
        <RegistrationSection
          pendingRegistration={pendingRegistration}
          registerForm={registerForm}
          busyAction={busyAction}
          onRegisterSubmit={onRegisterSubmit}
          onRegisterFieldChange={onRegisterFieldChange}
          onRegisterRoleChange={onRegisterRoleChange}
          onBackToSignIn={onBackToSignIn}
        />
      ) : (
        <SignInActions
          googleEnabled={googleEnabled}
          showGoogleReset={showGoogleReset}
          showWalletButton={showWalletButton}
          busyAction={busyAction}
          isBusy={isBusy}
          onGoogleAuth={onGoogleAuth}
          onGoogleReset={onGoogleReset}
          onWalletAuth={onWalletAuth}
          onWalletReset={onWalletReset}
        />
      )}
    </div>
  );
}
