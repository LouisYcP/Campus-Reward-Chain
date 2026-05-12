const { randomUUID } = require("crypto");
const {
  Contract,
  Interface,
  JsonRpcProvider,
  Wallet,
  getAddress,
  parseUnits
} = require("ethers");

const { runtime } = require("../config/runtime");

const ERC20_ABI = [
  "function transfer(address to, uint256 value) returns (bool)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
  "event Transfer(address indexed from, address indexed to, uint256 value)"
];
const ERC20_INTERFACE = new Interface(ERC20_ABI);

let providerCache = null;
let signerCache = null;
let tokenContractCache = null;
let tokenMetadataCache = null;

function createSimulatedTxHash() {
  const left = randomUUID().replace(/-/g, "");
  const right = randomUUID().replace(/-/g, "");
  return `0x${`${left}${right}`.slice(0, 64)}`;
}

function isEnabled() {
  return runtime.chain.mode === "testnet";
}

function networkLabel() {
  return `Ethereum ${runtime.chain.name}`;
}

function explorerUrlForTx(txHash) {
  if (!txHash || !runtime.chain.explorerUrl) {
    return "";
  }

  return `${runtime.chain.explorerUrl.replace(/\/$/, "")}/tx/${txHash}`;
}

async function getProvider() {
  if (providerCache) {
    return providerCache;
  }

  if (!runtime.chain.rpcUrl) {
    throw new Error("RPC_URL이 설정되지 않아 테스트넷에 연결할 수 없습니다.");
  }

  providerCache = new JsonRpcProvider(runtime.chain.rpcUrl, {
    chainId: runtime.chain.id,
    name: runtime.chain.name
  });

  return providerCache;
}

async function getPayoutSigner() {
  if (signerCache) {
    return signerCache;
  }

  if (!runtime.wallets.platformPayoutPrivateKey) {
    throw new Error("PLATFORM_PAYOUT_PRIVATE_KEY가 설정되지 않았습니다.");
  }

  const provider = await getProvider();
  const signer = new Wallet(runtime.wallets.platformPayoutPrivateKey, provider);

  if (runtime.wallets.platformPayoutAddress) {
    const configured = getAddress(runtime.wallets.platformPayoutAddress);
    const actual = getAddress(await signer.getAddress());

    if (configured !== actual) {
      throw new Error("플랫폼 전송 지갑 주소와 개인키가 일치하지 않습니다.");
    }
  }

  signerCache = signer;
  return signerCache;
}

async function getTokenContract() {
  if (tokenContractCache) {
    return tokenContractCache;
  }

  if (!runtime.contracts.usdtTokenAddress) {
    throw new Error("USDT_TOKEN_ADDRESS가 설정되지 않았습니다.");
  }

  tokenContractCache = new Contract(
    getAddress(runtime.contracts.usdtTokenAddress),
    ERC20_ABI,
    await getPayoutSigner()
  );

  return tokenContractCache;
}

async function getTokenMetadata() {
  if (tokenMetadataCache) {
    return tokenMetadataCache;
  }

  const contract = await getTokenContract();
  const [decimalsRaw, symbol] = await Promise.all([
    contract.decimals(),
    contract.symbol().catch(() => "USDT")
  ]);

  tokenMetadataCache = {
    decimals: Number(decimalsRaw),
    symbol: symbol || "USDT"
  };

  return tokenMetadataCache;
}

function buildResult({ txHash, status, blockNumber = null, errorMessage = "" }) {
  return {
    mode: isEnabled() ? "testnet" : "simulated",
    txHash,
    status,
    network: networkLabel(),
    explorerUrl: explorerUrlForTx(txHash),
    blockNumber,
    errorMessage
  };
}

async function sendUsdt({ toAddress, amountUsdt }) {
  if (!isEnabled()) {
    return buildResult({
      txHash: createSimulatedTxHash(),
      status: "confirmed"
    });
  }

  const contract = await getTokenContract();
  const { decimals } = await getTokenMetadata();
  const provider = await getProvider();
  const tx = await contract.transfer(
    getAddress(String(toAddress || "").trim()),
    parseUnits(String(amountUsdt), decimals)
  );

  let receipt = null;

  try {
    receipt = await provider.waitForTransaction(
      tx.hash,
      1,
      runtime.chain.receiptTimeoutMs
    );
  } catch (error) {
    receipt = null;
  }

  if (!receipt) {
    return buildResult({
      txHash: tx.hash,
      status: "pending"
    });
  }

  return buildResult({
    txHash: tx.hash,
    status: receipt.status === 1 ? "confirmed" : "failed",
    blockNumber: receipt.blockNumber
  });
}

async function lookupTransaction(txHash) {
  if (!txHash) {
    throw new Error("조회할 txHash가 없습니다.");
  }

  if (!isEnabled()) {
    return buildResult({
      txHash,
      status: "confirmed"
    });
  }

  const provider = await getProvider();
  const receipt = await provider.getTransactionReceipt(txHash);

  if (!receipt) {
    return buildResult({
      txHash,
      status: "pending"
    });
  }

  return buildResult({
    txHash,
    status: receipt.status === 1 ? "confirmed" : "failed",
    blockNumber: receipt.blockNumber
  });
}

function parseTransferLog(log, contractAddress) {
  if (!log?.address) {
    return null;
  }

  try {
    if (getAddress(log.address) !== contractAddress) {
      return null;
    }
  } catch (error) {
    return null;
  }

  try {
    const parsed = ERC20_INTERFACE.parseLog(log);

    if (!parsed || parsed.name !== "Transfer") {
      return null;
    }

    return {
      from: getAddress(parsed.args.from),
      to: getAddress(parsed.args.to),
      value: BigInt(parsed.args.value.toString())
    };
  } catch (error) {
    return null;
  }
}

async function lookupUsdtTransfer({ txHash, fromAddress, toAddress, amountUsdt }) {
  if (!txHash) {
    throw new Error("조회할 txHash가 없습니다.");
  }

  if (!isEnabled()) {
    return buildResult({
      txHash,
      status: "confirmed"
    });
  }

  const provider = await getProvider();
  const contractAddress = getAddress(runtime.contracts.usdtTokenAddress);
  const expectedFrom = getAddress(String(fromAddress || "").trim());
  const expectedTo = getAddress(String(toAddress || "").trim());
  const { decimals } = await getTokenMetadata();
  const expectedValue = BigInt(parseUnits(String(amountUsdt), decimals).toString());
  const [transaction, receipt] = await Promise.all([
    provider.getTransaction(txHash),
    provider.getTransactionReceipt(txHash)
  ]);

  if (!receipt) {
    return buildResult({
      txHash,
      status: "pending"
    });
  }

  if (receipt.status !== 1) {
    return buildResult({
      txHash,
      status: "failed",
      blockNumber: receipt.blockNumber,
      errorMessage: "토큰 전송 트랜잭션이 실패했습니다."
    });
  }

  if (transaction?.to && getAddress(transaction.to) !== contractAddress) {
    return buildResult({
      txHash,
      status: "failed",
      blockNumber: receipt.blockNumber,
      errorMessage: "지정한 토큰 컨트랙트를 호출한 트랜잭션이 아닙니다."
    });
  }

  const matchedTransfer = receipt.logs.some((log) => {
    const parsed = parseTransferLog(log, contractAddress);

    return (
      parsed &&
      parsed.from === expectedFrom &&
      parsed.to === expectedTo &&
      parsed.value === expectedValue
    );
  });

  if (!matchedTransfer) {
    return buildResult({
      txHash,
      status: "failed",
      blockNumber: receipt.blockNumber,
      errorMessage: "예상한 토큰 전송 로그를 찾지 못했습니다."
    });
  }

  return buildResult({
    txHash,
    status: "confirmed",
    blockNumber: receipt.blockNumber
  });
}

module.exports = {
  explorerUrlForTx,
  isBlockchainEnabled: isEnabled,
  lookupTransaction,
  lookupUsdtTransfer,
  networkLabel,
  sendUsdt
};
