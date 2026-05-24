import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";

import { APP_DISPLAY_NAME, fallbackConfig } from "./app/config";
import { AuthHero } from "./features/auth/components/AuthHero";
import { AuthPanel } from "./features/auth/components/AuthPanel";
import { createRegisterForm, emptyRegisterForm, type RegisterFormState } from "./features/auth/model/register-form";
import { FlashModal } from "./features/feedback/FlashModal";
import { flashMessages, type FlashMessage } from "./features/feedback/messages";
import { WorkspaceView } from "./features/workspace/components/WorkspaceView";
import {
  getCurrentUser,
  getPublicConfig,
  linkWalletIdentity,
  logout,
  registerAccount,
  resetGoogleTestData,
  resetWalletTestData,
  requestWalletNonce,
  toPendingRegistration,
  unlinkWalletIdentity,
  verifyGoogleAccessToken,
  verifyWalletSignature
} from "./lib/api";
import { requestGoogleAccessToken } from "./lib/google";
import type { PendingRegistration, PublicConfig, PublicUser } from "./lib/types";
import { connectMetaMask, signWalletMessage } from "./lib/wallet";
import { shortenWalletAddress } from "./shared/lib/display";

function getWorkspacePathForRole(role: PublicUser["role"]) {
  if (role === "advertiser") {
    return "/advertiser";
  }

  if (role === "admin") {
    return "/admin";
  }

  return "/student";
}

function normalizePath(pathname: string) {
  return pathname.replace(/\/+$/, "") || "/";
}

function App() {
  const appDisplayName = APP_DISPLAY_NAME;
  const isAdminRoute =
    typeof window !== "undefined" && window.location.pathname.replace(/\/+$/, "").endsWith("/admin");
  const [config, setConfig] = useState<PublicConfig>(fallbackConfig);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistration | null>(null);
  const [registerForm, setRegisterForm] = useState<RegisterFormState>(emptyRegisterForm);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [flash, setFlash] = useState<FlashMessage | null>(null);
  const devToolsEnabled =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("dev") === "1";

  const googleEnabled = config.auth.googleEnabled && Boolean(config.auth.googleClientId);
  const showRegistration = Boolean(pendingRegistration) && !isAdminRoute;
  const showWalletButton = config.auth.walletEnabled && !isAdminRoute;
  const showGoogleReset =
    devToolsEnabled &&
    !isAdminRoute &&
    typeof window !== "undefined" &&
    ["localhost", "127.0.0.1"].includes(window.location.hostname);
  const isBusy = Boolean(busyAction);

  const setupIssues: string[] = [];

  if (!config.setup.databaseReady) {
    setupIssues.push("Cloudflare D1 연결이 아직 준비되지 않았습니다.");
  }

  if (!config.setup.sessionSecretReady) {
    setupIssues.push("SESSION_SECRET 값이 비어 있어 세션을 발급할 수 없습니다.");
  }

  if (!config.setup.googleClientReady) {
    setupIssues.push("Google Client ID가 연결되지 않아 소셜 로그인이 비활성화됩니다.");
  }

  if (isAdminRoute && !config.setup.adminAllowlistReady) {
    setupIssues.push("관리자 allowlist가 비어 있어 /admin 접근 제어가 불완전합니다.");
  }

  function resetRegistration() {
    setPendingRegistration(null);
    setRegisterForm(emptyRegisterForm);
  }

  function beginRegistration(next: PendingRegistration) {
    setPendingRegistration(next);
    setRegisterForm(createRegisterForm(next.profile));
  }

  function updateRegisterField(event: ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;

    setRegisterForm((current) => ({
      ...current,
      [name]: value
    }));
  }

  async function hydrateSession() {
    setLoading(true);

    try {
      const [nextConfig, nextUser] = await Promise.all([getPublicConfig(), getCurrentUser()]);
      setConfig(nextConfig);
      setCurrentUser(nextUser);
    } catch (error) {
      setFlash(flashMessages.setupLoadFailed(error instanceof Error ? error.message : "로그인 환경을 불러오지 못했습니다."));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleAuth() {
    setBusyAction("google");
    setFlash(null);

    try {
      const accessToken = await requestGoogleAccessToken(config.auth.googleClientId);
      const result = await verifyGoogleAccessToken(accessToken, isAdminRoute ? "admin" : "public");

      if (result.registrationRequired) {
        if (isAdminRoute) {
          setFlash(flashMessages.adminAllowlistDenied());
          return;
        }

        beginRegistration(toPendingRegistration(result));
        setFlash(flashMessages.googleRegistrationReady());
        return;
      }

      resetRegistration();
      setCurrentUser(result.user);
    } catch (error) {
      setFlash(flashMessages.googleLoginFailed(error instanceof Error ? error.message : "Google 로그인에 실패했습니다."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleWalletAuth() {
    setBusyAction("wallet");
    setFlash(null);

    try {
      const walletAddress = await connectMetaMask();
      const nonce = await requestWalletNonce(walletAddress);
      const signature = await signWalletMessage(walletAddress, nonce.message);
      const result = await verifyWalletSignature({
        walletAddress,
        nonce: nonce.nonce,
        signature
      });

      if (result.registrationRequired) {
        beginRegistration(toPendingRegistration(result));
        setFlash(flashMessages.walletRegistrationReady());
        return;
      }

      resetRegistration();
      setCurrentUser(result.user);
    } catch (error) {
      setFlash(flashMessages.walletLoginFailed(error instanceof Error ? error.message : "MetaMask 로그인에 실패했습니다."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleGoogleReset() {
    setBusyAction("google-reset");
    setFlash(null);

    try {
      const accessToken = await requestGoogleAccessToken(config.auth.googleClientId);
      const result = await resetGoogleTestData(accessToken);

      resetRegistration();
      setCurrentUser(null);
      setFlash(result.removed ? flashMessages.googleResetRemoved(result.email) : flashMessages.googleResetMissing(result.email));
    } catch (error) {
      setFlash(
        flashMessages.googleResetFailed(error instanceof Error ? error.message : "Google 테스트 데이터 초기화에 실패했습니다.")
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleWalletLink() {
    setBusyAction("wallet-link");
    setFlash(null);

    try {
      const walletAddress = await connectMetaMask();
      const nonce = await requestWalletNonce(walletAddress);
      const signature = await signWalletMessage(walletAddress, nonce.message);
      const result = await linkWalletIdentity({
        walletAddress,
        nonce: nonce.nonce,
        signature
      });

      setCurrentUser(result.user);
      setFlash(flashMessages.walletLinkSuccess());
    } catch (error) {
      setFlash(flashMessages.walletLinkFailed(error instanceof Error ? error.message : "지갑 연결에 실패했습니다."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleWalletUnlink() {
    setBusyAction("wallet-unlink");
    setFlash(null);

    try {
      const result = await unlinkWalletIdentity();
      setCurrentUser(result.user);
      setFlash(flashMessages.walletUnlinkSuccess());
    } catch (error) {
      setFlash(
        flashMessages.walletUnlinkFailed(error instanceof Error ? error.message : "지갑 연결 해제에 실패했습니다.")
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleWalletReset() {
    setBusyAction("wallet-reset");
    setFlash(null);

    try {
      const walletAddress = await connectMetaMask();
      const nonce = await requestWalletNonce(walletAddress);
      const signature = await signWalletMessage(walletAddress, nonce.message);
      const result = await resetWalletTestData({
        walletAddress,
        nonce: nonce.nonce,
        signature
      });

      resetRegistration();
      setCurrentUser(null);
      const shortWalletAddress = shortenWalletAddress(result.walletAddress);

      setFlash(
        result.mode === "unlinked"
          ? flashMessages.walletResetUnlinked(shortWalletAddress)
          : result.mode === "deleted"
            ? flashMessages.walletResetDeleted(shortWalletAddress)
            : flashMessages.walletResetMissing(shortWalletAddress)
      );
    } catch (error) {
      setFlash(
        flashMessages.walletResetFailed(error instanceof Error ? error.message : "MetaMask 테스트 데이터 초기화에 실패했습니다.")
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRegisterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!pendingRegistration) {
      setFlash(flashMessages.missingRegisterTicket());
      return;
    }

    setBusyAction("register");
    setFlash(null);

    try {
      const result = await registerAccount({
        ticket: pendingRegistration.ticket,
        ...registerForm
      });

      setCurrentUser(result.user);
      resetRegistration();
      setFlash(flashMessages.registerSuccess());
    } catch (error) {
      setFlash(flashMessages.registerFailed(error instanceof Error ? error.message : "회원가입 처리에 실패했습니다."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleLogout() {
    setBusyAction("logout");

    try {
      await logout();
      setCurrentUser(null);
      resetRegistration();

      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", isAdminRoute ? "/admin" : "/");
      }
    } catch (error) {
      setFlash(flashMessages.logoutFailed(error instanceof Error ? error.message : "로그아웃에 실패했습니다."));
    } finally {
      setBusyAction(null);
    }
  }

  useEffect(() => {
    void hydrateSession();
  }, []);

  useEffect(() => {
    if (!currentUser || typeof window === "undefined" || isAdminRoute) {
      return;
    }

    const targetPath = getWorkspacePathForRole(currentUser.role);

    if (normalizePath(window.location.pathname) !== targetPath) {
      window.history.replaceState(null, "", targetPath);
    }
  }, [currentUser, isAdminRoute]);

  useEffect(() => {
    if (!flash) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFlash(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [flash]);

  if (currentUser) {
    return (
      <div className="shell">
        <div className="shell-glow shell-glow-top" />
        <div className="shell-glow shell-glow-bottom" />
        <WorkspaceView
          currentUser={currentUser}
          appDisplayName={appDisplayName}
          config={config}
          isAdminRoute={isAdminRoute}
          busyAction={busyAction}
          onWalletLink={() => void handleWalletLink()}
          onWalletUnlink={() => void handleWalletUnlink()}
          onLogout={() => void handleLogout()}
        />
        <FlashModal flash={flash} onClose={() => setFlash(null)} />
      </div>
    );
  }

  return (
    <div className="shell">
      <div className="shell-glow shell-glow-top" />
      <div className="shell-glow shell-glow-bottom" />
      <main className="auth-shell">
        <header className="brand-bar brand-bar-empty" aria-hidden="true">
          <div className="brand-placeholder" />
        </header>

        <section className="auth-layout">
          <AuthHero appDisplayName={appDisplayName} isAdminRoute={isAdminRoute} />
          <AuthPanel
            showRegistration={showRegistration}
            pendingRegistration={pendingRegistration}
            registerForm={registerForm}
            loading={loading}
            setupIssues={setupIssues}
            googleEnabled={googleEnabled}
            showGoogleReset={showGoogleReset}
            showWalletButton={showWalletButton}
            busyAction={busyAction}
            isBusy={isBusy}
            onGoogleAuth={() => void handleGoogleAuth()}
            onGoogleReset={() => void handleGoogleReset()}
            onWalletAuth={() => void handleWalletAuth()}
            onWalletReset={() => void handleWalletReset()}
            onRegisterSubmit={handleRegisterSubmit}
            onRegisterFieldChange={updateRegisterField}
            onRegisterRoleChange={(role) => setRegisterForm((current) => ({ ...current, role }))}
            onBackToSignIn={resetRegistration}
          />
        </section>
      </main>
      <FlashModal flash={flash} onClose={() => setFlash(null)} />
    </div>
  );
}

export default App;
