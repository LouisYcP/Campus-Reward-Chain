import { api } from "./lib/http.js";
import {
  badge,
  escapeHtml,
  formatDate,
  formatUsdt,
  roleLabel,
  setStableTokenSymbol,
  shortHash
} from "./lib/formatters.js";
import {
  clearWalletConnection,
  clearSession,
  currentUser,
  missionParticipation,
  saveAuthToken,
  saveCurrentUser,
  setAuthView,
  setFlash,
  setPendingGoogleProfile,
  setRegisterMethod,
  setWalletAddress,
  state,
  userById
} from "./lib/client-state.js";

const ERC20_TRANSFER_SELECTOR = "0xa9059cbb";
let googleAuthInitializedFor = "";

function encodePersonalSignMessage(message) {
  return `0x${Array.from(new TextEncoder().encode(message))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")}`;
}

function isMetaMaskProvider(provider) {
  if (!provider?.isMetaMask) {
    return false;
  }

  return !provider.isOkxWallet && !provider.isOKExWallet && !provider.isBraveWallet && !provider.isCoinbaseWallet;
}

function isMetaMaskProviderInfo(info) {
  if (!info) {
    return false;
  }

  return info.rdns === "io.metamask" || info.rdns === "io.metamask.flask" || /metamask/i.test(info.name);
}

function listLegacyMetaMaskCandidates() {
  if (!window.ethereum) {
    return [];
  }

  const candidates = Array.isArray(window.ethereum.providers)
    ? [...window.ethereum.providers, window.ethereum]
    : [window.ethereum];

  return candidates.filter((provider, index, collection) => {
    return collection.indexOf(provider) === index && isMetaMaskProvider(provider);
  });
}

function getWalletProviderSync() {
  return listLegacyMetaMaskCandidates()[0] || null;
}

async function discoverMetaMaskProvider(timeoutMs = 250) {
  if (typeof window === "undefined") {
    return null;
  }

  return new Promise((resolve) => {
    const seen = new Set();
    const discoveredProviders = [];

    function onAnnounce(event) {
      const detail = event.detail;

      if (!detail || seen.has(detail.info.uuid)) {
        return;
      }

      seen.add(detail.info.uuid);

      if (isMetaMaskProviderInfo(detail.info) && isMetaMaskProvider(detail.provider)) {
        discoveredProviders.push(detail.provider);
      }
    }

    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));

    window.setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      resolve(discoveredProviders[0] || null);
    }, timeoutMs);
  });
}

async function getWalletProvider() {
  const discoveredProvider = await discoverMetaMaskProvider();

  if (discoveredProvider) {
    return discoveredProvider;
  }

  return getWalletProviderSync();
}

function stripHexPrefix(value) {
  return String(value || "").replace(/^0x/i, "");
}

function leftPadHex(value, size = 64) {
  return String(value || "").padStart(size, "0");
}

function decimalToBaseUnits(value, decimals) {
  const normalized = String(value || "").trim();

  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    throw new Error("전송 금액 형식이 올바르지 않습니다.");
  }

  const [wholePart, fractionPart = ""] = normalized.split(".");

  if (fractionPart.length > decimals) {
    throw new Error(`소수점은 최대 ${decimals}자리까지 입력할 수 있습니다.`);
  }

  return BigInt(`${wholePart}${fractionPart.padEnd(decimals, "0")}`);
}

function encodeErc20Transfer(toAddress, rawAmount) {
  const addressHex = stripHexPrefix(toAddress);

  if (addressHex.length !== 40) {
    throw new Error("수신 토큰 주소 형식이 올바르지 않습니다.");
  }

  return `${ERC20_TRANSFER_SELECTOR}${leftPadHex(addressHex, 64)}${leftPadHex(
    BigInt(rawAmount).toString(16),
    64
  )}`;
}

async function submitAdvertiserDeposit(user, amount) {
  const provider = await getWalletProvider();

  if (!provider) {
    throw new Error("MetaMask provider를 찾을 수 없습니다. 이 서비스는 OKX Wallet이 아니라 MetaMask만 사용합니다.");
  }

  if (!state.walletAddress) {
    throw new Error("예치 전 MetaMask를 먼저 연결하세요.");
  }

  if (!user?.walletAddress || user.walletAddress.toLowerCase() !== state.walletAddress.toLowerCase()) {
    throw new Error("로그인한 광고주 계정과 현재 연결된 MetaMask 계정이 다릅니다.");
  }

  const chain = state.snapshot?.chain;

  if (!chain?.enabled) {
    await api(`/api/advertiser/${user.id}/deposits`, {
      method: "POST",
      body: { amount }
    });

    return {
      txHash: "",
      mode: "simulated"
    };
  }

  if (!chain.tokenAddress || !chain.platformPayoutAddress) {
    throw new Error("토큰 주소 또는 플랫폼 수신 지갑이 설정되지 않았습니다.");
  }

  const currentChainId = await provider.request({ method: "eth_chainId" });
  const expectedChainId = `0x${Number(chain.chainId).toString(16)}`;

  if (String(currentChainId).toLowerCase() !== expectedChainId.toLowerCase()) {
    throw new Error(`MetaMask 네트워크를 ${chain.network}로 맞춰주세요.`);
  }

  const rawAmount = decimalToBaseUnits(amount, Number(chain.tokenDecimals || 6));
  let txHash;

  try {
    txHash = await provider.request({
      method: "eth_sendTransaction",
      params: [
        {
          from: state.walletAddress,
          to: chain.tokenAddress,
          data: encodeErc20Transfer(chain.platformPayoutAddress, rawAmount)
        }
      ]
    });
  } catch (error) {
    if (error?.code === 4001) {
      throw new Error("MetaMask에서 예치 트랜잭션 서명을 취소했습니다.");
    }

    throw error;
  }

  await api(`/api/advertiser/${user.id}/deposits`, {
    method: "POST",
    body: {
      amount,
      txHash
    }
  });

  return {
    txHash,
    mode: "testnet"
  };
}

async function handleGoogleCredentialResponse(response) {
  const result = await api("/api/auth/google/verify", {
    method: "POST",
    body: {
      credential: response.credential
    }
  });

  if (result.registrationRequired) {
    setPendingGoogleProfile(result.profile);
    setRegisterMethod("google");
    setAuthView("register");
    setFlash("success", "Google 계정 확인이 완료되었습니다. 가입 정보를 마저 입력하세요.");
    render();
    return;
  }

  setPendingGoogleProfile(null);
  saveAuthToken(result.token);
  saveCurrentUser(result.user.id);
  setFlash("success", `${result.user.name} 계정으로 Google 로그인했습니다.`);
  await refreshState();
}

function renderGoogleButtons() {
  const authConfig = state.snapshot?.auth;

  if (!authConfig?.googleEnabled) {
    return;
  }

  if (!window.google?.accounts?.id) {
    window.setTimeout(() => {
      renderGoogleButtons();
    }, 250);
    return;
  }

  if (googleAuthInitializedFor !== authConfig.googleClientId) {
    window.google.accounts.id.initialize({
      client_id: authConfig.googleClientId,
      callback: (response) => {
        handleGoogleCredentialResponse(response).catch((error) => {
          setFlash("error", error.message || "Google 로그인 처리에 실패했습니다.");
          render();
        });
      }
    });
    googleAuthInitializedFor = authConfig.googleClientId;
  }

  ["google-login-button", "google-register-button"].forEach((elementId) => {
    const target = document.getElementById(elementId);

    if (!target) {
      return;
    }

    target.innerHTML = "";
    window.google.accounts.id.renderButton(target, {
      theme: "outline",
      size: "large",
      shape: "pill",
      width: 320,
      text: "continue_with"
    });
  });
}

async function restoreSession() {
  if (!state.authToken) {
    return;
  }

  try {
    const user = await api("/api/auth/me");
    saveCurrentUser(user.id);
  } catch (error) {
    clearSession();
    setFlash("error", "세션이 만료되어 다시 로그인해야 합니다.");
  }
}

async function connectWallet() {
  const provider = await getWalletProvider();

  if (!provider) {
    throw new Error(
      "MetaMask 확장을 찾을 수 없습니다. OKX Wallet이 함께 켜져 있어도 이 서비스는 MetaMask만 사용합니다."
    );
  }

  try {
    await provider.request({
      method: "wallet_requestPermissions",
      params: [{ eth_accounts: {} }]
    });
  } catch (error) {
    if (error?.code !== 4001 && error?.code !== -32601) {
      throw error;
    }
  }

  const accounts = await provider.request({
    method: "eth_requestAccounts"
  });

  if (!accounts.length) {
    throw new Error("지갑 계정을 찾을 수 없습니다.");
  }

  setWalletAddress(accounts[0]);
  return accounts[0];
}

async function signInWithWallet() {
  const provider = await getWalletProvider();

  if (!provider) {
    throw new Error("MetaMask provider를 찾을 수 없습니다.");
  }

  const walletAddress = state.walletAddress || (await connectWallet());
  const noncePayload = await api("/api/auth/wallet/nonce", {
    method: "POST",
    body: { walletAddress }
  });
  const signature = await provider.request({
    method: "personal_sign",
    params: [encodePersonalSignMessage(noncePayload.message), walletAddress]
  });
  const verified = await api("/api/auth/wallet/verify", {
    method: "POST",
    body: {
      walletAddress,
      nonce: noncePayload.nonce,
      signature
    }
  });

  saveAuthToken(verified.token);
  saveCurrentUser(verified.user.id);
  setFlash("success", `${verified.user.name} 계정으로 로그인했습니다.`);
}

function disconnectWalletSession() {
  clearWalletConnection();
  setFlash(
    "success",
    "앱에서 지갑 연결을 해제했습니다. 확장 프로그램 권한은 MetaMask 또는 OKX Wallet에서 별도로 끊어야 합니다."
  );
}

async function refreshState() {
  state.loading = true;
  render();

  try {
    state.snapshot = await api("/api/state");
    setStableTokenSymbol(state.snapshot?.chain?.tokenSymbol || "USDT");

    if (state.currentUserId && !userById(state.currentUserId)) {
      clearSession();
    }
  } catch (error) {
    setFlash("error", error.message);
  } finally {
    state.loading = false;
    render();
  }
}

function renderMetric(title, value, caption = "") {
  return `
    <article class="metric-card">
      <span class="metric-title">${escapeHtml(title)}</span>
      <strong class="metric-value">${escapeHtml(value)}</strong>
      <span class="metric-caption">${escapeHtml(caption)}</span>
    </article>
  `;
}

function renderFlash() {
  if (!state.flash) {
    return "";
  }

  return `
    <div class="flash flash-${escapeHtml(state.flash.type)}">
      ${escapeHtml(state.flash.message)}
    </div>
  `;
}

function renderEmpty(message) {
  return `<div class="empty-state">${escapeHtml(message)}</div>`;
}

function renderTransactionHashCell(transaction) {
  const short = escapeHtml(shortHash(transaction.txHash));

  if (!transaction.txHash) {
    return short;
  }

  if (!transaction.explorerUrl) {
    return short;
  }

  return `
    <a
      class="mono tx-link"
      href="${escapeHtml(transaction.explorerUrl)}"
      target="_blank"
      rel="noreferrer"
    >
      ${short}
    </a>
  `;
}

function renderTransactionTable(transactions) {
  if (!transactions.length) {
    return renderEmpty("아직 트랜잭션이 없습니다.");
  }

  return `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>유형</th>
            <th>사용자</th>
            <th>금액</th>
            <th>상태</th>
            <th>txHash</th>
            <th>시각</th>
          </tr>
        </thead>
        <tbody>
          ${transactions
            .map(
              (transaction) => `
                <tr>
                  <td>${escapeHtml(transaction.note || transaction.type)}</td>
                  <td>${escapeHtml(transaction.userName)}</td>
                  <td>${escapeHtml(formatUsdt(transaction.amount))}</td>
                  <td>${badge(transaction.status)}</td>
                  <td class="mono">${renderTransactionHashCell(transaction)}</td>
                  <td>${escapeHtml(formatDate(transaction.createdAt))}</td>
                </tr>
              `
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderAuth() {
  const authConfig = state.snapshot?.auth || {
    googleEnabled: false,
    googleClientId: ""
  };
  const isWalletConnected = Boolean(state.walletAddress);
  const isRegisterView = state.authView === "register";
  const isGoogleRegister = state.registerMethod === "google";
  const googleProfile = state.pendingGoogleProfile;

  return `
    ${renderFlash()}
    <section class="panel auth-shell">
      <div class="auth-intro">
        <p class="section-kicker">Authentication</p>
        <h2>${escapeHtml(isRegisterView ? "회원가입" : "로그인")}</h2>
        <p class="muted">
          ${escapeHtml(
            isRegisterView
              ? "가입 방식만 고르고 필요한 정보만 입력하면 됩니다. 로그인 화면은 다시 한 단계로 돌아갈 수 있습니다."
              : "소셜 로그인과 지갑 로그인을 같은 화면에서 제공하고, 가입은 별도 단계로 분리했습니다."
          )}
        </p>
      </div>

      <div class="auth-switch">
        <button class="button ${isRegisterView ? "button-ghost" : "button-dark"}" data-action="show-auth-login">
          로그인
        </button>
        <button class="button ${isRegisterView ? "button-dark" : "button-ghost"}" data-action="show-auth-register">
          회원가입
        </button>
      </div>

      ${
        !isRegisterView
          ? `
            <div class="auth-grid">
              <article class="panel panel-soft auth-method-card">
                <p class="section-kicker">소셜 로그인</p>
                <h3>Google로 계속하기</h3>
                ${
                  authConfig.googleEnabled
                    ? `<div id="google-login-button" class="google-button-slot"></div>`
                    : `<div class="empty-state">GOOGLE_CLIENT_ID가 설정되면 Google 로그인 버튼이 활성화됩니다.</div>`
                }
                <p class="muted">기본 로그인은 Google 한 가지부터 제공하고, 이후 다른 소셜 공급자를 추가하는 구조입니다.</p>
              </article>

              <article class="panel panel-soft auth-method-card">
                <p class="section-kicker">지갑 로그인</p>
                <h3>MetaMask로 계속하기</h3>
                <div class="wallet-panel">
                  <div class="wallet-status">
                    <strong>${escapeHtml(
                      isWalletConnected ? "지갑 연결 완료" : "지갑 연결 필요"
                    )}</strong>
                    <span class="mono">${escapeHtml(state.walletAddress || "연결된 지갑 없음")}</span>
                  </div>
                  <div class="button-row">
                    <button class="button button-ghost" data-action="connect-wallet">지갑 연결</button>
                    ${
                      isWalletConnected
                        ? `
                          <button class="button button-dark" data-action="wallet-login">서명 로그인</button>
                          <button class="button button-ghost" data-action="disconnect-wallet">연결 해제</button>
                        `
                        : ""
                    }
                  </div>
                  <p class="muted">
                    ${escapeHtml(
                      isWalletConnected
                        ? "MetaMask 연결이 확인되었습니다. 이제 서명 로그인할 수 있습니다."
                        : "MetaMask를 연결한 뒤 메시지 서명으로 로그인합니다."
                    )}
                  </p>
                </div>
              </article>
            </div>
          `
          : `
            <div class="auth-register-shell">
              <div class="auth-switch auth-switch-compact">
                <button
                  class="button ${isGoogleRegister ? "button-ghost" : "button-dark"}"
                  data-action="select-register-wallet"
                >
                  지갑 가입
                </button>
                <button
                  class="button ${isGoogleRegister ? "button-dark" : "button-ghost"}"
                  data-action="select-register-google"
                >
                  Google 가입
                </button>
              </div>

              ${
                isGoogleRegister
                  ? `
                    <form class="panel panel-soft" data-form="register" id="register-form">
                      <input type="hidden" name="authMethod" value="google" />
                      <input type="hidden" name="googleSub" value="${escapeHtml(
                        googleProfile?.googleSub || ""
                      )}" />
                      <input type="hidden" name="avatarUrl" value="${escapeHtml(
                        googleProfile?.avatarUrl || ""
                      )}" />
                      <p class="section-kicker">Google 기반 회원가입</p>
                      <h3>Google 확인 후 계정 만들기</h3>
                      ${
                        !googleProfile
                          ? `
                            ${
                              authConfig.googleEnabled
                                ? `<div id="google-register-button" class="google-button-slot"></div>`
                                : `<div class="empty-state">GOOGLE_CLIENT_ID가 설정되면 Google 가입 버튼이 활성화됩니다.</div>`
                            }
                            <p class="muted">먼저 Google 계정 본인 확인을 완료해야 가입 폼이 열립니다.</p>
                          `
                          : `
                            <label>
                              <span>역할</span>
                              <select name="role" id="register-role">
                                <option value="advertiser">광고주</option>
                                <option value="student">학생</option>
                                <option value="admin">관리자(개발용)</option>
                              </select>
                            </label>
                            <label>
                              <span>이름</span>
                              <input type="text" name="name" value="${escapeHtml(
                                googleProfile.name || ""
                              )}" required />
                            </label>
                            <label>
                              <span>이메일</span>
                              <input type="email" name="email" value="${escapeHtml(
                                googleProfile.email || ""
                              )}" readonly required />
                            </label>
                            <label>
                              <span>전화번호</span>
                              <input type="text" name="phone" placeholder="010-0000-0000" required />
                            </label>
                            <div class="role-fields role-fields-advertiser">
                              <label>
                                <span>회사명</span>
                                <input type="text" name="companyName" placeholder="Loop Media" />
                              </label>
                            </div>
                            <div class="role-fields role-fields-student is-hidden">
                              <label>
                                <span>학교명</span>
                                <input type="text" name="schoolName" placeholder="Korea University" />
                              </label>
                              <label>
                                <span>학년</span>
                                <input type="text" name="year" placeholder="3학년" />
                              </label>
                            </div>
                            <div class="role-fields role-fields-admin is-hidden">
                              <div class="empty-state">
                                개발 단계에서는 관리자도 가입할 수 있지만, 실제 서비스에서는 공개 가입을 막아야 합니다.
                              </div>
                            </div>
                            <button type="submit" class="button button-accent">Google 가입 후 로그인</button>
                          `
                      }
                    </form>
                  `
                  : `
                    <form class="panel panel-soft" data-form="register" id="register-form">
                      <input type="hidden" name="authMethod" value="wallet" />
                      <p class="section-kicker">지갑 기반 회원가입</p>
                      <h3>MetaMask 지갑으로 계정 만들기</h3>
                      <div class="wallet-panel">
                        <div class="wallet-status">
                          <strong>${escapeHtml(
                            isWalletConnected ? "지갑 연결 완료" : "지갑 연결 필요"
                          )}</strong>
                          <span class="mono">${escapeHtml(state.walletAddress || "연결된 지갑 없음")}</span>
                        </div>
                        <div class="button-row">
                          <button type="button" class="button button-ghost" data-action="connect-wallet">지갑 연결</button>
                          ${
                            isWalletConnected
                              ? `<button type="button" class="button button-ghost" data-action="disconnect-wallet">연결 해제</button>`
                              : ""
                          }
                        </div>
                      </div>
                      <label>
                        <span>역할</span>
                        <select name="role" id="register-role">
                          <option value="advertiser">광고주</option>
                          <option value="student">학생</option>
                          <option value="admin">관리자(개발용)</option>
                        </select>
                      </label>
                      <label>
                        <span>이름</span>
                        <input type="text" name="name" placeholder="홍길동" required />
                      </label>
                      <label>
                        <span>이메일</span>
                        <input type="email" name="email" placeholder="name@example.com" required />
                      </label>
                      <label>
                        <span>전화번호</span>
                        <input type="text" name="phone" placeholder="010-0000-0000" required />
                      </label>
                      <label>
                        <span>연결된 지갑 주소</span>
                        <input
                          type="text"
                          name="walletAddress"
                          value="${escapeHtml(state.walletAddress || "")}"
                          placeholder="먼저 MetaMask를 연결하세요"
                          readonly
                          required
                        />
                      </label>
                      <div class="role-fields role-fields-advertiser">
                        <label>
                          <span>회사명</span>
                          <input type="text" name="companyName" placeholder="Loop Media" />
                        </label>
                      </div>
                      <div class="role-fields role-fields-student is-hidden">
                        <label>
                          <span>학교명</span>
                          <input type="text" name="schoolName" placeholder="Korea University" />
                        </label>
                        <label>
                          <span>학년</span>
                          <input type="text" name="year" placeholder="3학년" />
                        </label>
                      </div>
                      <div class="role-fields role-fields-admin is-hidden">
                        <div class="empty-state">
                          개발 단계에서는 관리자도 가입할 수 있지만, 실제 서비스에서는 공개 가입을 막아야 합니다.
                        </div>
                      </div>
                      <button type="submit" class="button button-accent" ${isWalletConnected ? "" : "disabled"}>
                        지갑 가입 후 로그인
                      </button>
                    </form>
                  `
              }
            </div>
          `
      }
    </section>
  `;
}

function renderSessionBar(user) {
  return `
    <section class="session-bar">
      <div>
        <p class="section-kicker">현재 세션</p>
        <h2>${escapeHtml(user.name)} <span class="role-pill">${escapeHtml(
          roleLabel[user.role]
        )}</span></h2>
        <p class="muted">${escapeHtml(user.email)} · ${escapeHtml(user.walletAddress || "지갑 미등록")}</p>
      </div>
      <div class="session-actions">
        <button class="button button-ghost" data-action="disconnect-wallet">지갑 연결 해제</button>
        <button class="button button-dark" data-action="logout">로그아웃</button>
      </div>
    </section>
  `;
}

function renderGlobalOverview() {
  const stats = state.snapshot.platformStats;

  return `
    <section class="metric-grid">
      ${renderMetric("활성 캠페인", String(stats.activeCampaignCount), "현재 집행 중인 캠페인")}
      ${renderMetric("활성 미션", String(stats.activeMissionCount), "학생이 참여할 수 있는 미션")}
      ${renderMetric("검토 대기", String(stats.pendingSubmissionCount), "광고주 확인 필요")}
      ${renderMetric("누적 지급", formatUsdt(stats.totalRewardedUsdt), "학생 지급 완료")}
    </section>
  `;
}

function renderAdvertiser(user) {
  const chain = state.snapshot.chain;
  const campaigns = state.snapshot.campaigns.filter((campaign) => campaign.advertiserId === user.id);
  const missions = state.snapshot.missions.filter((mission) => mission.advertiserId === user.id);
  const participations = state.snapshot.participations.filter(
    (participation) => participation.advertiserId === user.id
  );
  const pendingReviews = participations.filter((participation) => participation.status === "submitted");
  const settledRewards = participations.filter((participation) => participation.status === "paid");
  const transactions = state.snapshot.transactions.filter((transaction) => transaction.userId === user.id);

  return `
    <section class="metric-grid">
      ${renderMetric("가용 예산", formatUsdt(user.availableBalance), "추가 캠페인 생성 가능")}
      ${renderMetric("락업 예산", formatUsdt(user.lockedBalance), "캠페인에 배정된 금액")}
      ${renderMetric("검토 대기", String(pendingReviews.length), "광고주 확인이 필요한 제출")}
      ${renderMetric("정산 완료", String(settledRewards.length), "승인 즉시 학생 잔액에 반영")}
    </section>

    <section class="panel-grid panel-grid-2">
      <article class="panel">
        <p class="section-kicker">${escapeHtml(chain.tokenSymbol || "USDT")} 예치</p>
        <h3>광고주 지갑에서 플랫폼으로 전송</h3>
        <form data-form="deposit">
          <input type="hidden" name="userId" value="${escapeHtml(user.id)}" />
          <label>
            <span>예치 금액</span>
            <input type="number" name="amount" min="1" step="1" placeholder="100" required />
          </label>
          <button type="submit" class="button button-accent">
            ${escapeHtml(chain.enabled ? `${chain.tokenSymbol || "USDT"} 예치 전송` : "예치 시뮬레이션")}
          </button>
        </form>
        <p class="muted">
          ${escapeHtml(
            chain.enabled
              ? "버튼을 누르면 MetaMask에서 토큰 전송 서명 창이 뜨고, 블록 컨펌 후 가용 예산에 반영됩니다."
              : "시뮬레이션 모드에서는 예치금이 즉시 반영됩니다."
          )}
        </p>
        ${
          chain.enabled && chain.platformPayoutAddress
            ? `<p class="muted mono">플랫폼 수신 지갑: ${escapeHtml(chain.platformPayoutAddress)}</p>`
            : ""
        }
      </article>

      <article class="panel">
        <p class="section-kicker">캠페인 생성</p>
        <h3>새 캠페인 등록</h3>
        <form data-form="create-campaign">
          <input type="hidden" name="userId" value="${escapeHtml(user.id)}" />
          <label>
            <span>캠페인 제목</span>
            <input type="text" name="title" placeholder="신학기 캠퍼스 홍보" required />
          </label>
          <label>
            <span>설명</span>
            <textarea name="description" rows="3" placeholder="광고 목표와 진행 방식을 입력하세요." required></textarea>
          </label>
          <div class="inline-fields">
            <label>
              <span>시작일</span>
              <input type="date" name="startDate" required />
            </label>
            <label>
              <span>종료일</span>
              <input type="date" name="endDate" required />
            </label>
          </div>
          <label>
            <span>예산(USDT)</span>
            <input type="number" name="budgetUsdt" min="1" step="1" placeholder="200" required />
          </label>
          <button type="submit" class="button button-dark">캠페인 생성</button>
        </form>
      </article>
    </section>

    <section class="panel-grid panel-grid-2">
      <article class="panel">
        <p class="section-kicker">미션 생성</p>
        <h3>캠페인에 미션 추가</h3>
        ${
          campaigns.length
            ? `
              <form data-form="create-mission">
                <input type="hidden" name="userId" value="${escapeHtml(user.id)}" />
                <label>
                  <span>캠페인 선택</span>
                  <select name="campaignId" required>
                    ${campaigns
                      .map(
                        (campaign) => `
                          <option value="${escapeHtml(campaign.id)}">
                            ${escapeHtml(campaign.title)} · 잔여 예약 ${escapeHtml(
                              formatUsdt(campaign.availableForReservation)
                            )}
                          </option>
                        `
                      )
                      .join("")}
                  </select>
                </label>
                <label>
                  <span>미션 제목</span>
                  <input type="text" name="title" placeholder="포스터 인증샷" required />
                </label>
                <label>
                  <span>설명</span>
                  <textarea name="description" rows="3" placeholder="학생이 해야 할 행동을 적으세요." required></textarea>
                </label>
                <div class="inline-fields">
                  <label>
                    <span>보상 금액</span>
                    <input type="number" name="rewardUsdt" min="1" step="1" placeholder="20" required />
                  </label>
                  <label>
                    <span>최대 인원</span>
                    <input type="number" name="maxParticipants" min="1" step="1" placeholder="10" required />
                  </label>
                </div>
                <label>
                  <span>제출 방식</span>
                  <select name="submissionType" required>
                    <option value="image">이미지</option>
                    <option value="text">텍스트</option>
                    <option value="mixed">혼합</option>
                  </select>
                </label>
                <button type="submit" class="button button-accent">미션 등록</button>
              </form>
            `
            : renderEmpty("먼저 캠페인을 생성해야 미션을 추가할 수 있습니다.")
        }
      </article>

      <article class="panel">
        <p class="section-kicker">광고주 검토함</p>
        <h3>학생 제출 승인/반려</h3>
        <div class="stack-list">
          ${
            pendingReviews.length
              ? pendingReviews
                  .map(
                    (participation) => `
                      <div class="item-card">
                        <div class="item-head">
                          <strong>${escapeHtml(participation.studentName)}</strong>
                          ${badge(participation.status)}
                        </div>
                        <p>${escapeHtml(participation.missionTitle)}</p>
                        <span>${escapeHtml(participation.proofText || "텍스트 증빙 없음")}</span>
                        <span class="muted">${escapeHtml(participation.proofUrl || "URL 증빙 없음")}</span>
                        <div class="item-meta">
                          <span>${escapeHtml(participation.campaignTitle)}</span>
                          <span>보상 ${escapeHtml(formatUsdt(participation.rewardUsdt))}</span>
                          <span>제출 ${escapeHtml(formatDate(participation.submittedAt))}</span>
                        </div>
                        <div class="button-row">
                          <button class="button button-accent" data-action="approve-submission" data-participation-id="${escapeHtml(
                            participation.id
                          )}">
                            승인
                          </button>
                          <button class="button button-ghost" data-action="reject-submission" data-participation-id="${escapeHtml(
                            participation.id
                          )}">
                            반려
                          </button>
                        </div>
                      </div>
                    `
                  )
                  .join("")
              : renderEmpty("광고주 확인이 필요한 제출이 없습니다.")
          }
        </div>
      </article>
    </section>

    <section class="panel">
      <p class="section-kicker">실시간 운영 상태</p>
      <h3>내 캠페인 현황</h3>
      <div class="stack-list">
        ${
          campaigns.length
            ? campaigns
                .map(
                  (campaign) => `
                    <div class="item-card">
                      <div class="item-head">
                        <strong>${escapeHtml(campaign.title)}</strong>
                        ${badge(campaign.status)}
                      </div>
                      <p>${escapeHtml(campaign.description)}</p>
                      <div class="item-meta">
                        <span>총 예산 ${escapeHtml(formatUsdt(campaign.budgetUsdt))}</span>
                        <span>집행 ${escapeHtml(formatUsdt(campaign.spentUsdt))}</span>
                        <span>예약 ${escapeHtml(formatUsdt(campaign.reservedBudgetUsdt))}</span>
                      </div>
                    </div>
                  `
                )
                .join("")
            : renderEmpty("아직 등록한 캠페인이 없습니다.")
        }
      </div>
    </section>

    <section class="panel">
      <p class="section-kicker">학생 반응</p>
      <h3>미션별 참여 현황</h3>
      <div class="stack-list">
        ${
          missions.length
            ? missions
                .map(
                  (mission) => `
                    <div class="item-card">
                      <div class="item-head">
                        <strong>${escapeHtml(mission.title)}</strong>
                        ${badge(mission.status)}
                      </div>
                      <p>${escapeHtml(mission.description)}</p>
                      <div class="item-meta">
                        <span>보상 ${escapeHtml(formatUsdt(mission.rewardUsdt))}</span>
                        <span>참여 ${mission.currentParticipants}/${mission.maxParticipants}</span>
                        <span>검토 대기 ${mission.submittedCount}</span>
                        <span>지급 완료 ${mission.paidCount}</span>
                      </div>
                    </div>
                  `
                )
                .join("")
            : renderEmpty("아직 등록된 미션이 없습니다.")
        }
      </div>
    </section>

    <section class="panel">
      <p class="section-kicker">원장 기록</p>
      <h3>광고주 트랜잭션</h3>
      ${renderTransactionTable(transactions)}
    </section>
  `;
}

function renderStudentMissionCard(user, mission) {
  const participation = missionParticipation(user.id, mission.id);
  const rewardTransaction =
    participation &&
    state.snapshot.transactions.find(
      (transaction) =>
        transaction.relatedEntityType === "participation" &&
        transaction.relatedEntityId === participation.id &&
        transaction.direction === "in"
    );

  let actionMarkup = `
    <button class="button button-dark" data-action="join-mission" data-mission-id="${escapeHtml(
      mission.id
    )}">
      이 미션 참여하기
    </button>
  `;

  if (mission.availableSlots === 0 && !participation) {
    actionMarkup = `<span class="muted">모집이 마감되었습니다.</span>`;
  }

  if (participation?.status === "joined") {
    actionMarkup = `
      <form data-form="submit-proof">
        <input type="hidden" name="participationId" value="${escapeHtml(participation.id)}" />
        <input type="hidden" name="studentId" value="${escapeHtml(user.id)}" />
        <label>
          <span>텍스트 증빙</span>
          <textarea name="proofText" rows="3" placeholder="어떤 방식으로 미션을 수행했는지 적어주세요."></textarea>
        </label>
        <label>
          <span>이미지/설문 URL</span>
          <input type="text" name="proofUrl" placeholder="https://..." />
        </label>
        <button type="submit" class="button button-accent">증빙 제출</button>
      </form>
    `;
  }

  if (participation?.status === "submitted") {
    actionMarkup = `
      <div class="status-block">
        ${badge("submitted")}
        <p>${escapeHtml(participation.proofText || "텍스트 증빙 없음")}</p>
        <span class="muted">${escapeHtml(participation.proofUrl || "URL 증빙 없음")}</span>
      </div>
    `;
  }

  if (participation?.status === "approved") {
    actionMarkup = `
      <div class="status-block">
        ${badge("approved")}
        <p>광고주가 제출을 승인했습니다. 보상이 자동 반영되는 중입니다.</p>
      </div>
    `;
  }

  if (participation?.status === "paying") {
    actionMarkup = `
      <div class="status-block">
        ${badge("paying")}
        <p>이전 지급 트랜잭션이 아직 테스트넷 컨펌을 기다리는 중입니다.</p>
        <span class="mono">${escapeHtml(shortHash(participation.rewardTxHash))}</span>
      </div>
    `;
  }

  if (participation?.status === "paid") {
    actionMarkup = `
      <div class="status-block">
        ${badge("paid")}
        <p>보상이 플랫폼 잔액에 적립되었습니다. 필요하면 아래에서 출금 요청을 만들 수 있습니다.</p>
        <span class="muted">${escapeHtml(rewardTransaction?.note || "정산 기록이 원장에 반영되었습니다.")}</span>
      </div>
    `;
  }

  if (participation?.status === "rejected") {
    actionMarkup = `
      <div class="status-block">
        ${badge("rejected")}
        <p>${escapeHtml(participation.rejectionReason || "반려 사유 없음")}</p>
      </div>
    `;
  }

  return `
    <article class="item-card mission-card">
      <div class="item-head">
        <strong>${escapeHtml(mission.title)}</strong>
        ${badge(mission.status)}
      </div>
      <p>${escapeHtml(mission.description)}</p>
      <div class="item-meta">
        <span>${escapeHtml(mission.campaignTitle)}</span>
        <span>보상 ${escapeHtml(formatUsdt(mission.rewardUsdt))}</span>
        <span>남은 자리 ${mission.availableSlots}</span>
      </div>
      <div class="mission-action">
        ${actionMarkup}
      </div>
    </article>
  `;
}

function renderStudent(user) {
  const missions = state.snapshot.missions.filter((mission) => mission.status === "active");
  const participations = state.snapshot.participations.filter(
    (participation) => participation.studentId === user.id
  );
  const rewardTransactions = state.snapshot.transactions.filter(
    (transaction) => transaction.userId === user.id
  );
  const withdrawals = state.snapshot.withdrawals.filter(
    (withdrawal) => withdrawal.studentId === user.id
  );

  return `
    <section class="metric-grid">
      ${renderMetric("누적 보상", formatUsdt(user.rewardBalance), "승인 및 지급 완료 기준")}
      ${renderMetric(
        "요청 가능",
        formatUsdt(user.requestableWithdrawalBalance),
        "대기 중인 출금 요청을 제외한 금액"
      )}
      ${renderMetric("참여 내역", String(participations.length), "현재까지 참여한 미션")}
      ${renderMetric(
        "검토 대기",
        String(participations.filter((item) => item.status === "submitted").length),
        "광고주 확인 중"
      )}
    </section>

    <section class="panel-grid panel-grid-2">
      <article class="panel">
        <p class="section-kicker">미션 마켓</p>
        <h3>참여 가능한 미션</h3>
        <div class="stack-list">
          ${missions.length ? missions.map((mission) => renderStudentMissionCard(user, mission)).join("") : renderEmpty("참여 가능한 미션이 없습니다.")}
        </div>
      </article>

      <article class="panel">
        <p class="section-kicker">보상 관리</p>
        <h3>출금 요청</h3>
        <form data-form="request-withdrawal">
          <input type="hidden" name="studentId" value="${escapeHtml(user.id)}" />
          <label>
            <span>출금 금액</span>
            <input
              type="number"
              name="amountUsdt"
              min="1"
              step="1"
              placeholder="20"
              max="${escapeHtml(String(user.requestableWithdrawalBalance))}"
              required
            />
          </label>
          <label>
            <span>수령 지갑 주소</span>
            <input type="text" name="walletAddress" value="${escapeHtml(
              user.walletAddress || ""
            )}" placeholder="0x..." required />
          </label>
          <button type="submit" class="button button-accent">출금 즉시 실행</button>
        </form>
        <p class="muted">출금 요청을 제출하면 플랫폼 지갑이 즉시 전송을 시도합니다.</p>
        <div class="stack-list compact">
          ${
            withdrawals.length
              ? withdrawals
                  .map(
                    (withdrawal) => `
                      <div class="item-card item-card-compact">
                        <div class="item-head">
                          <strong>${escapeHtml(formatUsdt(withdrawal.amountUsdt))}</strong>
                          ${badge(withdrawal.status)}
                        </div>
                        <span class="muted">${escapeHtml(withdrawal.walletAddress)}</span>
                        <span class="mono">${escapeHtml(shortHash(withdrawal.txHash))}</span>
                        <span class="muted">${escapeHtml(withdrawal.note || "자동 출금 실행 내역")}</span>
                      </div>
                    `
                  )
                  .join("")
              : renderEmpty("아직 출금 요청이 없습니다.")
          }
        </div>
      </article>
    </section>

    <section class="panel">
      <p class="section-kicker">내 원장</p>
      <h3>학생 보상 및 출금 기록</h3>
      ${renderTransactionTable(rewardTransactions)}
    </section>
  `;
}

function renderAdmin(user) {
  const stats = state.snapshot.platformStats;
  const manageableUsers = state.snapshot.users.filter((entry) => entry.role !== "admin");
  const pendingDeposits = state.snapshot.transactions.filter(
    (transaction) => transaction.type === "deposit" && transaction.status === "pending"
  );
  const pendingSubmissions = state.snapshot.participations.filter(
    (participation) => participation.status === "submitted"
  );
  const processingWithdrawals = state.snapshot.withdrawals.filter(
    (withdrawal) => withdrawal.status === "processing"
  );
  const failedWithdrawals = state.snapshot.withdrawals.filter(
    (withdrawal) => withdrawal.status === "failed"
  );
  const chain = state.snapshot.chain;

  return `
    <section class="metric-grid">
      ${renderMetric("광고주 수", String(stats.advertiserCount), "플랫폼 참여 광고주")}
      ${renderMetric("학생 수", String(stats.studentCount), "플랫폼 참여 학생")}
      ${renderMetric("이용 제한", String(stats.bannedUserCount || 0), "현재 벤 처리된 계정")}
      ${renderMetric(
        "체인 확인 대기",
        String(pendingDeposits.length + stats.processingWithdrawalCount),
        chain.enabled ? "예치/출금 receipt 확인 중" : "시뮬레이션에서는 즉시 확정"
      )}
    </section>

    <section class="panel-grid panel-grid-3">
      <article class="panel">
        <p class="section-kicker">제출 모니터링</p>
        <h3>광고주 검토 대기 목록</h3>
        <div class="stack-list compact">
          ${
            pendingSubmissions.length
              ? pendingSubmissions
                  .map(
                    (participation) => `
                      <div class="item-card item-card-compact">
                        <div class="item-head">
                          <strong>${escapeHtml(participation.studentName)}</strong>
                          ${badge(participation.status)}
                        </div>
                        <p>${escapeHtml(participation.missionTitle)}</p>
                        <span class="muted">검토 담당 광고주: ${escapeHtml(participation.advertiserName)}</span>
                        <span>${escapeHtml(participation.proofText || "텍스트 증빙 없음")}</span>
                        <span class="muted">${escapeHtml(participation.proofUrl || "URL 증빙 없음")}</span>
                      </div>
                    `
                  )
                  .join("")
              : renderEmpty("광고주 검토 대기 중인 제출이 없습니다.")
          }
        </div>
      </article>

      <article class="panel">
        <p class="section-kicker">체인 모니터링</p>
        <h3>예치/출금 상태</h3>
        <p class="muted">
          현재 모드: ${escapeHtml(chain.enabled ? "Testnet deposit + auto withdrawal" : "Simulated")} ·
          예치 pending ${pendingDeposits.length}건 / 출금 processing ${processingWithdrawals.length}건
        </p>
        <div class="stack-list compact">
          ${
            pendingDeposits.length || processingWithdrawals.length || failedWithdrawals.length
              ? [
                  ...pendingDeposits.map(
                    (transaction) => `
                      <div class="item-card item-card-compact">
                        <div class="item-head">
                          <strong>${escapeHtml(transaction.userName)}</strong>
                          ${badge(transaction.status)}
                        </div>
                        <p>${escapeHtml(transaction.note || "광고주 예치")}</p>
                        <span>${escapeHtml(formatUsdt(transaction.amount))}</span>
                        <span class="mono">${escapeHtml(shortHash(transaction.txHash))}</span>
                      </div>
                    `
                  ),
                  ...processingWithdrawals.map(
                    (withdrawal) => `
                      <div class="item-card item-card-compact">
                        <div class="item-head">
                          <strong>${escapeHtml(withdrawal.studentName)}</strong>
                          ${badge(withdrawal.status)}
                        </div>
                        <p>${escapeHtml(formatUsdt(withdrawal.amountUsdt))}</p>
                        <span class="muted">${escapeHtml(withdrawal.walletAddress)}</span>
                        <span class="mono">${escapeHtml(shortHash(withdrawal.txHash))}</span>
                      </div>
                    `
                  ),
                  ...failedWithdrawals
                    .slice(0, 5)
                    .map(
                      (withdrawal) => `
                        <div class="item-card item-card-compact">
                          <div class="item-head">
                            <strong>${escapeHtml(withdrawal.studentName)}</strong>
                            ${badge(withdrawal.status)}
                          </div>
                          <p>${escapeHtml(formatUsdt(withdrawal.amountUsdt))}</p>
                          <span class="muted">${escapeHtml(withdrawal.note || "실패한 자동 출금")}</span>
                        </div>
                      `
                    )
                ].join("")
              : renderEmpty("대기 중인 예치/출금 트랜잭션이 없습니다.")
          }
        </div>
      </article>

      <article class="panel">
        <p class="section-kicker">유저 관리</p>
        <h3>벤 / 해제</h3>
        <div class="stack-list compact">
          ${
            manageableUsers.length
              ? manageableUsers
                  .map(
                    (entry) => `
                      <div class="item-card item-card-compact">
                        <div class="item-head">
                          <strong>${escapeHtml(entry.name)}</strong>
                          ${badge(entry.status || "active")}
                        </div>
                        <p>${escapeHtml(entry.email)}</p>
                        <span class="muted">${escapeHtml(entry.walletAddress || "지갑 없음")}</span>
                        ${
                          entry.status === "banned" && entry.banReason
                            ? `<span class="muted">${escapeHtml(entry.banReason)}</span>`
                            : ""
                        }
                        <div class="button-row">
                          ${
                            entry.status === "banned"
                              ? `<button class="button button-dark" data-action="unban-user" data-user-id="${escapeHtml(
                                  entry.id
                                )}">해제</button>`
                              : `<button class="button button-ghost" data-action="ban-user" data-user-id="${escapeHtml(
                                  entry.id
                                )}">벤</button>`
                          }
                        </div>
                      </div>
                    `
                  )
                  .join("")
              : renderEmpty("관리할 사용자가 없습니다.")
          }
        </div>
      </article>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <p class="section-kicker">관리자 원장</p>
          <h3>전체 트랜잭션 기록</h3>
        </div>
        <div class="button-row">
          <button class="button button-dark" data-action="sync-transactions">pending tx 동기화</button>
          <button class="button button-ghost" data-action="reset-demo">데모 데이터 초기화</button>
        </div>
      </div>
      ${renderTransactionTable(state.snapshot.transactions)}
    </section>
  `;
}

function renderDashboard(user) {
  let roleMarkup = "";

  if (user.role === "advertiser") {
    roleMarkup = renderAdvertiser(user);
  }

  if (user.role === "student") {
    roleMarkup = renderStudent(user);
  }

  if (user.role === "admin") {
    roleMarkup = renderAdmin(user);
  }

  return `
    ${renderFlash()}
    ${renderSessionBar(user)}
    ${renderGlobalOverview()}
    ${roleMarkup}
  `;
}

function render() {
  const root = document.querySelector("#app");

  if (state.loading && !state.snapshot) {
    root.innerHTML = `<section class="panel"><div class="loading">데이터를 불러오는 중입니다...</div></section>`;
    return;
  }

  const user = currentUser();
  root.innerHTML = user ? renderDashboard(user) : renderAuth();
  syncRoleFields();

  if (!user) {
    window.requestAnimationFrame(() => {
      renderGoogleButtons();
    });
  }
}

function syncRoleFields() {
  const roleSelect = document.querySelector("#register-role");

  if (!roleSelect) {
    return;
  }

  const advertiserFields = document.querySelector(".role-fields-advertiser");
  const studentFields = document.querySelector(".role-fields-student");
  const adminFields = document.querySelector(".role-fields-admin");
  const isAdvertiser = roleSelect.value === "advertiser";
  const isStudent = roleSelect.value === "student";
  const isAdmin = roleSelect.value === "admin";

  advertiserFields.classList.toggle("is-hidden", !isAdvertiser);
  studentFields.classList.toggle("is-hidden", !isStudent);
  adminFields.classList.toggle("is-hidden", !isAdmin);
}

async function handleFormSubmit(event) {
  const form = event.target.closest("form[data-form]");

  if (!form) {
    return;
  }

  event.preventDefault();
  const payload = Object.fromEntries(new FormData(form).entries());

  try {
    if (form.dataset.form === "register") {
      if (payload.authMethod === "wallet" && !payload.walletAddress) {
        throw new Error("회원가입 전 지갑을 먼저 연결해야 합니다.");
      }

      const result = await api("/api/auth/register", {
        method: "POST",
        body: payload
      });

      if (payload.authMethod === "google") {
        saveAuthToken(result.token);
        saveCurrentUser(result.user.id);
        setPendingGoogleProfile(null);
        setAuthView("login");
        setFlash("success", `${result.user.name} 계정을 생성하고 Google 로그인했습니다.`);
      } else {
        await signInWithWallet();
        setFlash("success", `${result.user.name} 계정을 생성하고 지갑 로그인했습니다.`);
      }
    }

    if (form.dataset.form === "deposit") {
      const result = await submitAdvertiserDeposit(currentUser(), payload.amount);
      setFlash(
        "success",
        result.mode === "testnet"
          ? "예치 트랜잭션을 제출했습니다. 블록 컨펌 후 가용 예산에 반영됩니다."
          : "예치금이 즉시 반영되었습니다."
      );
    }

    if (form.dataset.form === "create-campaign") {
      await api(`/api/advertiser/${payload.userId}/campaigns`, {
        method: "POST",
        body: payload
      });
      setFlash("success", "새 캠페인을 생성했습니다.");
    }

    if (form.dataset.form === "create-mission") {
      await api(`/api/advertiser/${payload.userId}/campaigns/${payload.campaignId}/missions`, {
        method: "POST",
        body: payload
      });
      setFlash("success", "미션을 등록했습니다.");
    }

    if (form.dataset.form === "submit-proof") {
      await api(`/api/participations/${payload.participationId}/submit`, {
        method: "POST",
        body: payload
      });
      setFlash("success", "증빙을 제출했습니다.");
    }

    if (form.dataset.form === "request-withdrawal") {
      const withdrawal = await api("/api/student/withdrawals", {
        method: "POST",
        body: payload
      });
      setFlash(
        "success",
        withdrawal.status === "processing"
          ? "자동 출금 트랜잭션을 전송했습니다. 체인 확인 대기 중입니다."
          : withdrawal.status === "sent"
            ? "자동 출금이 즉시 확정되었습니다."
            : "자동 출금 전송이 실패했습니다. 잔액은 유지되며 다시 시도할 수 있습니다."
      );
    }

    if (form.dataset.form !== "register") {
      form.reset();
    }
    await refreshState();
  } catch (error) {
    setFlash("error", error.message);
    render();
  }
}

async function handleClick(event) {
  const actionTarget = event.target.closest("[data-action]");

  if (!actionTarget) {
    return;
  }

  const action = actionTarget.dataset.action;
  const user = currentUser();

  try {
    if (action === "show-auth-login") {
      setAuthView("login");
      render();
      return;
    }

    if (action === "show-auth-register") {
      setAuthView("register");
      render();
      return;
    }

    if (action === "select-register-wallet") {
      setRegisterMethod("wallet");
      render();
      return;
    }

    if (action === "select-register-google") {
      setRegisterMethod("google");
      render();
      return;
    }

    if (action === "logout") {
      clearSession();
      setFlash("success", "세션을 종료했습니다.");
      render();
      return;
    }

    if (action === "disconnect-wallet") {
      disconnectWalletSession();
      render();
      return;
    }

    if (action === "connect-wallet") {
      const walletAddress = await connectWallet();
      setFlash("success", `${walletAddress} 지갑을 연결했습니다.`);
      render();
      return;
    }

    if (action === "wallet-login") {
      await signInWithWallet();
      await refreshState();
      return;
    }

    if (action === "join-mission") {
      await api(`/api/missions/${actionTarget.dataset.missionId}/join`, {
        method: "POST",
        body: { studentId: user.id }
      });
      setFlash("success", "미션 참여가 완료되었습니다.");
      await refreshState();
      return;
    }

    if (action === "approve-submission") {
      await api(`/api/advertiser/${user.id}/submissions/${actionTarget.dataset.participationId}/approve`, {
        method: "POST",
        body: {
          reviewNote: "광고주 검수 승인"
        }
      });
      setFlash("success", "광고주 검토를 승인했고 보상을 학생 잔액에 즉시 적립했습니다.");
      await refreshState();
      return;
    }

    if (action === "reject-submission") {
      const reason = window.prompt("광고주 반려 사유를 입력하세요.", "증빙 정보가 부족합니다.");

      if (!reason) {
        return;
      }

      await api(`/api/advertiser/${user.id}/submissions/${actionTarget.dataset.participationId}/reject`, {
        method: "POST",
        body: {
          reason
        }
      });
      setFlash("success", "광고주 검토를 반려했습니다.");
      await refreshState();
      return;
    }

    if (action === "ban-user") {
      const reason = window.prompt(
        "이용 제한 사유를 입력하세요.",
        "운영 정책 위반으로 이용이 제한되었습니다."
      );

      if (!reason) {
        return;
      }

      await api(`/api/admin/users/${actionTarget.dataset.userId}/ban`, {
        method: "POST",
        body: {
          reason
        }
      });
      setFlash("success", "해당 유저를 이용 제한 처리했습니다.");
      await refreshState();
      return;
    }

    if (action === "unban-user") {
      await api(`/api/admin/users/${actionTarget.dataset.userId}/unban`, {
        method: "POST",
        body: {}
      });
      setFlash("success", "이용 제한을 해제했습니다.");
      await refreshState();
      return;
    }

    if (action === "sync-transactions") {
      const result = await api("/api/admin/transactions/sync", {
        method: "POST",
        body: {}
      });
      setFlash(
        "success",
        result.updated
          ? "pending 트랜잭션 상태를 최신 블록 기준으로 갱신했습니다."
          : "아직 확정되거나 실패한 pending 트랜잭션이 없습니다."
      );
      await refreshState();
      return;
    }

    if (action === "reset-demo") {
      const confirmed = window.confirm("데모 데이터를 초기 상태로 되돌릴까요?");

      if (!confirmed) {
        return;
      }

      await api("/api/admin/reset-demo", { method: "POST", body: {} });
      saveCurrentUser(user.id);
      setFlash("success", "데모 데이터를 초기화했습니다.");
      await refreshState();
    }
  } catch (error) {
    setFlash("error", error.message);
    render();
  }
}

document.addEventListener("submit", handleFormSubmit);
document.addEventListener("click", handleClick);
document.addEventListener("change", (event) => {
  if (event.target.id === "register-role") {
    syncRoleFields();
  }
});

let attachedWalletProvider = null;

function attachWalletProviderListeners(walletProvider) {
  if (!walletProvider?.on || attachedWalletProvider === walletProvider) {
    return;
  }

  attachedWalletProvider = walletProvider;
  walletProvider.on("accountsChanged", (accounts) => {
    const nextWalletAddress = accounts[0] || null;
    const user = currentUser();

    if (user && user.walletAddress) {
      if (!nextWalletAddress) {
        clearWalletConnection();
        setFlash("error", "연결된 지갑이 해제되어 세션을 종료했습니다.");
      } else if (user.walletAddress.toLowerCase() !== nextWalletAddress.toLowerCase()) {
        clearWalletConnection();
        setFlash("error", "연결된 지갑이 변경되어 세션을 종료했습니다.");
      }
    }

    if (state.walletAddress) {
      setWalletAddress(nextWalletAddress);
    }
    render();
  });
}

getWalletProvider()
  .then((walletProvider) => {
    attachWalletProviderListeners(walletProvider);
  })
  .catch(() => {});

async function bootstrap() {
  await refreshState();
  await restoreSession();
  render();
}

bootstrap();
