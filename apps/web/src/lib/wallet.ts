export function encodePersonalSignMessage(message: string) {
  return `0x${Array.from(new TextEncoder().encode(message))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")}`;
}

export function isEvmAddress(value: string) {
  return /^0x[a-fA-F0-9]{40}$/.test(value.trim());
}

function normalizeEvmAddress(value: string) {
  const normalized = value.trim();

  if (!isEvmAddress(normalized)) {
    throw new Error("유효한 EVM 주소가 아닙니다.");
  }

  return normalized;
}

function toChainIdHex(chainId: number) {
  return `0x${chainId.toString(16)}`;
}

function parseTokenUnits(value: string, decimals: number) {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) {
    throw new Error("토큰 decimals 설정이 올바르지 않습니다.");
  }

  const normalized = value.replace(/,/g, "").trim();

  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    throw new Error("전송 금액을 숫자로 입력해 주세요.");
  }

  const [wholePart, fractionPart = ""] = normalized.split(".");

  if (fractionPart.length > decimals) {
    throw new Error(`소수점은 최대 ${decimals}자리까지 입력할 수 있습니다.`);
  }

  const base = 10n ** BigInt(decimals);
  const whole = BigInt(wholePart || "0") * base;
  const fraction = BigInt((fractionPart + "0".repeat(decimals)).slice(0, decimals) || "0");
  const units = whole + fraction;

  if (units <= 0n) {
    throw new Error("전송 금액을 입력해 주세요.");
  }

  return units;
}

function encodeErc20TransferData(to: string, amountUnits: bigint) {
  const transferSelector = "a9059cbb";
  const addressParam = normalizeEvmAddress(to).slice(2).padStart(64, "0");
  const amountParam = amountUnits.toString(16).padStart(64, "0");

  return `0x${transferSelector}${addressParam}${amountParam}`;
}

function isMetaMaskProvider(provider: EthereumProvider | null | undefined) {
  if (!provider?.isMetaMask) {
    return false;
  }

  return !provider.isOkxWallet && !provider.isOKExWallet && !provider.isBraveWallet && !provider.isCoinbaseWallet;
}

function isMetaMaskProviderInfo(info: EIP6963ProviderInfo | null | undefined) {
  if (!info) {
    return false;
  }

  return info.rdns === "io.metamask" || info.rdns === "io.metamask.flask" || /metamask/i.test(info.name);
}

function listInjectedMetaMaskCandidates() {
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

function getInjectedMetaMaskProvider() {
  return listInjectedMetaMaskCandidates()[0] || null;
}

async function discoverMetaMaskProvider(timeoutMs = 250) {
  if (typeof window === "undefined") {
    return null;
  }

  return new Promise<EthereumProvider | null>((resolve) => {
    const discoveredProviders: EIP6963ProviderDetail[] = [];
    const seen = new Set<string>();

    function onAnnounce(event: EIP6963AnnounceProviderEvent) {
      const detail = event.detail;

      if (!detail || seen.has(detail.info.uuid)) {
        return;
      }

      seen.add(detail.info.uuid);

      if (isMetaMaskProviderInfo(detail.info) && isMetaMaskProvider(detail.provider)) {
        discoveredProviders.push(detail);
      }
    }

    window.addEventListener("eip6963:announceProvider", onAnnounce as EventListener);
    window.dispatchEvent(new Event("eip6963:requestProvider"));

    window.setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce as EventListener);
      resolve(discoveredProviders[0]?.provider || null);
    }, timeoutMs);
  });
}

export async function getMetaMaskProvider() {
  const discoveredProvider = await discoverMetaMaskProvider();

  if (discoveredProvider) {
    return discoveredProvider;
  }

  return getInjectedMetaMaskProvider();
}

export function hasInjectedMetaMaskProvider() {
  return Boolean(getInjectedMetaMaskProvider());
}

export function hasOnlyNonMetaMaskWallets() {
  if (!window.ethereum) {
    return false;
  }

  const candidates = Array.isArray(window.ethereum.providers)
    ? window.ethereum.providers
    : [window.ethereum];

  return candidates.some((provider) => provider?.isOkxWallet || provider?.isOKExWallet) && !getInjectedMetaMaskProvider();
}

export async function requireMetaMaskProvider() {
  const provider = await getMetaMaskProvider();

  if (!provider) {
    throw new Error("MetaMask를 찾지 못했습니다. 데스크톱 브라우저의 MetaMask 확장을 확인해 주세요.");
  }

  return provider;
}

export async function connectMetaMask() {
  const provider = await requireMetaMaskProvider();

  if (hasOnlyNonMetaMaskWallets()) {
    throw new Error("현재 브라우저에서 MetaMask가 활성화되어 있지 않습니다. MetaMask만 연결해 주세요.");
  }

  try {
    await provider.request({
      method: "wallet_requestPermissions",
      params: [{ eth_accounts: {} }]
    });
  } catch (error) {
    const providerError = error as { code?: number };

    if (providerError.code !== 4001 && providerError.code !== -32601) {
      throw error;
    }
  }

  const accounts = (await provider.request({
    method: "eth_requestAccounts"
  })) as string[];

  if (!accounts.length) {
    throw new Error("연결된 MetaMask 계정을 찾지 못했습니다.");
  }

  return accounts[0];
}

export async function signWalletMessage(walletAddress: string, message: string) {
  const provider = await requireMetaMaskProvider();

  return (await provider.request({
    method: "personal_sign",
    params: [encodePersonalSignMessage(message), walletAddress]
  })) as string;
}

export async function switchMetaMaskChain(chainId: number) {
  const provider = await requireMetaMaskProvider();
  const nextChainId = toChainIdHex(chainId);
  const currentChainId = (await provider.request({ method: "eth_chainId" })) as string;

  if (currentChainId?.toLowerCase() === nextChainId.toLowerCase()) {
    return;
  }

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: nextChainId }]
    });
  } catch (error) {
    const providerError = error as { code?: number; message?: string };

    if (providerError.code === 4902) {
      throw new Error("MetaMask에 해당 네트워크가 없습니다. 네트워크를 먼저 추가한 뒤 다시 시도해 주세요.");
    }

    throw error;
  }
}

export async function sendErc20Transfer(input: {
  amount: string;
  chainId: number;
  decimals: number;
  from?: string;
  to: string;
  tokenAddress: string;
}) {
  const provider = await requireMetaMaskProvider();
  const [account] = (await provider.request({ method: "eth_requestAccounts" })) as string[];

  if (!account) {
    throw new Error("MetaMask 계정을 연결해 주세요.");
  }

  if (input.from && account.toLowerCase() !== input.from.toLowerCase()) {
    throw new Error("연결된 MetaMask 계정이 광고주 지갑 주소와 다릅니다.");
  }

  await switchMetaMaskChain(input.chainId);

  const amountUnits = parseTokenUnits(input.amount, input.decimals);
  const txHash = (await provider.request({
    method: "eth_sendTransaction",
    params: [
      {
        from: account,
        to: normalizeEvmAddress(input.tokenAddress),
        data: encodeErc20TransferData(input.to, amountUnits),
        value: "0x0"
      }
    ]
  })) as string;

  return txHash;
}
