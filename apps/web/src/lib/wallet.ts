import { AppLauncher } from "@capacitor/app-launcher";
import { Capacitor } from "@capacitor/core";
import type { Hex, MetamaskConnectEVM } from "@metamask/connect-evm";

const MOBILE_WALLET_USER_AGENT_PATTERN = /android|iphone|ipad|ipod|mobile/i;
const APP_NAME = "K-AD";
const MAINNET_CHAIN_ID_HEX = "0x1" satisfies Hex;
const SEPOLIA_CHAIN_ID_HEX = "0xaa36a7" satisfies Hex;
const DEFAULT_MAINNET_RPC_URL = "https://cloudflare-eth.com";
const DEFAULT_SEPOLIA_RPC_URL = "https://ethereum-sepolia-rpc.publicnode.com";

let metaMaskConnectClientPromise: Promise<MetamaskConnectEVM> | null = null;
let metaMaskConnectProvider: EthereumProvider | null = null;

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

function shouldUseMetaMaskConnectFallback() {
  if (typeof window === "undefined") {
    return false;
  }

  return Capacitor.isNativePlatform() || MOBILE_WALLET_USER_AGENT_PATTERN.test(window.navigator.userAgent);
}

function getDappUrl() {
  if (typeof window === "undefined") {
    return "https://localhost";
  }

  return window.location.origin || window.location.href;
}

function getEnvValue(key: string) {
  return String((import.meta.env as Record<string, string | undefined>)[key] || "").trim();
}

function getSupportedNetworks() {
  return {
    [MAINNET_CHAIN_ID_HEX]: getEnvValue("VITE_ETHEREUM_RPC_URL") || DEFAULT_MAINNET_RPC_URL,
    [SEPOLIA_CHAIN_ID_HEX]: getEnvValue("VITE_SEPOLIA_RPC_URL") || DEFAULT_SEPOLIA_RPC_URL
  } satisfies Record<Hex, string>;
}

function getMetaMaskConnectOptions() {
  const dappUrl = getDappUrl();
  const isMobileWalletRuntime = shouldUseMetaMaskConnectFallback();

  return {
    api: {
      supportedNetworks: getSupportedNetworks()
    },
    dapp: {
      name: APP_NAME,
      url: dappUrl,
      iconUrl: `${dappUrl}/favicon.svg`
    },
    mobile: {
      preferredOpenLink: (url: string) => {
        void openMetaMaskDeeplink(url);
      },
      useDeeplink: true
    },
    ui: {
      preferExtension: !isMobileWalletRuntime,
      showInstallModal: !isMobileWalletRuntime
    }
  };
}

async function openMetaMaskDeeplink(url: string) {
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("AppLauncher")) {
    try {
      await AppLauncher.openUrl({ url });
      return;
    } catch {
      window.location.href = url;
      return;
    }
  }

  window.location.href = url;
}

async function getMetaMaskConnectClient() {
  if (!metaMaskConnectClientPromise) {
    metaMaskConnectClientPromise = import("@metamask/connect-evm").then(({ createEVMClient }) =>
      createEVMClient(getMetaMaskConnectOptions())
    );
  }

  return metaMaskConnectClientPromise;
}

async function getMetaMaskConnectProvider() {
  if (metaMaskConnectProvider) {
    return metaMaskConnectProvider;
  }

  const client = await getMetaMaskConnectClient();
  const provider = client.getProvider();

  metaMaskConnectProvider = provider as unknown as EthereumProvider;
  return metaMaskConnectProvider;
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

export async function getConnectableMetaMaskProvider() {
  const injectedProvider = await getMetaMaskProvider();

  if (injectedProvider) {
    return injectedProvider;
  }

  if (shouldUseMetaMaskConnectFallback()) {
    return getMetaMaskConnectProvider();
  }

  return null;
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
  const provider = await getConnectableMetaMaskProvider();

  if (!provider) {
    throw new Error(
      "MetaMask를 찾지 못했습니다. 데스크톱은 MetaMask 확장, iPhone은 MetaMask 앱이 필요합니다."
    );
  }

  return provider;
}

export async function connectMetaMask() {
  const injectedProvider = await getMetaMaskProvider();

  if (!injectedProvider && shouldUseMetaMaskConnectFallback()) {
    const client = await getMetaMaskConnectClient();
    const { accounts } = await client.connect({
      chainIds: [SEPOLIA_CHAIN_ID_HEX]
    });

    if (!accounts.length) {
      throw new Error("연결된 MetaMask 계정을 찾지 못했습니다.");
    }

    return accounts[0];
  }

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
  if (shouldUseMetaMaskConnectFallback() && !(await getMetaMaskProvider())) {
    const client = await getMetaMaskConnectClient();
    const { accounts, result } = await client.connectWith({
      account: walletAddress,
      chainIds: [SEPOLIA_CHAIN_ID_HEX],
      method: "personal_sign",
      params: [encodePersonalSignMessage(message), walletAddress]
    });

    if (!accounts.some((account) => account.toLowerCase() === walletAddress.toLowerCase())) {
      throw new Error("서명한 MetaMask 계정이 연결된 지갑과 일치하지 않습니다.");
    }

    return result as string;
  }

  const provider = await requireMetaMaskProvider();

  return (await provider.request({
    method: "personal_sign",
    params: [encodePersonalSignMessage(message), walletAddress]
  })) as string;
}
