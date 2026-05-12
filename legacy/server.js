const http = require("http");
const fs = require("fs/promises");
const path = require("path");
const { randomUUID } = require("crypto");

const {
  buildWalletLoginMessage,
  createNonceValue,
  issueUserToken,
  normalizeWalletAddress,
  recoverWalletAddress,
  verifyAuthToken
} = require("./src/auth");
const { verifyGoogleIdToken } = require("./src/social/google");
const {
  explorerUrlForTx,
  isBlockchainEnabled,
  lookupTransaction,
  lookupUsdtTransfer,
  networkLabel,
  sendUsdt
} = require("./src/blockchain/service");
const { runtime } = require("./src/config/runtime");
const { readStore, resetStore, writeStore } = require("./src/store");

const publicDir = path.join(__dirname, "public");
const port = runtime.port;
const host = runtime.host;
let lastChainSyncAt = 0;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function now() {
  return new Date().toISOString();
}

function createId(prefix) {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

function createTxHash() {
  const left = randomUUID().replace(/-/g, "");
  const right = randomUUID().replace(/-/g, "");
  return `0x${`${left}${right}`.slice(0, 64)}`;
}

function roundCurrency(value) {
  return Number(Number(value).toFixed(2));
}

function appendNote(current, next) {
  return [String(current || "").trim(), String(next || "").trim()].filter(Boolean).join(" | ");
}

function toNumber(value, label) {
  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new HttpError(400, `${label} 값이 올바르지 않습니다.`);
  }

  return roundCurrency(parsed);
}

function requireText(value, label) {
  const text = String(value || "").trim();

  if (!text) {
    throw new HttpError(400, `${label}은(는) 필수입니다.`);
  }

  return text;
}

function requireWalletAddress(value) {
  try {
    return normalizeWalletAddress(value);
  } catch (error) {
    throw new HttpError(400, "유효한 지갑 주소가 아닙니다.");
  }
}

function requireTxHash(value) {
  const txHash = String(value || "").trim();

  if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    throw new HttpError(400, "유효한 트랜잭션 해시가 아닙니다.");
  }

  return txHash;
}

function extractBearerToken(req) {
  const header = String(req.headers.authorization || "");

  if (!header.startsWith("Bearer ")) {
    throw new HttpError(401, "로그인이 필요합니다.");
  }

  return header.slice("Bearer ".length).trim();
}

async function requireAuthUser(req, role) {
  let payload;

  try {
    payload = verifyAuthToken(extractBearerToken(req));
  } catch (error) {
    throw new HttpError(401, error.message || "유효하지 않은 세션입니다.");
  }

  const db = await readStore();
  const user = findUser(db, payload.sub);

  if (role && user.role !== role) {
    throw new HttpError(403, "권한이 없습니다.");
  }

  if (user.walletAddress !== payload.walletAddress) {
    throw new HttpError(401, "세션의 지갑 정보가 현재 계정과 일치하지 않습니다.");
  }

  if (user.status === "banned") {
    throw new HttpError(403, user.banReason || "이 계정은 현재 이용이 제한되어 있습니다.");
  }

  return { db, user };
}

function findUser(db, userId, role) {
  const user = db.users.find((item) => item.id === userId);

  if (!user) {
    throw new HttpError(404, "사용자를 찾을 수 없습니다.");
  }

  if (role && user.role !== role) {
    throw new HttpError(403, "권한이 없습니다.");
  }

  return user;
}

function findCampaign(db, campaignId) {
  const campaign = db.campaigns.find((item) => item.id === campaignId);

  if (!campaign) {
    throw new HttpError(404, "캠페인을 찾을 수 없습니다.");
  }

  return campaign;
}

function findMission(db, missionId) {
  const mission = db.missions.find((item) => item.id === missionId);

  if (!mission) {
    throw new HttpError(404, "미션을 찾을 수 없습니다.");
  }

  return mission;
}

function findParticipation(db, participationId) {
  const participation = db.participations.find((item) => item.id === participationId);

  if (!participation) {
    throw new HttpError(404, "참여 내역을 찾을 수 없습니다.");
  }

  return participation;
}

function findWithdrawal(db, withdrawalId) {
  const withdrawal = db.withdrawals.find((item) => item.id === withdrawalId);

  if (!withdrawal) {
    throw new HttpError(404, "출금 요청을 찾을 수 없습니다.");
  }

  return withdrawal;
}

function sum(items, selector) {
  return roundCurrency(items.reduce((total, item) => total + selector(item), 0));
}

function createTransactionEntry({
  timestamp = now(),
  userId,
  type,
  direction,
  amount,
  status,
  txHash,
  network,
  explorerUrl = "",
  blockNumber = null,
  note,
  errorMessage = "",
  relatedEntityType,
  relatedEntityId
}) {
  return {
    id: createId("tx"),
    userId,
    type,
    direction,
    amount,
    asset: runtime.contracts.stableTokenSymbol,
    status,
    txHash,
    network: network || networkLabel(),
    explorerUrl,
    blockNumber,
    note,
    errorMessage,
    relatedEntityType,
    relatedEntityId,
    createdAt: timestamp,
    updatedAt: timestamp,
    confirmedAt: status === "confirmed" ? timestamp : null
  };
}

function updateTransactions(db, matcher, fields) {
  const timestamp = now();

  db.transactions
    .filter(matcher)
    .forEach((transaction) => {
      Object.assign(transaction, fields, {
        updatedAt: timestamp,
        confirmedAt:
          fields.status === "confirmed"
            ? fields.confirmedAt || timestamp
            : transaction.confirmedAt || null
      });
    });
}

function createChainInfo() {
  return {
    mode: runtime.chain.mode,
    enabled: isBlockchainEnabled(),
    network: networkLabel(),
    explorerUrl: runtime.chain.explorerUrl,
    chainId: runtime.chain.id,
    tokenAddress: runtime.contracts.usdtTokenAddress,
    tokenSymbol: runtime.contracts.stableTokenSymbol,
    tokenDecimals: runtime.contracts.stableTokenDecimals,
    platformPayoutAddress: runtime.wallets.platformPayoutAddress
  };
}

function createAuthInfo() {
  return {
    googleEnabled: Boolean(runtime.auth.googleClientId),
    googleClientId: runtime.auth.googleClientId
  };
}

function sanitizeUser(user) {
  return {
    id: user.id,
    role: user.role,
    status: user.status || "active",
    name: user.name,
    email: user.email,
    phone: user.phone,
    walletAddress: user.walletAddress,
    googleSub: user.googleSub || null,
    avatarUrl: user.avatarUrl || "",
    companyName: user.companyName,
    schoolName: user.schoolName,
    year: user.year,
    depositBalance: user.depositBalance,
    availableBalance: user.availableBalance,
    lockedBalance: user.lockedBalance,
    rewardBalance: user.rewardBalance,
    withdrawableBalance: user.withdrawableBalance,
    banReason: user.banReason || "",
    bannedAt: user.bannedAt || null,
    bannedBy: user.bannedBy || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

function settlePlatformReward(db, participation, reviewNote = "") {
  const mission = findMission(db, participation.missionId);
  const campaign = findCampaign(db, mission.campaignId);
  const advertiser = findUser(db, mission.advertiserId, "advertiser");
  const student = findUser(db, participation.studentId, "student");
  const rewardUsdt = mission.rewardUsdt;
  const timestamp = now();

  if (advertiser.lockedBalance < rewardUsdt) {
    throw new HttpError(400, "광고주 예치금이 부족합니다.");
  }

  advertiser.lockedBalance = roundCurrency(advertiser.lockedBalance - rewardUsdt);
  advertiser.depositBalance = roundCurrency(advertiser.depositBalance - rewardUsdt);
  advertiser.updatedAt = timestamp;

  student.rewardBalance = roundCurrency(student.rewardBalance + rewardUsdt);
  student.withdrawableBalance = roundCurrency(student.withdrawableBalance + rewardUsdt);
  student.updatedAt = timestamp;

  campaign.spentUsdt = roundCurrency(campaign.spentUsdt + rewardUsdt);
  campaign.updatedAt = timestamp;

  participation.status = "paid";
  participation.rewardTxHash = "";
  participation.approvedAt = timestamp;
  participation.paidAt = timestamp;
  participation.updatedAt = timestamp;
  participation.reviewNote = appendNote(
    reviewNote || participation.reviewNote,
    "광고주 승인 즉시 플랫폼 보상 잔액에 적립"
  );

  db.transactions.push(
    createTransactionEntry({
      timestamp,
      userId: advertiser.id,
      type: "reward",
      direction: "out",
      amount: rewardUsdt,
      status: "confirmed",
      txHash: "",
      network: "Platform ledger",
      explorerUrl: "",
      blockNumber: null,
      errorMessage: "",
      note: `${mission.title} 보상 정산`,
      relatedEntityType: "participation",
      relatedEntityId: participation.id
    }),
    createTransactionEntry({
      timestamp,
      userId: student.id,
      type: "reward",
      direction: "in",
      amount: rewardUsdt,
      status: "confirmed",
      txHash: "",
      network: "Platform ledger",
      explorerUrl: "",
      blockNumber: null,
      errorMessage: "",
      note: `${mission.title} 보상 적립`,
      relatedEntityType: "participation",
      relatedEntityId: participation.id
    })
  );
}

function settleConfirmedDeposit(db, transaction, txResult) {
  const advertiser = findUser(db, transaction.userId, "advertiser");
  const timestamp = now();

  if (!transaction.balanceAppliedAt) {
    advertiser.depositBalance = roundCurrency(advertiser.depositBalance + transaction.amount);
    advertiser.availableBalance = roundCurrency(advertiser.availableBalance + transaction.amount);
    advertiser.updatedAt = timestamp;
    transaction.balanceAppliedAt = timestamp;
  }

  updateTransactions(
    db,
    (entry) => entry.id === transaction.id,
    {
      status: "confirmed",
      txHash: txResult.txHash,
      network: txResult.network,
      explorerUrl: txResult.explorerUrl,
      blockNumber: txResult.blockNumber,
      errorMessage: "",
      confirmedAt: timestamp
    }
  );
}

function markFailedDeposit(db, transaction, txResult, errorMessage) {
  updateTransactions(
    db,
    (entry) => entry.id === transaction.id,
    {
      status: "failed",
      txHash: txResult.txHash || transaction.txHash,
      network: txResult.network || networkLabel(),
      explorerUrl: txResult.explorerUrl || transaction.explorerUrl || "",
      blockNumber: txResult.blockNumber || null,
      errorMessage: errorMessage || txResult.errorMessage || "예치 트랜잭션 검증 실패"
    }
  );
}

function settleConfirmedPayout(db, participation, txResult) {
  const mission = findMission(db, participation.missionId);
  const campaign = findCampaign(db, mission.campaignId);
  const advertiser = findUser(db, mission.advertiserId, "advertiser");
  const student = findUser(db, participation.studentId, "student");
  const rewardUsdt = mission.rewardUsdt;
  const timestamp = now();

  if (participation.status === "paid") {
    updateTransactions(
      db,
      (transaction) =>
        transaction.relatedEntityType === "participation" &&
        transaction.relatedEntityId === participation.id &&
        transaction.txHash === txResult.txHash,
      {
        status: "confirmed",
        blockNumber: txResult.blockNumber,
        explorerUrl: txResult.explorerUrl,
        errorMessage: ""
      }
    );
    return;
  }

  if (advertiser.lockedBalance < rewardUsdt) {
    throw new HttpError(400, "광고주 예치금이 부족합니다.");
  }

  advertiser.lockedBalance = roundCurrency(advertiser.lockedBalance - rewardUsdt);
  advertiser.depositBalance = roundCurrency(advertiser.depositBalance - rewardUsdt);
  advertiser.updatedAt = timestamp;

  student.rewardBalance = roundCurrency(student.rewardBalance + rewardUsdt);
  student.withdrawableBalance = roundCurrency(student.withdrawableBalance + rewardUsdt);
  student.updatedAt = timestamp;

  campaign.spentUsdt = roundCurrency(campaign.spentUsdt + rewardUsdt);
  campaign.updatedAt = timestamp;

  participation.status = "paid";
  participation.rewardTxHash = txResult.txHash;
  participation.paidAt = timestamp;
  participation.updatedAt = timestamp;
  participation.reviewNote = appendNote(participation.reviewNote, "블록체인 보상 지급 확정");

  updateTransactions(
    db,
    (transaction) =>
      transaction.relatedEntityType === "participation" &&
      transaction.relatedEntityId === participation.id &&
      transaction.txHash === txResult.txHash,
    {
      status: "confirmed",
      txHash: txResult.txHash,
      network: txResult.network,
      explorerUrl: txResult.explorerUrl,
      blockNumber: txResult.blockNumber,
      errorMessage: "",
      confirmedAt: timestamp
    }
  );
}

function markPendingPayout(participation, txResult) {
  const timestamp = now();
  participation.status = "paying";
  participation.rewardTxHash = txResult.txHash;
  participation.updatedAt = timestamp;
  participation.reviewNote = appendNote(participation.reviewNote, "블록체인 컨펌 대기");
}

function markFailedPayout(db, participation, txResult, errorMessage) {
  const timestamp = now();
  participation.status = "approved";
  participation.rewardTxHash = txResult.txHash || participation.rewardTxHash;
  participation.updatedAt = timestamp;
  participation.reviewNote = appendNote(
    participation.reviewNote,
    errorMessage || "최근 보상 지급 트랜잭션이 실패했습니다."
  );

  updateTransactions(
    db,
    (transaction) =>
      transaction.relatedEntityType === "participation" &&
      transaction.relatedEntityId === participation.id &&
      transaction.txHash === (txResult.txHash || participation.rewardTxHash),
    {
      status: "failed",
      txHash: txResult.txHash || "",
      network: txResult.network || networkLabel(),
      explorerUrl: txResult.explorerUrl || "",
      blockNumber: txResult.blockNumber || null,
      errorMessage: errorMessage || txResult.errorMessage || "보상 지급 실패"
    }
  );
}

function settleConfirmedWithdrawal(db, withdrawal, txResult) {
  const student = findUser(db, withdrawal.studentId, "student");
  const timestamp = now();

  if (withdrawal.status === "sent") {
    updateTransactions(
      db,
      (transaction) =>
        transaction.relatedEntityType === "withdrawal" &&
        transaction.relatedEntityId === withdrawal.id &&
        transaction.txHash === txResult.txHash,
      {
        status: "confirmed",
        blockNumber: txResult.blockNumber,
        explorerUrl: txResult.explorerUrl,
        errorMessage: ""
      }
    );
    return;
  }

  if (student.withdrawableBalance < withdrawal.amountUsdt) {
    throw new HttpError(400, "학생 출금 가능 잔액이 부족합니다.");
  }

  student.withdrawableBalance = roundCurrency(
    student.withdrawableBalance - withdrawal.amountUsdt
  );
  student.updatedAt = timestamp;

  withdrawal.status = "sent";
  withdrawal.txHash = txResult.txHash;
  withdrawal.note = appendNote(withdrawal.note, "학생 지갑 전송 확정");
  withdrawal.updatedAt = timestamp;

  updateTransactions(
    db,
    (transaction) =>
      transaction.relatedEntityType === "withdrawal" &&
      transaction.relatedEntityId === withdrawal.id &&
      transaction.txHash === txResult.txHash,
    {
      status: "confirmed",
      txHash: txResult.txHash,
      network: txResult.network,
      explorerUrl: txResult.explorerUrl,
      blockNumber: txResult.blockNumber,
      errorMessage: "",
      confirmedAt: timestamp
    }
  );
}

function markPendingWithdrawal(withdrawal, txResult) {
  const timestamp = now();
  withdrawal.status = "processing";
  withdrawal.txHash = txResult.txHash;
  withdrawal.note = appendNote(withdrawal.note, "블록체인 컨펌 대기");
  withdrawal.updatedAt = timestamp;
}

function markFailedWithdrawal(db, withdrawal, txResult, errorMessage) {
  const timestamp = now();
  withdrawal.status = "failed";
  withdrawal.txHash = txResult.txHash || withdrawal.txHash;
  withdrawal.note = appendNote(
    withdrawal.note,
    errorMessage || "최근 출금 전송 트랜잭션이 실패했습니다."
  );
  withdrawal.updatedAt = timestamp;

  updateTransactions(
    db,
    (transaction) =>
      transaction.relatedEntityType === "withdrawal" &&
      transaction.relatedEntityId === withdrawal.id &&
      transaction.txHash === (txResult.txHash || withdrawal.txHash),
    {
      status: "failed",
      txHash: txResult.txHash || "",
      network: txResult.network || networkLabel(),
      explorerUrl: txResult.explorerUrl || "",
      blockNumber: txResult.blockNumber || null,
      errorMessage: errorMessage || txResult.errorMessage || "출금 전송 실패"
    }
  );
}

async function syncPendingBlockchainState(force = false) {
  if (!isBlockchainEnabled()) {
    return false;
  }

  const nowMs = Date.now();

  if (!force && nowMs - lastChainSyncAt < runtime.chain.syncIntervalMs) {
    return false;
  }

  const db = await readStore();
  const pendingDeposits = db.transactions.filter(
    (transaction) =>
      transaction.type === "deposit" &&
      transaction.status === "pending" &&
      transaction.txHash
  );
  const pendingParticipations = db.participations.filter(
    (participation) => participation.status === "paying" && participation.rewardTxHash
  );
  const pendingWithdrawals = db.withdrawals.filter(
    (withdrawal) => withdrawal.status === "processing" && withdrawal.txHash
  );

  if (!pendingDeposits.length && !pendingParticipations.length && !pendingWithdrawals.length) {
    lastChainSyncAt = nowMs;
    return false;
  }

  let changed = false;

  for (const transaction of pendingDeposits) {
    const advertiser = findUser(db, transaction.userId, "advertiser");
    const txResult = await lookupUsdtTransfer({
      txHash: transaction.txHash,
      fromAddress: advertiser.walletAddress,
      toAddress: runtime.wallets.platformPayoutAddress,
      amountUsdt: transaction.amount
    });

    if (txResult.status === "confirmed") {
      settleConfirmedDeposit(db, transaction, txResult);
      changed = true;
    }

    if (txResult.status === "failed") {
      markFailedDeposit(db, transaction, txResult, "광고주 예치 트랜잭션이 실패했습니다.");
      changed = true;
    }
  }

  for (const participation of pendingParticipations) {
    const txResult = await lookupTransaction(participation.rewardTxHash);

    if (txResult.status === "confirmed") {
      settleConfirmedPayout(db, participation, txResult);
      changed = true;
    }

    if (txResult.status === "failed") {
      markFailedPayout(db, participation, txResult, "보상 지급 트랜잭션이 실패했습니다.");
      changed = true;
    }
  }

  for (const withdrawal of pendingWithdrawals) {
    const txResult = await lookupTransaction(withdrawal.txHash);

    if (txResult.status === "confirmed") {
      settleConfirmedWithdrawal(db, withdrawal, txResult);
      changed = true;
    }

    if (txResult.status === "failed") {
      markFailedWithdrawal(db, withdrawal, txResult, "출금 전송 트랜잭션이 실패했습니다.");
      changed = true;
    }
  }

  if (changed) {
    await writeStore(db);
  }

  lastChainSyncAt = nowMs;
  return changed;
}

function buildSnapshot(db) {
  const usersById = new Map(db.users.map((user) => [user.id, user]));
  const campaignsById = new Map(db.campaigns.map((campaign) => [campaign.id, campaign]));
  const missionsById = new Map(db.missions.map((mission) => [mission.id, mission]));
  const requestedWithdrawalsByStudent = new Map();
  const roleOrder = { advertiser: 0, student: 1, admin: 2 };

  db.withdrawals
    .filter(
      (withdrawal) =>
        withdrawal.status === "processing"
    )
    .forEach((withdrawal) => {
      const current = requestedWithdrawalsByStudent.get(withdrawal.studentId) || 0;
      requestedWithdrawalsByStudent.set(
        withdrawal.studentId,
        roundCurrency(current + withdrawal.amountUsdt)
      );
    });

  const users = db.users
    .map((user) => {
      const pendingWithdrawalAmount = requestedWithdrawalsByStudent.get(user.id) || 0;

      return {
        ...sanitizeUser(user),
        pendingWithdrawalAmount,
        requestableWithdrawalBalance: roundCurrency(
          Math.max(0, user.withdrawableBalance - pendingWithdrawalAmount)
        )
      };
    })
    .sort((left, right) => {
      const roleGap = roleOrder[left.role] - roleOrder[right.role];
      if (roleGap !== 0) {
        return roleGap;
      }
      return left.name.localeCompare(right.name, "ko");
    });

  const participations = db.participations
    .map((participation) => {
      const mission = missionsById.get(participation.missionId);
      const campaign = mission ? campaignsById.get(mission.campaignId) : null;
      const student = usersById.get(participation.studentId);

      return {
        ...participation,
        missionTitle: mission ? mission.title : "삭제된 미션",
        campaignTitle: campaign ? campaign.title : "삭제된 캠페인",
        advertiserId: mission ? mission.advertiserId : null,
        advertiserName: mission ? usersById.get(mission.advertiserId)?.name || "-" : "-",
        studentName: student ? student.name : "알 수 없음",
        rewardUsdt: mission ? mission.rewardUsdt : 0
      };
    })
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));

  const campaigns = db.campaigns
    .map((campaign) => {
      const advertiser = usersById.get(campaign.advertiserId);
      const campaignMissions = db.missions.filter((mission) => mission.campaignId === campaign.id);
      const activeMissionCount = campaignMissions.filter((mission) => mission.status === "active").length;

      return {
        ...campaign,
        advertiserName: advertiser ? advertiser.name : "알 수 없음",
        missionCount: campaignMissions.length,
        activeMissionCount,
        availableForReservation: Number(
          Math.max(0, campaign.budgetUsdt - campaign.reservedBudgetUsdt).toFixed(2)
        ),
        remainingBudgetUsdt: Number(
          Math.max(0, campaign.budgetUsdt - campaign.spentUsdt).toFixed(2)
        )
      };
    })
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));

  const missions = db.missions
    .map((mission) => {
      const campaign = campaignsById.get(mission.campaignId);
      const advertiser = usersById.get(mission.advertiserId);
      const missionParticipations = participations.filter(
        (participation) => participation.missionId === mission.id
      );

      return {
        ...mission,
        campaignTitle: campaign ? campaign.title : "삭제된 캠페인",
        advertiserName: advertiser ? advertiser.name : "알 수 없음",
        joinedCount: missionParticipations.length,
        submittedCount: missionParticipations.filter((item) => item.status === "submitted").length,
        approvedCount: missionParticipations.filter((item) => item.status === "approved").length,
        paidCount: missionParticipations.filter((item) => item.status === "paid").length,
        availableSlots: Math.max(0, mission.maxParticipants - mission.currentParticipants)
      };
    })
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));

  const withdrawals = db.withdrawals
    .map((withdrawal) => {
      const student = usersById.get(withdrawal.studentId);

      return {
        ...withdrawal,
        studentName: student ? student.name : "알 수 없음"
      };
    })
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));

  const transactions = db.transactions
    .map((transaction) => ({
      ...transaction,
      userName: usersById.get(transaction.userId)?.name || "알 수 없음"
    }))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));

  return {
    users,
    campaigns,
    missions,
    participations,
    withdrawals,
    transactions,
    platformStats: {
      advertiserCount: users.filter((user) => user.role === "advertiser").length,
      studentCount: users.filter((user) => user.role === "student").length,
      activeCampaignCount: campaigns.filter((campaign) => campaign.status === "active").length,
      activeMissionCount: missions.filter((mission) => mission.status === "active").length,
      pendingSubmissionCount: participations.filter((participation) => participation.status === "submitted").length,
      pendingPayoutCount: participations.filter((participation) => participation.status === "approved").length,
      processingPayoutCount: participations.filter((participation) => participation.status === "paying").length,
      bannedUserCount: users.filter((user) => user.status === "banned").length,
      pendingWithdrawalCount: withdrawals.filter((withdrawal) => withdrawal.status === "processing").length,
      processingWithdrawalCount: withdrawals.filter((withdrawal) => withdrawal.status === "processing").length,
      totalDepositedUsdt: sum(
        transactions.filter((transaction) => transaction.type === "deposit" && transaction.status === "confirmed"),
        (transaction) => transaction.amount
      ),
      totalRewardedUsdt: sum(
        transactions.filter(
          (transaction) =>
            transaction.type === "reward" &&
            transaction.direction === "in" &&
            transaction.status === "confirmed"
        ),
        (transaction) => transaction.amount
      ),
      totalWithdrawnUsdt: sum(
        transactions.filter(
          (transaction) =>
            transaction.type === "withdraw" &&
            transaction.direction === "out" &&
            transaction.status === "confirmed"
        ),
        (transaction) => transaction.amount
      )
    },
    auth: createAuthInfo(),
    chain: createChainInfo(),
    generatedAt: now()
  };
}

function jsonResponse(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

function success(res, data) {
  jsonResponse(res, 200, { success: true, data, error: null });
}

function failure(res, error) {
  const status = error instanceof HttpError ? error.status : 500;
  const message =
    error instanceof HttpError ? error.message : "서버에서 오류가 발생했습니다.";

  jsonResponse(res, status, {
    success: false,
    data: null,
    error: message
  });
}

function contentType(filePath) {
  const ext = path.extname(filePath);

  if (ext === ".css") {
    return "text/css; charset=utf-8";
  }

  if (ext === ".js") {
    return "application/javascript; charset=utf-8";
  }

  if (ext === ".json") {
    return "application/json; charset=utf-8";
  }

  return "text/html; charset=utf-8";
}

async function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";

    req.on("data", (chunk) => {
      raw += chunk;

      if (raw.length > 1_000_000) {
        reject(new HttpError(413, "요청 본문이 너무 큽니다."));
      }
    });

    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new HttpError(400, "JSON 형식이 올바르지 않습니다."));
      }
    });

    req.on("error", reject);
  });
}

async function serveStatic(res, pathname) {
  const requested = pathname === "/" ? "/index.html" : pathname;
  const safePath = path.normalize(requested).replace(/^(\.\.(\/|\\|$))+/, "");
  const filePath = path.join(publicDir, safePath);

  if (!filePath.startsWith(publicDir)) {
    throw new HttpError(403, "허용되지 않은 경로입니다.");
  }

  try {
    const file = await fs.readFile(filePath);
    res.writeHead(200, {
      "Content-Type": contentType(filePath)
    });
    res.end(file);
  } catch (error) {
    if (requested !== "/index.html") {
      return serveStatic(res, "/index.html");
    }

    throw new HttpError(404, "페이지를 찾을 수 없습니다.");
  }
}

async function handleRegister(body) {
  const db = await readStore();
  const authMethod = String(body.authMethod || "wallet").trim();
  const role = requireText(body.role, "역할");
  const name = requireText(body.name, "이름");
  const email = requireText(body.email, "이메일").toLowerCase();
  const phone = requireText(body.phone, "전화번호");
  const walletAddress = body.walletAddress ? requireWalletAddress(body.walletAddress) : null;
  const googleSub = body.googleSub ? requireText(body.googleSub, "Google 계정 식별자") : null;

  if (!["wallet", "google"].includes(authMethod)) {
    throw new HttpError(400, "지원하지 않는 가입 방식입니다.");
  }

  if (!["advertiser", "student", "admin"].includes(role)) {
    throw new HttpError(400, "회원가입 가능한 역할이 아닙니다.");
  }

  if (authMethod === "wallet" && !walletAddress) {
    throw new HttpError(400, "지갑 기반 회원가입에는 지갑 주소가 필요합니다.");
  }

  if (authMethod === "google" && !googleSub) {
    throw new HttpError(400, "Google 인증 정보가 필요합니다.");
  }

  if (db.users.some((user) => user.email.toLowerCase() === email)) {
    throw new HttpError(409, "이미 사용 중인 이메일입니다.");
  }

  if (
    walletAddress &&
    db.users.some(
      (user) =>
        user.walletAddress &&
        user.walletAddress.toLowerCase() === walletAddress.toLowerCase()
    )
  ) {
    throw new HttpError(409, "이미 다른 계정에 연결된 지갑 주소입니다.");
  }

  if (googleSub && db.users.some((user) => user.googleSub === googleSub)) {
    throw new HttpError(409, "이미 연결된 Google 계정입니다.");
  }

  const timestamp = now();
  const user = {
    id: createId("usr"),
    role,
    status: "active",
    name,
    email,
    phone,
    walletAddress,
    googleSub,
    avatarUrl: String(body.avatarUrl || "").trim(),
    companyName: role === "advertiser" ? requireText(body.companyName, "회사명") : null,
    schoolName: role === "student" ? requireText(body.schoolName, "학교명") : null,
    year: role === "student" ? requireText(body.year, "학년") : null,
    depositBalance: 0,
    availableBalance: 0,
    lockedBalance: 0,
    rewardBalance: 0,
    withdrawableBalance: 0,
    banReason: "",
    bannedAt: null,
    bannedBy: null,
    createdAt: timestamp,
    updatedAt: timestamp
  };

  db.users.push(user);
  await writeStore(db);
  return {
    user: sanitizeUser(user),
    token: authMethod === "google" ? issueUserToken(user) : null
  };
}

async function handleGoogleVerify(body) {
  const db = await readStore();
  const credential = requireText(body.credential, "Google credential");
  let profile;

  try {
    profile = await verifyGoogleIdToken(credential);
  } catch (error) {
    throw new HttpError(401, error.message || "Google 로그인 검증에 실패했습니다.");
  }

  if (!profile.email || !profile.sub) {
    throw new HttpError(401, "Google 프로필 정보가 불완전합니다.");
  }

  let user = db.users.find((entry) => entry.googleSub === profile.sub);

  if (!user && profile.emailVerified) {
    user = db.users.find((entry) => entry.email.toLowerCase() === profile.email);

    if (user && !user.googleSub) {
      user.googleSub = profile.sub;
      user.avatarUrl = profile.picture || user.avatarUrl || "";
      user.updatedAt = now();
      await writeStore(db);
    }
  }

  if (!user) {
    return {
      registrationRequired: true,
      profile: {
        googleSub: profile.sub,
        email: profile.email,
        name: profile.name,
        avatarUrl: profile.picture
      }
    };
  }

  if (user.status === "banned") {
    throw new HttpError(403, user.banReason || "이 계정은 현재 이용이 제한되어 있습니다.");
  }

  return {
    registrationRequired: false,
    token: issueUserToken(user),
    user: sanitizeUser(user)
  };
}

async function handleWalletNonce(body) {
  const db = await readStore();
  const walletAddress = requireWalletAddress(body.walletAddress);
  const timestamp = now();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 5).toISOString();
  const nonce = createNonceValue();
  const message = buildWalletLoginMessage(nonce);

  db.authNonces = db.authNonces.filter(
    (entry) => !entry.usedAt && new Date(entry.expiresAt).getTime() > Date.now()
  );

  db.authNonces.push({
    walletAddress,
    nonce,
    message,
    createdAt: timestamp,
    expiresAt,
    usedAt: null
  });

  await writeStore(db);
  return {
    walletAddress,
    nonce,
    message,
    expiresAt
  };
}

async function handleWalletVerify(body) {
  const db = await readStore();
  const walletAddress = requireWalletAddress(body.walletAddress);
  const nonce = requireText(body.nonce, "nonce");
  const signature = requireText(body.signature, "서명");
  const nonceEntry = db.authNonces.find(
    (entry) =>
      entry.walletAddress === walletAddress &&
      entry.nonce === nonce &&
      !entry.usedAt
  );

  if (!nonceEntry) {
    throw new HttpError(401, "유효한 nonce를 찾을 수 없습니다.");
  }

  if (new Date(nonceEntry.expiresAt).getTime() < Date.now()) {
    throw new HttpError(401, "nonce가 만료되었습니다.");
  }

  let recoveredAddress;

  try {
    recoveredAddress = recoverWalletAddress(nonceEntry.message, signature);
  } catch (error) {
    throw new HttpError(401, "서명 검증에 실패했습니다.");
  }

  if (recoveredAddress !== walletAddress) {
    throw new HttpError(401, "서명한 지갑 주소가 요청한 주소와 다릅니다.");
  }

  const user = db.users.find(
    (entry) =>
      entry.walletAddress &&
      entry.walletAddress.toLowerCase() === walletAddress.toLowerCase()
  );

  if (!user) {
    throw new HttpError(404, "이 지갑 주소로 등록된 계정을 찾을 수 없습니다.");
  }

  if (user.status === "banned") {
    throw new HttpError(403, user.banReason || "이 계정은 현재 이용이 제한되어 있습니다.");
  }

  nonceEntry.usedAt = now();
  await writeStore(db);

  return {
    token: issueUserToken(user),
    user: sanitizeUser(user)
  };
}

async function handleLogin(body) {
  const db = await readStore();
  const email = requireText(body.email, "이메일").toLowerCase();
  const user = db.users.find((item) => item.email.toLowerCase() === email);

  if (!user) {
    throw new HttpError(404, "해당 이메일의 사용자가 없습니다.");
  }

  return sanitizeUser(user);
}

async function handleDeposit(userId, body) {
  const db = await readStore();
  const advertiser = findUser(db, userId, "advertiser");
  const amount = toNumber(body.amount, "예치금");
  const timestamp = now();
  const txHashInput = String(body.txHash || "").trim();

  if (!isBlockchainEnabled()) {
    const txHash = createTxHash();

    advertiser.depositBalance = roundCurrency(advertiser.depositBalance + amount);
    advertiser.availableBalance = roundCurrency(advertiser.availableBalance + amount);
    advertiser.updatedAt = timestamp;

    db.transactions.push(
      createTransactionEntry({
        timestamp,
        userId: advertiser.id,
        type: "deposit",
        direction: "in",
        amount,
        status: "confirmed",
        txHash,
        network: networkLabel(),
        explorerUrl: explorerUrlForTx(txHash),
        note: "광고주 예치금 입금",
        relatedEntityType: "wallet",
        relatedEntityId: null
      })
    );

    await writeStore(db);
    return sanitizeUser(advertiser);
  }

  if (!txHashInput) {
    throw new HttpError(400, "테스트넷 모드에서는 MetaMask 예치 트랜잭션이 필요합니다.");
  }

  const txHash = requireTxHash(txHashInput);
  const existing = db.transactions.find(
    (transaction) => transaction.txHash && transaction.txHash.toLowerCase() === txHash.toLowerCase()
  );

  if (existing) {
    if (existing.type !== "deposit" || existing.userId !== advertiser.id) {
      throw new HttpError(409, "이미 다른 용도로 등록된 트랜잭션입니다.");
    }

    return sanitizeUser(advertiser);
  }

  let txResult;

  try {
    txResult = await lookupUsdtTransfer({
      txHash,
      fromAddress: advertiser.walletAddress,
      toAddress: runtime.wallets.platformPayoutAddress,
      amountUsdt: amount
    });
  } catch (error) {
    throw new HttpError(500, error.message || "예치 트랜잭션 검증에 실패했습니다.");
  }

  const depositTransaction = createTransactionEntry({
    timestamp,
    userId: advertiser.id,
    type: "deposit",
    direction: "in",
    amount,
    status: txResult.status,
    txHash,
    network: txResult.network,
    explorerUrl: txResult.explorerUrl,
    blockNumber: txResult.blockNumber,
    errorMessage: txResult.errorMessage,
    note: "광고주 온체인 예치",
    relatedEntityType: "wallet",
    relatedEntityId: null
  });
  depositTransaction.balanceAppliedAt = null;
  db.transactions.push(depositTransaction);

  if (txResult.status === "confirmed") {
    settleConfirmedDeposit(db, depositTransaction, txResult);
  }

  if (txResult.status === "failed") {
    markFailedDeposit(db, depositTransaction, txResult, "광고주 예치 트랜잭션 검증에 실패했습니다.");
  }

  await writeStore(db);
  return sanitizeUser(advertiser);
}

async function handleCreateCampaign(userId, body) {
  const db = await readStore();
  const advertiser = findUser(db, userId, "advertiser");
  const budgetUsdt = toNumber(body.budgetUsdt, "캠페인 예산");
  const timestamp = now();

  if (advertiser.availableBalance < budgetUsdt) {
    throw new HttpError(400, "가용 잔액이 부족합니다. 먼저 예치금을 충전하세요.");
  }

  const startDate = requireText(body.startDate, "시작일");
  const endDate = requireText(body.endDate, "종료일");

  if (startDate > endDate) {
    throw new HttpError(400, "종료일은 시작일보다 늦어야 합니다.");
  }

  advertiser.availableBalance = Number((advertiser.availableBalance - budgetUsdt).toFixed(2));
  advertiser.lockedBalance = Number((advertiser.lockedBalance + budgetUsdt).toFixed(2));
  advertiser.updatedAt = timestamp;

  const campaign = {
    id: createId("camp"),
    advertiserId: advertiser.id,
    title: requireText(body.title, "캠페인 제목"),
    description: requireText(body.description, "캠페인 설명"),
    startDate: new Date(startDate).toISOString(),
    endDate: new Date(endDate).toISOString(),
    budgetUsdt,
    reservedBudgetUsdt: 0,
    spentUsdt: 0,
    status: "active",
    createdAt: timestamp,
    updatedAt: timestamp
  };

  db.campaigns.push(campaign);
  await writeStore(db);
  return campaign;
}

async function handleCreateMission(userId, campaignId, body) {
  const db = await readStore();
  const advertiser = findUser(db, userId, "advertiser");
  const campaign = findCampaign(db, campaignId);

  if (campaign.advertiserId !== advertiser.id) {
    throw new HttpError(403, "본인 캠페인에만 미션을 추가할 수 있습니다.");
  }

  const rewardUsdt = toNumber(body.rewardUsdt, "보상 금액");
  const maxParticipants = Math.floor(toNumber(body.maxParticipants, "최대 인원"));
  const reservedBudgetUsdt = Number((rewardUsdt * maxParticipants).toFixed(2));

  if (campaign.reservedBudgetUsdt + reservedBudgetUsdt > campaign.budgetUsdt) {
    throw new HttpError(400, "캠페인 예산을 초과하는 미션입니다.");
  }

  const timestamp = now();
  campaign.reservedBudgetUsdt = Number(
    (campaign.reservedBudgetUsdt + reservedBudgetUsdt).toFixed(2)
  );
  campaign.updatedAt = timestamp;

  const mission = {
    id: createId("mission"),
    campaignId: campaign.id,
    advertiserId: advertiser.id,
    title: requireText(body.title, "미션 제목"),
    description: requireText(body.description, "미션 설명"),
    rewardUsdt,
    submissionType: requireText(body.submissionType || "mixed", "제출 형식"),
    maxParticipants,
    currentParticipants: 0,
    reservedBudgetUsdt,
    status: "active",
    createdAt: timestamp,
    updatedAt: timestamp
  };

  db.missions.push(mission);
  await writeStore(db);
  return mission;
}

async function handleJoinMission(missionId, body) {
  const db = await readStore();
  const mission = findMission(db, missionId);
  const student = findUser(db, body.studentId, "student");

  if (mission.status !== "active") {
    throw new HttpError(400, "현재 참여할 수 없는 미션입니다.");
  }

  if (mission.currentParticipants >= mission.maxParticipants) {
    throw new HttpError(400, "모집이 마감된 미션입니다.");
  }

  if (
    db.participations.some(
      (participation) =>
        participation.missionId === mission.id && participation.studentId === student.id
    )
  ) {
    throw new HttpError(409, "이미 참여한 미션입니다.");
  }

  const timestamp = now();
  mission.currentParticipants += 1;
  mission.updatedAt = timestamp;

  const participation = {
    id: createId("part"),
    missionId: mission.id,
    studentId: student.id,
    status: "joined",
    proofText: "",
    proofUrl: "",
    reviewNote: "",
    joinedAt: timestamp,
    submittedAt: null,
    approvedAt: null,
    paidAt: null,
    rejectedAt: null,
    rejectionReason: "",
    rewardTxHash: "",
    createdAt: timestamp,
    updatedAt: timestamp
  };

  db.participations.push(participation);
  await writeStore(db);
  return participation;
}

async function handleSubmitProof(participationId, body) {
  const db = await readStore();
  const participation = findParticipation(db, participationId);
  const student = findUser(db, body.studentId, "student");

  if (participation.studentId !== student.id) {
    throw new HttpError(403, "본인 참여 내역만 제출할 수 있습니다.");
  }

  if (participation.status !== "joined") {
    throw new HttpError(400, "제출 가능한 상태가 아닙니다.");
  }

  const proofText = String(body.proofText || "").trim();
  const proofUrl = String(body.proofUrl || "").trim();

  if (!proofText && !proofUrl) {
    throw new HttpError(400, "텍스트 또는 URL 중 하나 이상 제출해야 합니다.");
  }

  const timestamp = now();
  participation.status = "submitted";
  participation.proofText = proofText;
  participation.proofUrl = proofUrl;
  participation.submittedAt = timestamp;
  participation.updatedAt = timestamp;

  await writeStore(db);
  return participation;
}

async function handleApproveSubmission(participationId, body) {
  const db = await readStore();
  const advertiser = findUser(db, body.advertiserId, "advertiser");
  const participation = findParticipation(db, participationId);
  const mission = findMission(db, participation.missionId);

  if (mission.advertiserId !== advertiser.id) {
    throw new HttpError(403, "본인 미션의 제출 건만 승인할 수 있습니다.");
  }

  if (participation.status !== "submitted") {
    throw new HttpError(400, "승인 가능한 제출 건이 아닙니다.");
  }

  settlePlatformReward(
    db,
    participation,
    String(body.reviewNote || "").trim() || "광고주 검수 통과"
  );

  await writeStore(db);
  return participation;
}

async function handleRejectSubmission(participationId, body) {
  const db = await readStore();
  const advertiser = findUser(db, body.advertiserId, "advertiser");
  const participation = findParticipation(db, participationId);
  const mission = findMission(db, participation.missionId);

  if (mission.advertiserId !== advertiser.id) {
    throw new HttpError(403, "본인 미션의 제출 건만 반려할 수 있습니다.");
  }

  if (participation.status !== "submitted") {
    throw new HttpError(400, "반려 가능한 제출 건이 아닙니다.");
  }

  const timestamp = now();
  participation.status = "rejected";
  participation.rejectionReason = requireText(body.reason, "반려 사유");
  participation.reviewNote = participation.rejectionReason;
  participation.rejectedAt = timestamp;
  participation.updatedAt = timestamp;

  await writeStore(db);
  return participation;
}

async function handleSendPayout(participationId, body) {
  const db = await readStore();
  findUser(db, body.adminId, "admin");
  const participation = findParticipation(db, participationId);

  if (participation.status !== "approved") {
    throw new HttpError(400, "지급 가능한 상태가 아닙니다.");
  }

  const mission = findMission(db, participation.missionId);
  const advertiser = findUser(db, mission.advertiserId, "advertiser");
  const student = findUser(db, participation.studentId, "student");
  const rewardUsdt = mission.rewardUsdt;

  if (advertiser.lockedBalance < rewardUsdt) {
    throw new HttpError(400, "광고주 예치금이 부족합니다.");
  }

  const timestamp = now();
  advertiser.lockedBalance = roundCurrency(advertiser.lockedBalance - rewardUsdt);
  advertiser.depositBalance = roundCurrency(advertiser.depositBalance - rewardUsdt);
  advertiser.updatedAt = timestamp;

  student.rewardBalance = roundCurrency(student.rewardBalance + rewardUsdt);
  student.withdrawableBalance = roundCurrency(student.withdrawableBalance + rewardUsdt);
  student.updatedAt = timestamp;

  const campaign = findCampaign(db, mission.campaignId);
  campaign.spentUsdt = roundCurrency(campaign.spentUsdt + rewardUsdt);
  campaign.updatedAt = timestamp;

  participation.status = "paid";
  participation.rewardTxHash = "";
  participation.paidAt = timestamp;
  participation.updatedAt = timestamp;
  participation.reviewNote = appendNote(
    participation.reviewNote,
    "플랫폼 정산이 완료되어 학생 출금 가능 잔액에 반영되었습니다."
  );

  db.transactions.push(
    createTransactionEntry({
      timestamp,
      userId: advertiser.id,
      type: "reward",
      direction: "out",
      amount: rewardUsdt,
      status: "confirmed",
      txHash: "",
      network: "Platform ledger",
      explorerUrl: "",
      blockNumber: null,
      errorMessage: "",
      note: `${mission.title} 보상 정산`,
      relatedEntityType: "participation",
      relatedEntityId: participation.id
    }),
    createTransactionEntry({
      timestamp,
      userId: student.id,
      type: "reward",
      direction: "in",
      amount: rewardUsdt,
      status: "confirmed",
      txHash: "",
      network: "Platform ledger",
      explorerUrl: "",
      blockNumber: null,
      errorMessage: "",
      note: `${mission.title} 보상 적립`,
      relatedEntityType: "participation",
      relatedEntityId: participation.id
    })
  );

  await writeStore(db);
  return participation;
}

async function handleCreateWithdrawal(body) {
  const db = await readStore();
  const student = findUser(db, body.studentId, "student");
  const amount = toNumber(body.amountUsdt, "출금 금액");
  const walletAddress = requireWalletAddress(body.walletAddress);
  const pendingRequested = sum(
    db.withdrawals.filter(
      (withdrawal) =>
        withdrawal.studentId === student.id &&
        withdrawal.status === "processing"
    ),
    (withdrawal) => withdrawal.amountUsdt
  );

  if (student.withdrawableBalance - pendingRequested < amount) {
    throw new HttpError(400, "출금 가능한 잔액이 부족합니다.");
  }

  const timestamp = now();
  const withdrawal = {
    id: createId("wd"),
    studentId: student.id,
    amountUsdt: amount,
    walletAddress,
    status: "processing",
    txHash: "",
    note: "",
    createdAt: timestamp,
    updatedAt: timestamp
  };

  db.withdrawals.push(withdrawal);
  let txResult;

  try {
    txResult = await sendUsdt({
      toAddress: withdrawal.walletAddress,
      amountUsdt: withdrawal.amountUsdt
    });
  } catch (error) {
    txResult = {
      status: "failed",
      txHash: "",
      network: networkLabel(),
      explorerUrl: "",
      blockNumber: null,
      errorMessage: error.message || "출금 트랜잭션 전송에 실패했습니다."
    };
  }

  db.transactions.push(
    createTransactionEntry({
      timestamp,
      userId: student.id,
      type: "withdraw",
      direction: "out",
      amount: withdrawal.amountUsdt,
      status: txResult.status,
      txHash: txResult.txHash,
      network: txResult.network,
      explorerUrl: txResult.explorerUrl,
      blockNumber: txResult.blockNumber,
      errorMessage: txResult.errorMessage,
      note: "학생 지갑으로 자동 출금 전송",
      relatedEntityType: "withdrawal",
      relatedEntityId: withdrawal.id
    })
  );

  if (txResult.status === "confirmed") {
    settleConfirmedWithdrawal(db, withdrawal, txResult);
  }

  if (txResult.status === "pending") {
    markPendingWithdrawal(withdrawal, txResult);
  }

  if (txResult.status === "failed") {
    markFailedWithdrawal(db, withdrawal, txResult, "자동 출금 전송 트랜잭션이 실패했습니다.");
  }

  await writeStore(db);
  return withdrawal;
}

async function handleSetUserBan(userId, body) {
  const db = await readStore();
  const admin = findUser(db, body.adminId, "admin");
  const target = findUser(db, userId);

  if (target.role === "admin") {
    throw new HttpError(400, "관리자 계정은 벤할 수 없습니다.");
  }

  const timestamp = now();

  if (target.status === "banned") {
    return sanitizeUser(target);
  }

  target.status = "banned";
  target.banReason = String(body.reason || "").trim() || "운영 정책 위반으로 이용이 제한되었습니다.";
  target.bannedAt = timestamp;
  target.bannedBy = admin.id;
  target.updatedAt = timestamp;

  await writeStore(db);
  return sanitizeUser(target);
}

async function handleClearUserBan(userId, body) {
  const db = await readStore();
  findUser(db, body.adminId, "admin");
  const target = findUser(db, userId);

  if (target.role === "admin") {
    throw new HttpError(400, "관리자 계정은 해제 대상이 아닙니다.");
  }

  if (target.status !== "banned") {
    return sanitizeUser(target);
  }

  target.status = "active";
  target.banReason = "";
  target.bannedAt = null;
  target.bannedBy = null;
  target.updatedAt = now();

  await writeStore(db);
  return sanitizeUser(target);
}

async function handleSendWithdrawal(withdrawalId, body) {
  const db = await readStore();
  findUser(db, body.adminId, "admin");
  const withdrawal = findWithdrawal(db, withdrawalId);
  const student = findUser(db, withdrawal.studentId, "student");

  if (withdrawal.status !== "requested") {
    throw new HttpError(400, "이미 처리된 출금 요청입니다.");
  }

  if (student.withdrawableBalance < withdrawal.amountUsdt) {
    throw new HttpError(400, "학생 출금 가능 잔액이 부족합니다.");
  }

  const timestamp = now();
  let txResult;

  try {
    txResult = await sendUsdt({
      toAddress: withdrawal.walletAddress,
      amountUsdt: withdrawal.amountUsdt
    });
  } catch (error) {
    throw new HttpError(500, error.message || "출금 트랜잭션 전송에 실패했습니다.");
  }

  db.transactions.push(
    createTransactionEntry({
      timestamp,
      userId: student.id,
      type: "withdraw",
      direction: "out",
      amount: withdrawal.amountUsdt,
      status: txResult.status,
      txHash: txResult.txHash,
      network: txResult.network,
      explorerUrl: txResult.explorerUrl,
      blockNumber: txResult.blockNumber,
      errorMessage: txResult.errorMessage,
      note: "학생 지갑으로 출금 전송",
      relatedEntityType: "withdrawal",
      relatedEntityId: withdrawal.id
    })
  );

  if (txResult.status === "confirmed") {
    settleConfirmedWithdrawal(db, withdrawal, txResult);
  }

  if (txResult.status === "pending") {
    markPendingWithdrawal(withdrawal, txResult);
  }

  if (txResult.status === "failed") {
    markFailedWithdrawal(db, withdrawal, txResult, "출금 전송 트랜잭션이 실패했습니다.");
  }

  await writeStore(db);
  return withdrawal;
}

async function routeApi(req, res, pathname) {
  if (req.method === "GET" && pathname === "/api/health") {
    success(res, { status: "ok", timestamp: now() });
    return;
  }

  if (req.method === "GET" && pathname === "/api/state") {
    try {
      await syncPendingBlockchainState();
    } catch (error) {
      console.error("Pending transaction sync failed:", error.message);
    }

    const db = await readStore();
    success(res, buildSnapshot(db));
    return;
  }

  if (req.method === "POST" && pathname === "/api/auth/register") {
    success(res, await handleRegister(await parseBody(req)));
    return;
  }

  if (req.method === "POST" && pathname === "/api/auth/wallet/nonce") {
    success(res, await handleWalletNonce(await parseBody(req)));
    return;
  }

  if (req.method === "POST" && pathname === "/api/auth/wallet/verify") {
    success(res, await handleWalletVerify(await parseBody(req)));
    return;
  }

  if (req.method === "POST" && pathname === "/api/auth/google/verify") {
    success(res, await handleGoogleVerify(await parseBody(req)));
    return;
  }

  if (req.method === "GET" && pathname === "/api/auth/me") {
    const { user } = await requireAuthUser(req);
    success(res, sanitizeUser(user));
    return;
  }

  if (req.method === "POST" && pathname === "/api/auth/login") {
    success(res, await handleLogin(await parseBody(req)));
    return;
  }

  if (req.method === "POST" && pathname === "/api/admin/transactions/sync") {
    await requireAuthUser(req, "admin");
    await parseBody(req);
    const updated = await syncPendingBlockchainState(true);
    const db = await readStore();
    success(res, {
      updated,
      snapshot: buildSnapshot(db)
    });
    return;
  }

  const depositMatch = pathname.match(/^\/api\/advertiser\/([^/]+)\/deposits$/);
  if (req.method === "POST" && depositMatch) {
    const { user } = await requireAuthUser(req, "advertiser");

    if (user.id !== depositMatch[1]) {
      throw new HttpError(403, "본인 광고주 계정만 사용할 수 있습니다.");
    }

    success(res, await handleDeposit(depositMatch[1], await parseBody(req)));
    return;
  }

  const campaignCreateMatch = pathname.match(/^\/api\/advertiser\/([^/]+)\/campaigns$/);
  if (req.method === "POST" && campaignCreateMatch) {
    const { user } = await requireAuthUser(req, "advertiser");

    if (user.id !== campaignCreateMatch[1]) {
      throw new HttpError(403, "본인 광고주 계정만 사용할 수 있습니다.");
    }

    success(res, await handleCreateCampaign(campaignCreateMatch[1], await parseBody(req)));
    return;
  }

  const missionCreateMatch = pathname.match(
    /^\/api\/advertiser\/([^/]+)\/campaigns\/([^/]+)\/missions$/
  );
  if (req.method === "POST" && missionCreateMatch) {
    const { user } = await requireAuthUser(req, "advertiser");

    if (user.id !== missionCreateMatch[1]) {
      throw new HttpError(403, "본인 광고주 계정만 사용할 수 있습니다.");
    }

    success(
      res,
      await handleCreateMission(missionCreateMatch[1], missionCreateMatch[2], await parseBody(req))
    );
    return;
  }

  const joinMatch = pathname.match(/^\/api\/missions\/([^/]+)\/join$/);
  if (req.method === "POST" && joinMatch) {
    const { user } = await requireAuthUser(req, "student");
    const body = await parseBody(req);

    success(
      res,
      await handleJoinMission(joinMatch[1], {
        ...body,
        studentId: user.id
      })
    );
    return;
  }

  const submitMatch = pathname.match(/^\/api\/participations\/([^/]+)\/submit$/);
  if (req.method === "POST" && submitMatch) {
    const { user } = await requireAuthUser(req, "student");
    const body = await parseBody(req);

    success(
      res,
      await handleSubmitProof(submitMatch[1], {
        ...body,
        studentId: user.id
      })
    );
    return;
  }

  const approveMatch = pathname.match(
    /^\/api\/advertiser\/([^/]+)\/submissions\/([^/]+)\/approve$/
  );
  if (req.method === "POST" && approveMatch) {
    const { user } = await requireAuthUser(req, "advertiser");

    if (user.id !== approveMatch[1]) {
      throw new HttpError(403, "본인 광고주 계정만 사용할 수 있습니다.");
    }

    success(
      res,
      await handleApproveSubmission(approveMatch[2], {
        ...(await parseBody(req)),
        advertiserId: user.id
      })
    );
    return;
  }

  const rejectMatch = pathname.match(
    /^\/api\/advertiser\/([^/]+)\/submissions\/([^/]+)\/reject$/
  );
  if (req.method === "POST" && rejectMatch) {
    const { user } = await requireAuthUser(req, "advertiser");

    if (user.id !== rejectMatch[1]) {
      throw new HttpError(403, "본인 광고주 계정만 사용할 수 있습니다.");
    }

    success(
      res,
      await handleRejectSubmission(rejectMatch[2], {
        ...(await parseBody(req)),
        advertiserId: user.id
      })
    );
    return;
  }

  if (req.method === "POST" && pathname === "/api/student/withdrawals") {
    const { user } = await requireAuthUser(req, "student");
    const body = await parseBody(req);

    success(
      res,
      await handleCreateWithdrawal({
        ...body,
        studentId: user.id
      })
    );
    return;
  }

  const banMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/ban$/);
  if (req.method === "POST" && banMatch) {
    const { user } = await requireAuthUser(req, "admin");
    const body = await parseBody(req);

    success(
      res,
      await handleSetUserBan(banMatch[1], {
        ...body,
        adminId: user.id
      })
    );
    return;
  }

  const unbanMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/unban$/);
  if (req.method === "POST" && unbanMatch) {
    const { user } = await requireAuthUser(req, "admin");
    await parseBody(req);

    success(
      res,
      await handleClearUserBan(unbanMatch[1], {
        adminId: user.id
      })
    );
    return;
  }

  if (req.method === "POST" && pathname === "/api/admin/reset-demo") {
    await requireAuthUser(req, "admin");
    await parseBody(req);
    await resetStore();
    const db = await readStore();
    success(res, buildSnapshot(db));
    return;
  }

  throw new HttpError(404, "API 경로를 찾을 수 없습니다.");
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (url.pathname.startsWith("/api/")) {
      await routeApi(req, res, url.pathname);
      return;
    }

    await serveStatic(res, url.pathname);
  } catch (error) {
    failure(res, error);
  }
});

server.listen(port, host, () => {
  console.log(`Campus Reward Chain MVP is running at http://${host}:${port}`);
});
