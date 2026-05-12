const storedAuthToken = window.sessionStorage.getItem("crc-auth-token");
const storedUserId = storedAuthToken ? window.sessionStorage.getItem("crc-user-id") : null;

if (!storedAuthToken) {
  window.sessionStorage.removeItem("crc-user-id");
}

const hasMetaMaskProvider =
  typeof window !== "undefined" &&
  Boolean(
    (window.ethereum?.isMetaMask &&
      !window.ethereum?.isOkxWallet &&
      !window.ethereum?.isOKExWallet &&
      !window.ethereum?.isBraveWallet &&
      !window.ethereum?.isCoinbaseWallet) ||
      window.ethereum?.providers?.some(
        (provider) =>
          provider?.isMetaMask &&
          !provider?.isOkxWallet &&
          !provider?.isOKExWallet &&
          !provider?.isBraveWallet &&
          !provider?.isCoinbaseWallet
      )
  );

export const state = {
  snapshot: null,
  currentUserId: storedUserId,
  authToken: storedAuthToken,
  flash: null,
  loading: true,
  walletAddress: null,
  walletAvailable: hasMetaMaskProvider,
  authView: "login",
  registerMethod: "wallet",
  pendingGoogleProfile: null
};

export function setFlash(type, message) {
  state.flash = { type, message };
}

export function currentUser() {
  return state.snapshot?.users.find((user) => user.id === state.currentUserId) || null;
}

export function userById(userId) {
  return state.snapshot?.users.find((user) => user.id === userId) || null;
}

export function saveCurrentUser(userId) {
  state.currentUserId = userId;

  if (userId) {
    window.sessionStorage.setItem("crc-user-id", userId);
  } else {
    window.sessionStorage.removeItem("crc-user-id");
  }
}

export function saveAuthToken(token) {
  state.authToken = token;

  if (token) {
    window.sessionStorage.setItem("crc-auth-token", token);
  } else {
    window.sessionStorage.removeItem("crc-auth-token");
  }
}

export function clearSession() {
  saveCurrentUser(null);
  saveAuthToken(null);
}

export function clearWalletConnection() {
  clearSession();
  setWalletAddress(null);
}

export function setWalletAddress(walletAddress) {
  state.walletAddress = walletAddress;
}

export function setAuthView(view) {
  state.authView = view === "register" ? "register" : "login";
}

export function setRegisterMethod(method) {
  state.registerMethod = method === "google" ? "google" : "wallet";
}

export function setPendingGoogleProfile(profile) {
  state.pendingGoogleProfile = profile || null;
}

export function missionParticipation(studentId, missionId) {
  return (
    state.snapshot.participations.find(
      (participation) =>
        participation.studentId === studentId && participation.missionId === missionId
    ) || null
  );
}
