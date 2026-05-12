const numberFormat = new Intl.NumberFormat("ko-KR", {
  maximumFractionDigits: 2
});

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit"
});

export const roleLabel = {
  advertiser: "광고주",
  student: "학생",
  admin: "관리자"
};

let stableTokenSymbol = "USDT";

export const statusLabel = {
  active: "진행 중",
  banned: "이용 제한",
  draft: "초안",
  paused: "중지",
  ended: "종료",
  joined: "참여 완료",
  submitted: "광고주 검토 대기",
  approved: "지급 대기",
  paying: "체인 확인 대기",
  rejected: "반려",
  paid: "지급 완료",
  requested: "요청됨",
  processing: "전송 중",
  sent: "전송 완료",
  pending: "대기 중",
  failed: "실패",
  confirmed: "확정"
};

export function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };

    return entities[char];
  });
}

export function formatUsdt(value) {
  return `${numberFormat.format(Number(value || 0))} ${stableTokenSymbol}`;
}

export function setStableTokenSymbol(symbol) {
  stableTokenSymbol = String(symbol || "USDT").trim() || "USDT";
}

export function formatDate(value) {
  if (!value) {
    return "-";
  }

  return dateFormat.format(new Date(value));
}

export function shortHash(hash) {
  if (!hash) {
    return "-";
  }

  return `${hash.slice(0, 10)}...${hash.slice(-6)}`;
}

export function badge(status) {
  return `<span class="badge badge-${escapeHtml(status)}">${escapeHtml(
    statusLabel[status] || status
  )}</span>`;
}
