export function encodePersonalSignMessage(message: string) {
  return `0x${Array.from(new TextEncoder().encode(message))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")}`;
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
    throw new Error(
      "MetaMask 확장을 찾지 못했습니다. 이 서비스는 OKX Wallet이 아니라 MetaMask만 사용합니다."
    );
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
