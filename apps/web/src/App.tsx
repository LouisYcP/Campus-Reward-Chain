import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";

import { APP_DISPLAY_NAME, fallbackConfig } from "./app/config";
import { AuthHero } from "./features/auth/components/AuthHero";
import { AuthPanel } from "./features/auth/components/AuthPanel";
import { createRegisterForm, emptyRegisterForm, type RegisterFormState } from "./features/auth/model/register-form";
import { FlashModal } from "./features/feedback/FlashModal";
import { flashMessages, type FlashMessage } from "./features/feedback/messages";
import { WorkspaceView } from "./features/workspace/components/WorkspaceView";
import {
  devLogin,
  getCurrentUser,
  getPublicConfig,
  linkWalletIdentity,
  logout,
  registerAccount,
  resetGoogleTestData,
  resetRegistrationTestData,
  resetWalletTestData,
  requestWalletNonce,
  toPendingRegistration,
  unlinkWalletIdentity,
  verifyGoogleAccessToken,
  verifyWalletSignature
} from "./lib/api";
import { isNativeGoogleAuthRuntime, requestGoogleAccessToken } from "./lib/google";
import type { PendingRegistration, PublicConfig, PublicUser } from "./lib/types";
import { connectMetaMask, signWalletMessage } from "./lib/wallet";
import { shortenWalletAddress } from "./shared/lib/display";

function getWorkspacePathForRole(role: PublicUser["role"]) {
  if (role === "advertiser") {
    return "/advertiser";
  }

  return "/student";
}

function normalizePath(pathname: string) {
  return pathname.replace(/\/+$/, "") || "/";
}

function toRoleRegisterForm(form: RegisterFormState, role: RegisterFormState["role"]): RegisterFormState {
  return {
    ...form,
    role,
    companyName: role === "student" ? "" : form.companyName
  };
}

function createStudentPreviewUser(): PublicUser {
  const now = new Date().toISOString();

  return {
    id: "student-preview",
    role: "student",
    status: "active",
    name: "박예찬",
    email: "student@example.com",
    phone: "010-0000-0000",
    avatarUrl: "",
    companyName: "",
    banReason: "",
    bannedAt: null,
    walletAddress: "0xb1530000000000000000000000000000001996b5",
    updatedAt: now,
    createdAt: now
  };
}

function App() {
  const appDisplayName = APP_DISPLAY_NAME;
  const [config, setConfig] = useState<PublicConfig>(fallbackConfig);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistration | null>(null);
  const [registerForm, setRegisterForm] = useState<RegisterFormState>(emptyRegisterForm);
  const [devResetEmail, setDevResetEmail] = useState("");
  const [devResetWalletAddress, setDevResetWalletAddress] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [flash, setFlash] = useState<FlashMessage | null>(null);
  const devToolsEnabled =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("dev") === "1";
  const studentPreviewEnabled =
    import.meta.env.DEV &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview") === "student";
  const previewStudentUser = studentPreviewEnabled ? createStudentPreviewUser() : null;

  const nativeGoogleAuthRuntime = isNativeGoogleAuthRuntime();
  const normalizedPathname = typeof window !== "undefined" ? normalizePath(window.location.pathname) : "/";
  const mobileRouteActive = normalizedPathname === "/mobile" || normalizedPathname.startsWith("/mobile/");
  const mobileAppRuntime = nativeGoogleAuthRuntime || mobileRouteActive;
  const authSurface = mobileAppRuntime ? "mobile" : "web";
  const forcedRegistrationRole: RegisterFormState["role"] = mobileAppRuntime ? "student" : "advertiser";
  const nativeGoogleClientReady = Boolean(config.auth.googleIosClientId || import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID);
  const googleEnabled = nativeGoogleAuthRuntime
    ? nativeGoogleClientReady
    : config.auth.googleEnabled && Boolean(config.auth.googleClientId);
  const showRegistration = Boolean(pendingRegistration);
  const showWalletButton = config.auth.walletEnabled;
  const showDevLogin = import.meta.env.DEV;
  const showRegistrationReset = import.meta.env.DEV || devToolsEnabled;
  const showGoogleReset = showRegistrationReset && devToolsEnabled;
  const isBusy = Boolean(busyAction);

  const setupIssues: string[] = [];

  if (!config.setup.databaseReady) {
    setupIssues.push("Cloudflare D1 연결이 아직 준비되지 않았습니다.");
  }

  if (!config.setup.sessionSecretReady) {
    setupIssues.push("SESSION_SECRET 값이 비어 있어 세션을 발급할 수 없습니다.");
  }

  if (!config.setup.googleClientReady && !(nativeGoogleAuthRuntime && nativeGoogleClientReady)) {
    setupIssues.push("Google Client ID가 연결되지 않아 소셜 로그인이 비활성화됩니다.");
  }

  if (nativeGoogleAuthRuntime && config.setup.googleClientReady && !nativeGoogleClientReady) {
    setupIssues.push("iPhone Google 로그인용 iOS Client ID가 필요합니다.");
  }

  function resetRegistration() {
    setPendingRegistration(null);
    setRegisterForm(toRoleRegisterForm(emptyRegisterForm, forcedRegistrationRole));
  }

  function beginRegistration(next: PendingRegistration) {
    setPendingRegistration(next);
    const nextRegisterForm = createRegisterForm(next.profile);

    setRegisterForm(toRoleRegisterForm(nextRegisterForm, forcedRegistrationRole));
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
      const [nextConfig, nextUser] = await Promise.all([getPublicConfig(), getCurrentUser({ surface: authSurface })]);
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
      const accessToken = await requestGoogleAccessToken({
        webClientId: config.auth.googleClientId,
        iosClientId: config.auth.googleIosClientId
      });
      const result = await verifyGoogleAccessToken(accessToken, { surface: authSurface });

      if (result.registrationRequired) {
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
      const result = await verifyWalletSignature(
        {
          walletAddress,
          nonce: nonce.nonce,
          signature
        },
        { surface: authSurface }
      );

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
      const accessToken = await requestGoogleAccessToken({
        webClientId: config.auth.googleClientId,
        iosClientId: config.auth.googleIosClientId
      });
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

  async function handleDevStudentLogin() {
    setBusyAction("dev-login");
    setFlash(null);

    try {
      const result = await devLogin("student");
      resetRegistration();
      setCurrentUser(result.user);
      setFlash(flashMessages.devLoginSuccess());
    } catch (error) {
      setFlash(flashMessages.devLoginFailed(error instanceof Error ? error.message : "개발용 로그인에 실패했습니다."));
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

  async function handleRegistrationReset() {
    setBusyAction("registration-reset");
    setFlash(null);

    try {
      const result = await resetRegistrationTestData({
        email: devResetEmail,
        walletAddress: devResetWalletAddress
      });

      resetRegistration();
      setCurrentUser(null);

      if (result.removed > 0) {
        setDevResetEmail("");
        setDevResetWalletAddress("");
        setFlash(flashMessages.registrationResetRemoved(result.removed));
        return;
      }

      setFlash(flashMessages.registrationResetMissing());
    } catch (error) {
      setFlash(
        flashMessages.registrationResetFailed(
          error instanceof Error ? error.message : "가입 테스트 데이터 초기화에 실패했습니다."
        )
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
      const nextRegisterForm = toRoleRegisterForm(registerForm, forcedRegistrationRole);
      const result = await registerAccount(
        {
          ticket: pendingRegistration.ticket,
          ...nextRegisterForm
        },
        { surface: authSurface }
      );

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
      await logout({ surface: authSurface });
      setCurrentUser(null);
      resetRegistration();

      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", mobileAppRuntime ? "/mobile" : "/");
      }
    } catch (error) {
      setFlash(flashMessages.logoutFailed(error instanceof Error ? error.message : "로그아웃에 실패했습니다."));
    } finally {
      setBusyAction(null);
    }
  }

  useEffect(() => {
    if (!mobileAppRuntime || mobileRouteActive || typeof window === "undefined") {
      return;
    }

    window.history.replaceState(null, "", "/mobile");
  }, [mobileAppRuntime, mobileRouteActive]);

  useEffect(() => {
    if (studentPreviewEnabled) {
      setLoading(false);
      return;
    }

    void hydrateSession();
  }, [studentPreviewEnabled]);

  useEffect(() => {
    if (!currentUser || studentPreviewEnabled || typeof window === "undefined") {
      return;
    }

    const targetPath = mobileAppRuntime ? "/mobile" : getWorkspacePathForRole(currentUser.role);

    if (normalizePath(window.location.pathname) !== targetPath) {
      window.history.replaceState(null, "", targetPath);
    }
  }, [currentUser, mobileAppRuntime, studentPreviewEnabled]);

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

  if (currentUser || previewStudentUser) {
    const renderedUser = previewStudentUser || currentUser;

    if (!renderedUser) {
      return null;
    }

    return (
      <div className="shell">
        <div className="shell-glow shell-glow-top" />
        <div className="shell-glow shell-glow-bottom" />
        <WorkspaceView
          currentUser={renderedUser}
          appDisplayName={appDisplayName}
          config={config}
          busyAction={busyAction}
          surface={mobileAppRuntime || studentPreviewEnabled ? "mobile" : "dashboard"}
          onWalletLink={() => {
            if (studentPreviewEnabled) {
              setFlash({ tone: "info", message: "모바일 미리보기에서는 실제 지갑 연결을 실행하지 않습니다." });
              return;
            }

            void handleWalletLink();
          }}
          onWalletUnlink={() => {
            if (studentPreviewEnabled) {
              return;
            }

            void handleWalletUnlink();
          }}
          onLogout={() => {
            if (studentPreviewEnabled) {
              setFlash({ tone: "info", message: "모바일 미리보기는 로그아웃할 세션이 없습니다." });
              return;
            }

            void handleLogout();
          }}
        />
        <FlashModal flash={flash} onClose={() => setFlash(null)} />
      </div>
    );
  }

  return (
    <div className="shell shell-auth">
      <div className="shell-glow shell-glow-top" />
      <div className="shell-glow shell-glow-bottom" />
      <main className="auth-shell">
        <header className="brand-bar brand-bar-empty" aria-hidden="true">
          <div className="brand-placeholder" />
        </header>

        <section className="auth-layout">
          <AuthHero appDisplayName={appDisplayName} />
          <AuthPanel
            showRegistration={showRegistration}
            pendingRegistration={pendingRegistration}
            registerForm={registerForm}
            devResetEmail={devResetEmail}
            devResetWalletAddress={devResetWalletAddress}
            loading={loading}
            setupIssues={setupIssues}
            googleEnabled={googleEnabled}
            showDevLogin={showDevLogin}
            showGoogleReset={showGoogleReset}
            showRegistrationReset={showRegistrationReset}
            showWalletButton={showWalletButton}
            busyAction={busyAction}
            isBusy={isBusy}
            forcedRegistrationRole={forcedRegistrationRole}
            onGoogleAuth={() => void handleGoogleAuth()}
            onDevStudentLogin={() => void handleDevStudentLogin()}
            onGoogleReset={() => void handleGoogleReset()}
            onWalletAuth={() => void handleWalletAuth()}
            onWalletReset={() => void handleWalletReset()}
            onRegistrationReset={() => void handleRegistrationReset()}
            onDevResetEmailChange={setDevResetEmail}
            onDevResetWalletAddressChange={setDevResetWalletAddress}
            onRegisterSubmit={handleRegisterSubmit}
            onRegisterFieldChange={updateRegisterField}
            onRegisterRoleChange={(role) =>
              setRegisterForm((current) =>
                toRoleRegisterForm(current, forcedRegistrationRole || role)
              )
            }
            onBackToSignIn={resetRegistration}
          />
        </section>
      </main>
      <FlashModal flash={flash} onClose={() => setFlash(null)} />
    </div>
  );
}

export default App;
