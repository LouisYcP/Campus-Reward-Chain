import { useEffect, useMemo, useState } from "react";

import {
  createDevWithdrawalDemo,
  devLogin,
  listDevWithdrawals,
  resetDemoData,
  settleDevWithdrawal
} from "../../../lib/api";
import type { DevWithdrawalDto, DevWithdrawalSettlementPayload, PublicConfig, PublicUser } from "../../../lib/types";
import { sendErc20Transfer } from "../../../lib/wallet";
import { shortenWalletAddress } from "../../../shared/lib/display";
import { Icon } from "../../../shared/ui/Icon";

type AdvertiserSettingsPageProps = {
  currentUser: PublicUser;
  config: PublicConfig;
  busyAction: string | null;
  onWalletLink: () => void;
  onWalletUnlink: () => void;
  onLogout: () => void;
};

type WithdrawalDraft = {
  txHash: string;
  explorerUrl: string;
  note: string;
  errorMessage: string;
};

const emptyWithdrawalDraft: WithdrawalDraft = {
  txHash: "",
  explorerUrl: "",
  note: "",
  errorMessage: ""
};

function getWithdrawalStatusLabel(status: DevWithdrawalDto["status"]) {
  if (status === "sent") {
    return "전송 완료";
  }

  if (status === "failed") {
    return "실패";
  }

  return "처리중";
}

function getWithdrawalStatusTone(status: DevWithdrawalDto["status"]) {
  if (status === "sent") {
    return "confirmed";
  }

  if (status === "failed") {
    return "failed";
  }

  return "pending";
}

function formatWithdrawalAmount(amount: number) {
  return new Intl.NumberFormat("ko-KR", {
    maximumFractionDigits: 6
  }).format(amount);
}

function formatWithdrawalDate(value: string) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("ko-KR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function getExplorerBase(config: PublicConfig) {
  return (
    config.chain.blockExplorerUrl ||
    (config.chain.name.toLowerCase() === "sepolia" ? "https://sepolia.etherscan.io" : "")
  ).replace(/\/+$/, "");
}

function buildExplorerTxUrl(config: PublicConfig, txHash: string) {
  const explorerBase = getExplorerBase(config);

  if (!explorerBase || !txHash) {
    return "";
  }

  return `${explorerBase}/tx/${txHash}`;
}

function getConfigStatusTone(enabled: boolean) {
  return enabled ? "confirmed" : "pending";
}

export function AdvertiserSettingsPage({
  currentUser,
  config,
  busyAction,
  onWalletLink,
  onWalletUnlink,
  onLogout
}: AdvertiserSettingsPageProps) {
  const walletConnected = Boolean(currentUser.walletAddress);
  const [withdrawals, setWithdrawals] = useState<DevWithdrawalDto[]>([]);
  const [withdrawalsLoading, setWithdrawalsLoading] = useState(false);
  const [withdrawalMessage, setWithdrawalMessage] = useState("");
  const [creatingWithdrawalDemo, setCreatingWithdrawalDemo] = useState(false);
  const [isResettingDemo, setIsResettingDemo] = useState(false);
  const [settlingWithdrawalId, setSettlingWithdrawalId] = useState<string | null>(null);
  const [withdrawalDrafts, setWithdrawalDrafts] = useState<Record<string, WithdrawalDraft>>({});
  const tokenAddress = config.chain.tokenAddress.trim();
  const escrowAddress = config.chain.escrowAddress.trim();
  const explorerBase = getExplorerBase(config);
  const tokenSymbol = config.chain.tokenSymbol || "USDC";
  const metaMaskSettlementReady = Boolean(tokenAddress);
  const manualSettlementReady = Boolean(explorerBase);
  const processingWithdrawalCount = useMemo(
    () => withdrawals.filter((withdrawal) => withdrawal.status === "processing").length,
    [withdrawals]
  );

  async function loadWithdrawals() {
    setWithdrawalsLoading(true);

    try {
      const result = await listDevWithdrawals();
      setWithdrawals(result.withdrawals);
      setWithdrawalMessage("");
    } catch (error) {
      setWithdrawalMessage(error instanceof Error ? error.message : "출금 요청을 불러오지 못했습니다.");
    } finally {
      setWithdrawalsLoading(false);
    }
  }

  function getWithdrawalDraft(withdrawal: DevWithdrawalDto) {
    return withdrawalDrafts[withdrawal.id] || {
      ...emptyWithdrawalDraft,
      txHash: withdrawal.txHash,
      explorerUrl: withdrawal.explorerUrl,
      note: withdrawal.note
    };
  }

  function updateWithdrawalDraft(withdrawalId: string, field: keyof WithdrawalDraft, value: string) {
    setWithdrawalDrafts((current) => ({
      ...current,
      [withdrawalId]: {
        ...(current[withdrawalId] || emptyWithdrawalDraft),
        [field]: value
      }
    }));
  }

  async function handleSettleWithdrawal(
    withdrawal: DevWithdrawalDto,
    status: DevWithdrawalSettlementPayload["status"]
  ) {
    const draft = getWithdrawalDraft(withdrawal);
    const payload: DevWithdrawalSettlementPayload = {
      status,
      txHash: draft.txHash.trim(),
      explorerUrl: draft.explorerUrl.trim(),
      note: draft.note.trim() || (status === "sent" ? "출금 전송 완료" : "출금 전송 실패"),
      errorMessage: status === "failed" ? draft.errorMessage.trim() || draft.note.trim() || "출금 전송 실패" : ""
    };

    setSettlingWithdrawalId(withdrawal.id);
    setWithdrawalMessage("");

    try {
      await settleDevWithdrawal(withdrawal.id, payload);
      setWithdrawalDrafts((current) => {
        const next = { ...current };
        delete next[withdrawal.id];
        return next;
      });
      await loadWithdrawals();
      setWithdrawalMessage(status === "sent" ? "출금 전송 완료로 처리했습니다." : "출금 실패로 처리하고 출금 가능액을 복구했습니다.");
    } catch (error) {
      setWithdrawalMessage(error instanceof Error ? error.message : "출금 정산 처리에 실패했습니다.");
    } finally {
      setSettlingWithdrawalId(null);
    }
  }

  async function handleSendWithdrawalViaMetaMask(withdrawal: DevWithdrawalDto) {
    if (!tokenAddress) {
      setWithdrawalMessage(`${tokenSymbol}_TOKEN_ADDRESS 설정이 필요합니다.`);
      return;
    }

    setSettlingWithdrawalId(withdrawal.id);
    setWithdrawalMessage("");

    try {
      const txHash = await sendErc20Transfer({
        amount: String(withdrawal.amount),
        chainId: config.chain.id,
        decimals: config.chain.tokenDecimals,
        to: withdrawal.walletAddress,
        tokenAddress
      });

      await settleDevWithdrawal(withdrawal.id, {
        status: "sent",
        txHash,
        explorerUrl: buildExplorerTxUrl(config, txHash),
        note: "MetaMask 전송 완료"
      });
      setWithdrawalDrafts((current) => {
        const next = { ...current };
        delete next[withdrawal.id];
        return next;
      });
      await loadWithdrawals();
      setWithdrawalMessage("MetaMask 전송 tx hash를 저장하고 출금 완료 처리했습니다.");
    } catch (error) {
      setWithdrawalMessage(error instanceof Error ? error.message : "MetaMask 출금 전송에 실패했습니다.");
    } finally {
      setSettlingWithdrawalId(null);
    }
  }

  async function handleCreateDemoWithdrawal() {
    setCreatingWithdrawalDemo(true);
    setWithdrawalMessage("");

    try {
      const result = await createDevWithdrawalDemo();
      await loadWithdrawals();
      setWithdrawalMessage(
        result.created
          ? "테스트 출금 요청을 생성했습니다."
          : "이미 처리중인 테스트 출금 요청을 불러왔습니다."
      );
    } catch (error) {
      setWithdrawalMessage(error instanceof Error ? error.message : "테스트 출금 요청 생성에 실패했습니다.");
    } finally {
      setCreatingWithdrawalDemo(false);
    }
  }

  async function handleResetDemoData() {
    setIsResettingDemo(true);
    setWithdrawalMessage("");

    try {
      await resetDemoData();
      await devLogin("advertiser");
      setWithdrawalDrafts({});
      await loadWithdrawals();
      setWithdrawalMessage("시연 데이터를 초기화하고 광고주 세션을 다시 준비했습니다.");
    } catch (error) {
      setWithdrawalMessage(error instanceof Error ? error.message : "시연 데이터 초기화에 실패했습니다.");
    } finally {
      setIsResettingDemo(false);
    }
  }

  useEffect(() => {
    void loadWithdrawals();
  }, []);

  return (
    <div className="advdash-page-stack">
      <section className="advdash-settings-grid">
        <article className="advdash-surface advdash-panel advdash-settings-panel">
          <div className="advdash-panel-header">
            <div>
              <h2>계정 정보</h2>
            </div>
          </div>

          <div className="advdash-settings-list">
            <div className="advdash-settings-item">
              <p className="advdash-account-wallet-label">회사명</p>
              <strong>{currentUser.companyName || currentUser.name}</strong>
              <p>광고주 워크스페이스에 연결된 기본 프로필입니다.</p>
            </div>
            <div className="advdash-settings-item">
              <p className="advdash-account-wallet-label">이메일</p>
              <strong>{currentUser.email}</strong>
              <p>알림과 운영 관련 공지 수신에 사용됩니다.</p>
            </div>
          </div>
        </article>

        <article className="advdash-surface advdash-panel advdash-settings-panel">
          <div className="advdash-panel-header">
            <div>
              <h2>지갑 연결</h2>
            </div>
          </div>

          <div className="advdash-settings-list">
            <div className="advdash-settings-item">
              <p className="advdash-account-wallet-label">지갑 주소</p>
              <strong>{walletConnected && currentUser.walletAddress ? shortenWalletAddress(currentUser.walletAddress) : "연결되지 않음"}</strong>
              <p>Escrow 예치와 정산 흐름에 사용하는 광고주 지갑입니다.</p>
            </div>

            <div className="advdash-inline-actions advdash-settings-actions">
              {!walletConnected ? (
                <button
                  className="provider-button provider-button-wallet advdash-settings-wallet-connect"
                  type="button"
                  onClick={onWalletLink}
                  disabled={busyAction === "wallet-link"}
                >
                  <span className="provider-copy-main">
                    <Icon name="wallet" />
                    <span className="provider-button-label">
                      {busyAction === "wallet-link" ? "연결 중..." : "지갑 연결"}
                    </span>
                  </span>
                </button>
              ) : (
                <button
                  className="advdash-secondary-button"
                  type="button"
                  onClick={onWalletUnlink}
                  disabled={busyAction === "wallet-unlink"}
                >
                  <Icon name="wallet" />
                  {busyAction === "wallet-unlink" ? "해제 중..." : "지갑 연결 해제"}
                </button>
              )}
            </div>
          </div>
        </article>

        <article className="advdash-surface advdash-panel advdash-settings-panel advdash-settings-panel-wide">
          <div className="advdash-panel-header">
            <div className="advdash-review-title-block">
              <h2>블록체인 설정</h2>
              <span>{metaMaskSettlementReady ? "전송 가능" : "설정 필요"}</span>
            </div>
          </div>

          <div className="advdash-chain-grid">
            <div className="advdash-chain-item">
              <span className={`advdash-status-tag advdash-status-tag-${getConfigStatusTone(true)}`}>
                연결
              </span>
              <p className="advdash-account-wallet-label">네트워크</p>
              <strong>{config.chain.name} · Chain ID {config.chain.id}</strong>
              <p>{config.chain.mode}</p>
            </div>
            <div className="advdash-chain-item">
              <span className={`advdash-status-tag advdash-status-tag-${getConfigStatusTone(manualSettlementReady)}`}>
                {manualSettlementReady ? "준비" : "대기"}
              </span>
              <p className="advdash-account-wallet-label">Explorer</p>
              <strong>{explorerBase || "미설정"}</strong>
              <p>Tx Hash만 입력해도 링크를 자동 생성합니다.</p>
            </div>
            <div className="advdash-chain-item">
              <span className={`advdash-status-tag advdash-status-tag-${getConfigStatusTone(Boolean(tokenAddress))}`}>
                {tokenAddress ? "준비" : "대기"}
              </span>
              <p className="advdash-account-wallet-label">{tokenSymbol} 토큰</p>
              <strong>{tokenAddress ? shortenWalletAddress(tokenAddress) : "미설정"}</strong>
              <p>MetaMask 전송 활성화에 필요합니다.</p>
            </div>
            <div className="advdash-chain-item">
              <span className={`advdash-status-tag advdash-status-tag-${getConfigStatusTone(Boolean(escrowAddress))}`}>
                {escrowAddress ? "준비" : "대기"}
              </span>
              <p className="advdash-account-wallet-label">Escrow</p>
              <strong>{escrowAddress ? shortenWalletAddress(escrowAddress) : "미설정"}</strong>
              <p>예치 검증과 실제 정산 기준 주소입니다.</p>
            </div>
          </div>
        </article>

        <article className="advdash-surface advdash-panel advdash-settings-panel advdash-settings-panel-wide advdash-withdrawal-panel">
          <div className="advdash-panel-header">
            <div className="advdash-review-title-block">
              <h2>출금 처리</h2>
              <span>{processingWithdrawalCount}건 대기</span>
            </div>
            <div className="advdash-inline-actions">
              <button
                className="advdash-secondary-button"
                type="button"
                onClick={() => void handleCreateDemoWithdrawal()}
                disabled={creatingWithdrawalDemo || withdrawalsLoading}
              >
                <Icon name="plus" />
                {creatingWithdrawalDemo ? "생성 중..." : "테스트 요청 생성"}
              </button>
              <button
                className="advdash-secondary-button"
                type="button"
                onClick={() => void loadWithdrawals()}
                disabled={withdrawalsLoading}
              >
                <Icon name="refresh" />
                {withdrawalsLoading ? "불러오는 중..." : "새로고침"}
              </button>
            </div>
          </div>

          {!metaMaskSettlementReady ? (
            <p className="advdash-inline-hint">
              {tokenSymbol}_TOKEN_ADDRESS가 비어 있어 MetaMask 자동 전송은 잠겨 있습니다. 수동 정산은 Tx Hash 입력 후 전송 완료로 처리할 수 있습니다.
            </p>
          ) : null}

          {withdrawalMessage ? <p className="advdash-inline-alert">{withdrawalMessage}</p> : null}

          <div className="advdash-withdrawal-list">
            {withdrawalsLoading ? (
              <div className="advdash-empty-state">
                <strong>출금 요청을 불러오는 중입니다.</strong>
                <span>잠시만 기다려 주세요.</span>
              </div>
            ) : null}

            {!withdrawalsLoading && withdrawals.length === 0 ? (
              <div className="advdash-empty-state">
                <strong>처리할 출금 요청이 없습니다.</strong>
                <span>사용자가 모바일에서 출금을 요청하면 이곳에 표시됩니다.</span>
              </div>
            ) : null}

            {!withdrawalsLoading && withdrawals.map((withdrawal) => {
              const draft = getWithdrawalDraft(withdrawal);
              const isProcessing = withdrawal.status === "processing";
              const isSettling = settlingWithdrawalId === withdrawal.id;

              return (
                <article key={withdrawal.id} className="advdash-withdrawal-item">
                  <div className="advdash-withdrawal-main">
                    <div className="advdash-withdrawal-heading">
                      <span className={`advdash-status-tag advdash-status-tag-${getWithdrawalStatusTone(withdrawal.status)}`}>
                        {getWithdrawalStatusLabel(withdrawal.status)}
                      </span>
                      <strong>{withdrawal.student.name}</strong>
                      <span>{withdrawal.student.email}</span>
                    </div>
                    <div className="advdash-withdrawal-summary">
                      <strong>{formatWithdrawalAmount(withdrawal.amount)} {tokenSymbol}</strong>
                      <span>{shortenWalletAddress(withdrawal.walletAddress)}</span>
                      <span>{formatWithdrawalDate(withdrawal.updatedAt)}</span>
                    </div>
                    {withdrawal.note ? <p className="advdash-withdrawal-note">{withdrawal.note}</p> : null}
                    {withdrawal.explorerUrl ? (
                      <a className="advdash-withdrawal-link" href={withdrawal.explorerUrl} target="_blank" rel="noreferrer">
                        {withdrawal.txHash || withdrawal.explorerUrl}
                      </a>
                    ) : withdrawal.txHash ? (
                      <p className="advdash-withdrawal-note">{withdrawal.txHash}</p>
                    ) : null}
                  </div>

                  {isProcessing ? (
                    <div className="advdash-withdrawal-settlement">
                      <label className="advdash-form-field">
                        <span>Tx Hash</span>
                        <input
                          value={draft.txHash}
                          placeholder="0x..."
                          onChange={(event) => updateWithdrawalDraft(withdrawal.id, "txHash", event.target.value)}
                        />
                      </label>
                      <label className="advdash-form-field">
                        <span>Explorer URL</span>
                        <input
                          value={draft.explorerUrl}
                          placeholder="https://sepolia.etherscan.io/tx/..."
                          onChange={(event) => updateWithdrawalDraft(withdrawal.id, "explorerUrl", event.target.value)}
                        />
                      </label>
                      <label className="advdash-form-field advdash-form-field-full">
                        <span>처리 메모</span>
                        <input
                          value={draft.note}
                          placeholder="출금 전송 완료"
                          onChange={(event) => updateWithdrawalDraft(withdrawal.id, "note", event.target.value)}
                        />
                      </label>
                      <div className="advdash-inline-actions advdash-withdrawal-actions">
                        <button
                          className="advdash-secondary-button"
                          type="button"
                          disabled={isSettling || !metaMaskSettlementReady}
                          onClick={() => void handleSendWithdrawalViaMetaMask(withdrawal)}
                          title={metaMaskSettlementReady ? "MetaMask로 토큰을 전송하고 완료 처리합니다." : `${tokenSymbol}_TOKEN_ADDRESS 설정이 필요합니다.`}
                        >
                          <Icon name="wallet" />
                          MetaMask 전송
                        </button>
                        <button
                          className="advdash-secondary-button advdash-danger-button"
                          type="button"
                          disabled={isSettling}
                          onClick={() => void handleSettleWithdrawal(withdrawal, "failed")}
                        >
                          실패 처리
                        </button>
                        <button
                          className="primary-button advdash-primary-inline-button"
                          type="button"
                          disabled={isSettling}
                          onClick={() => void handleSettleWithdrawal(withdrawal, "sent")}
                        >
                          {isSettling ? "처리 중..." : "전송 완료"}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </article>

        <article className="advdash-surface advdash-panel advdash-settings-panel advdash-settings-panel-wide">
          <div className="advdash-panel-header">
            <div>
              <h2>운영 가이드</h2>
            </div>
          </div>

          <div className="advdash-settings-list">
            <div className="advdash-settings-item">
              <strong>광고 시작 가이드</strong>
              <p>광고 생성, 예산 예치, 미션 검토까지 광고주가 반복해서 확인할 운영 순서를 담을 영역입니다.</p>
            </div>
            <div className="advdash-settings-item">
              <strong>시연 데이터 초기화</strong>
              <p>광고주 데모, 학생 계정, 미션 참여, 보상과 출금 요청을 깨끗한 상태로 다시 준비합니다.</p>
              <div className="advdash-inline-actions advdash-settings-actions">
                <button
                  className="advdash-secondary-button advdash-danger-button"
                  type="button"
                  onClick={() => void handleResetDemoData()}
                  disabled={isResettingDemo || withdrawalsLoading}
                >
                  <Icon name="refresh" />
                  {isResettingDemo ? "초기화 중..." : "시연 데이터 초기화"}
                </button>
              </div>
            </div>
          </div>
        </article>

        <article className="advdash-surface advdash-panel advdash-settings-panel advdash-settings-panel-wide">
          <div className="advdash-panel-header">
            <div>
              <h2>세션</h2>
            </div>
          </div>

          <div className="advdash-settings-item">
            <strong>현재 계정에서 로그아웃</strong>
            <p>이 기기에서 세션을 종료하고 로그인 화면으로 돌아갑니다.</p>
          </div>

          <div className="advdash-inline-actions advdash-settings-actions">
            <button className="logout-button advdash-logout-button" disabled={busyAction === "logout"} onClick={onLogout}>
              <Icon name="logout" />
              {busyAction === "logout" ? "로그아웃 중..." : "로그아웃"}
            </button>
          </div>
        </article>
      </section>
    </div>
  );
}
