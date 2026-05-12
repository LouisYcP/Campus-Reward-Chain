import { getAddress, verifyMessage } from "ethers";

export function normalizeWalletAddress(value: string) {
  return getAddress(String(value || "").trim());
}

export function createWalletLoginMessage(appName: string, nonce: string) {
  return `${appName} login nonce: ${nonce}`;
}

export function recoverWalletAddress(message: string, signature: string) {
  return normalizeWalletAddress(verifyMessage(message, signature));
}
