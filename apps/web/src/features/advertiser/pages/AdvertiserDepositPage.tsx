import { useEffect, useState } from "react";

import { createAdvertiserDeposit, getAdvertiserDeposits } from "../../../lib/api";
import type { AdvertiserDepositData, AdvertiserDepositDto, PublicConfig, PublicUser } from "../../../lib/types";
import { isEvmAddress, sendErc20Transfer } from "../../../lib/wallet";
import { shortenWalletAddress } from "../../../shared/lib/display";
import { Icon } from "../../../shared/ui/Icon";

type AdvertiserDepositPageProps = {
  currentUser: PublicUser;
  config: PublicConfig;
  busyAction: string | null;
  onWalletLink: () => void;
};

function getDepositStatusLabel(status: AdvertiserDepositDto["status"]) {
  if (status === "confirmed") {
    return "확정";
  }

  if (status === "failed") {
    return "실패";
  }

  return "대기";
}

function getDepositResultMessage(deposit: AdvertiserDepositDto | null | undefined, fallbackAmount: string) {
  if (!deposit) {
    return `${fallbackAmount} 예치 요청을 반영했습니다.`;
  }

  if (deposit.status === "confirmed") {
    return `${deposit.amount} 예치가 확정되었습니다.`;
  }

  if (deposit.status === "failed") {
    return "예치 트랜잭션 검증에 실패했습니다. 예치 내역에서 상태를 확인해 주세요.";
  }

  return "전송 해시를 접수했습니다. 체인 확인 후 예치금에 반영됩니다.";
}

function formatDepositTime(value: string) {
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

function parseDepositAmount(value: string) {
  const parsed = Number(value.replace(/,/g, "").replace(/[^\d.]/g, ""));

  return Number.isFinite(parsed) ? parsed : 0;
}

function isTxHash(value: string) {
  return /^0x[a-fA-F0-9]{64}$/.test(value.trim());
}

function getExplorerUrl(item: AdvertiserDepositDto, chainId: number) {
  if (item.explorerUrl) {
    return item.explorerUrl;
  }

  if (!item.txHash || !item.txHash.startsWith("0x")) {
    return "";
  }

  if (chainId === 11155111) {
    return `https://sepolia.etherscan.io/tx/${item.txHash}`;
  }

  if (chainId === 1) {
    return `https://etherscan.io/tx/${item.txHash}`;
  }

  return "";
}

export function AdvertiserDepositPage({
  currentUser,
  config,
  busyAction,
  onWalletLink
}: AdvertiserDepositPageProps) {
  const walletConnected = Boolean(currentUser.walletAddress);
  const [depositData, setDepositData] = useState<AdvertiserDepositData | null>(null);
  const [depositAmount, setDepositAmount] = useState("100");
  const [depositTxHash, setDepositTxHash] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isDepositing, setIsDepositing] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [message, setMessage] = useState("");

  async function loadDeposits() {
    setIsLoading(true);
    setMessage("");

    try {
      const result = await getAdvertiserDeposits();

      setDepositData(result);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "예치 정보를 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDeposit() {
    const amount = parseDepositAmount(depositAmount);
    const escrowAddress = depositData?.escrowAddress || "Escrow-Preview";
    const escrowIsReal = isEvmAddress(escrowAddress);
    const txHash = depositTxHash.trim();

    if (amount <= 0) {
      setMessage("예치 금액을 입력해 주세요.");
      return;
    }

    if (escrowIsReal && !txHash) {
      setMessage("실제 Escrow 주소 모드에서는 전송 후 트랜잭션 해시를 입력해야 합니다.");
      return;
    }

    if (txHash && !isTxHash(txHash)) {
      setMessage("트랜잭션 해시는 0x로 시작하는 66자 해시 형식이어야 합니다.");
      return;
    }

    setIsDepositing(true);
    setMessage("");

    try {
      const result = await createAdvertiserDeposit(depositAmount, txHash);

      setDepositData(result);
      setDepositTxHash("");
      setMessage(getDepositResultMessage(result.deposit, depositAmount));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "예치 처리에 실패했습니다.");
    } finally {
      setIsDepositing(false);
    }
  }

  async function handleMetaMaskTransfer() {
    const amount = parseDepositAmount(depositAmount);
    const escrowAddress = depositData?.escrowAddress || "Escrow-Preview";
    const tokenAddress = config.chain.tokenAddress || "";

    if (amount <= 0) {
      setMessage("예치 금액을 입력해 주세요.");
      return;
    }

    if (!isEvmAddress(escrowAddress)) {
      setMessage("실제 Escrow 주소가 설정되어야 MetaMask 전송을 사용할 수 있습니다.");
      return;
    }

    if (!isEvmAddress(tokenAddress)) {
      setMessage(`${config.chain.tokenSymbol} 토큰 계약 주소를 먼저 설정해 주세요.`);
      return;
    }

    setIsTransferring(true);
    setMessage("MetaMask 확인 창에서 전송을 승인해 주세요.");

    try {
      const txHash = await sendErc20Transfer({
        amount: depositAmount,
        chainId: config.chain.id,
        decimals: Number.isFinite(config.chain.tokenDecimals) ? config.chain.tokenDecimals : 6,
        from: currentUser.walletAddress || undefined,
        to: escrowAddress,
        tokenAddress
      });
      const result = await createAdvertiserDeposit(depositAmount, txHash);

      setDepositData(result);
      setDepositTxHash("");
      setMessage(`${getDepositResultMessage(result.deposit, depositAmount)} ${txHash}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "MetaMask 전송에 실패했습니다.");
    } finally {
      setIsTransferring(false);
    }
  }

  async function handleCopyEscrowAddress() {
    const escrowAddress = depositData?.escrowAddress || "Escrow-Preview";

    try {
      await navigator.clipboard?.writeText(escrowAddress);
      setMessage("Escrow 주소를 복사했습니다.");
    } catch {
      setMessage("브라우저에서 복사를 허용하지 않았습니다.");
    }
  }

  async function handleCopyTxHash(txHash: string) {
    if (!txHash) {
      setMessage("복사할 트랜잭션 해시가 없습니다.");
      return;
    }

    try {
      await navigator.clipboard?.writeText(txHash);
      setMessage("트랜잭션 해시를 복사했습니다.");
    } catch {
      setMessage("브라우저에서 복사를 허용하지 않았습니다.");
    }
  }

  useEffect(() => {
    void loadDeposits();
  }, []);

  const escrowAddress = depositData?.escrowAddress || "Escrow-Preview";
  const deposits = depositData?.deposits || [];
  const escrowIsReal = isEvmAddress(escrowAddress);
  const tokenAddress = config.chain.tokenAddress || "";
  const tokenIsReal = isEvmAddress(tokenAddress);
  const txHash = depositTxHash.trim();
  const txHashInvalid = Boolean(txHash) && !isTxHash(txHash);
  const depositAmountValue = parseDepositAmount(depositAmount);
  const depositButtonDisabled =
    !walletConnected || isDepositing || isTransferring || depositAmountValue <= 0 || txHashInvalid || (escrowIsReal && !txHash);
  const transferButtonDisabled =
    !walletConnected || isDepositing || isTransferring || depositAmountValue <= 0 || !escrowIsReal || !tokenIsReal;
  const depositButtonLabel = isDepositing
    ? "예치 중..."
    : escrowIsReal
      ? txHash
        ? "해시로 예치 확정"
        : "전송 해시 입력 필요"
      : txHash
        ? "해시로 예치 반영"
        : "로컬 예치 반영";

  return (
    <div className="advdash-page-stack">
      <section className="advdash-main-grid">
        <article className="advdash-surface advdash-panel">
          <div className="advdash-panel-header">
            <div>
              <h2>Escrow 예치</h2>
            </div>
            {!walletConnected ? (
              <button className="primary-button advdash-primary-inline-button" type="button" onClick={onWalletLink} disabled={busyAction === "wallet-link"}>
                <Icon name="wallet" />
                {busyAction === "wallet-link" ? "연결 중..." : "지갑 연결"}
              </button>
            ) : null}
          </div>

          <div className="advdash-deposit-grid">
            <div className="advdash-deposit-card">
              <span>연결 지갑</span>
              <strong>{walletConnected ? shortenWalletAddress(depositData?.walletAddress || currentUser.walletAddress) : "연결 필요"}</strong>
            </div>
            <div className="advdash-deposit-card">
              <span>Escrow</span>
              <strong>{escrowAddress}</strong>
            </div>
            <div className="advdash-deposit-card">
              <span>토큰</span>
              <strong>{config.chain.tokenSymbol}</strong>
            </div>
            <div className="advdash-deposit-card">
              <span>토큰 계약</span>
              <strong>{tokenIsReal ? shortenWalletAddress(tokenAddress) : "설정 필요"}</strong>
            </div>
            <div className="advdash-deposit-card">
              <span>사용 가능</span>
              <strong>{depositData?.summary.availableDisplay || `0 ${config.chain.tokenSymbol}`}</strong>
            </div>
            <div className="advdash-deposit-card">
              <span>예약 중</span>
              <strong>{depositData?.summary.lockedDisplay || `0 ${config.chain.tokenSymbol}`}</strong>
            </div>
          </div>

          <div className={`advdash-deposit-mode-note${escrowIsReal ? " advdash-deposit-mode-note-real" : ""}`}>
            <strong>{escrowIsReal ? "실제 Escrow 주소 모드" : "로컬 프리뷰 모드"}</strong>
            <span>
              {escrowIsReal
                ? tokenIsReal
                  ? "MetaMask 전송 버튼으로 토큰 transfer를 요청하거나, 이미 전송한 트랜잭션 해시를 입력해 예치 내역에 반영합니다."
                  : `${config.chain.tokenSymbol} 토큰 계약 주소가 없어 MetaMask 전송 버튼은 비활성화됩니다. USDC_TOKEN_ADDRESS를 설정해 주세요.`
                : "아직 실제 Escrow 주소가 없어 로컬 예치 내역만 생성합니다. ESCROW_ADDRESS를 설정하면 실제 주소 모드로 전환됩니다."}
            </span>
          </div>

          <label className="advdash-deposit-amount-field">
            <span>예치 금액</span>
            <input
              type="text"
              inputMode="decimal"
              value={depositAmount}
              onChange={(event) => setDepositAmount(event.target.value)}
              disabled={!walletConnected || isDepositing || isTransferring}
            />
          </label>

          <label className="advdash-deposit-amount-field">
            <span>트랜잭션 해시</span>
            <input
              type="text"
              value={depositTxHash}
              placeholder={escrowIsReal ? "실제 전송 해시 입력 필수" : "실제 전송 해시가 있으면 붙여넣기"}
              onChange={(event) => setDepositTxHash(event.target.value)}
              disabled={!walletConnected || isDepositing || isTransferring}
            />
          </label>

          {txHashInvalid ? (
            <p className="advdash-inline-alert advdash-deposit-message">트랜잭션 해시는 0x로 시작하는 66자 해시 형식이어야 합니다.</p>
          ) : null}

          <div className="advdash-inline-actions advdash-deposit-actions">
            <button
              className="primary-button advdash-primary-inline-button advdash-deposit-action-button"
              type="button"
              onClick={() => void handleDeposit()}
              disabled={depositButtonDisabled}
            >
              <Icon name="wallet" />
              {depositButtonLabel}
            </button>
            <button
              className="advdash-secondary-button advdash-deposit-action-button"
              type="button"
              onClick={() => void handleMetaMaskTransfer()}
              disabled={transferButtonDisabled}
            >
              <Icon name="wallet" />
              {isTransferring ? "전송 확인 중..." : "MetaMask로 전송 및 반영"}
            </button>
            <button className="advdash-secondary-button advdash-deposit-action-button" type="button" onClick={() => void handleCopyEscrowAddress()}>
              <Icon name="copy" />
              Escrow 주소 복사
            </button>
          </div>

          {message ? <p className="advdash-inline-alert advdash-deposit-message">{message}</p> : null}
        </article>

        <article className="advdash-surface advdash-panel">
          <div className="advdash-panel-header">
            <div>
              <h2>예치 내역</h2>
            </div>
          </div>

          <div className="advdash-history-list">
            {isLoading ? (
              <div className="advdash-empty-state">
                <strong>예치 내역을 불러오는 중입니다.</strong>
                <span>잠시만 기다려 주세요.</span>
              </div>
            ) : null}
            {!isLoading && deposits.map((item) => (
              <div key={item.id} className="advdash-history-item">
                <div className="advdash-history-body">
                  <strong>{item.amount}</strong>
                  <p>{item.walletAddress ? shortenWalletAddress(item.walletAddress) : "지갑 주소 없음"}</p>
                  <div className="advdash-deposit-tx-row">
                    <button className="advdash-text-button" type="button" onClick={() => void handleCopyTxHash(item.txHash)}>
                      {item.txHash ? shortenWalletAddress(item.txHash) : "해시 없음"}
                    </button>
                    {getExplorerUrl(item, config.chain.id) ? (
                      <a href={getExplorerUrl(item, config.chain.id)} target="_blank" rel="noreferrer">
                        Explorer
                      </a>
                    ) : null}
                  </div>
                </div>
                <div className="advdash-history-meta">
                  <span className={`advdash-status-tag advdash-status-tag-${item.status}`}>{getDepositStatusLabel(item.status)}</span>
                  <small>{item.network || config.chain.name}</small>
                  <small>{formatDepositTime(item.createdAt)}</small>
                </div>
              </div>
            ))}
            {!isLoading && deposits.length === 0 ? (
              <div className="advdash-empty-state">
                <strong>아직 예치 내역이 없습니다.</strong>
                <span>지갑을 연결한 뒤 광고 예산을 예치해 주세요.</span>
              </div>
            ) : null}
          </div>
        </article>
      </section>
    </div>
  );
}
