import type { PublicUser } from "../../lib/types";

export function getInitials(name: string) {
  const trimmed = name.trim();

  if (!trimmed) {
    return "KA";
  }

  return trimmed
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

export function getRoleLabel(role: PublicUser["role"]) {
  if (role === "student") {
    return "일반 사용자";
  }

  if (role === "advertiser") {
    return "광고주";
  }

  return "관리자";
}

export function shortenWalletAddress(walletAddress: string) {
  if (!walletAddress) {
    return "";
  }

  return `${walletAddress.slice(0, 6)}...${walletAddress.slice(-6)}`;
}
