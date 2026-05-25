import type { CapacitorConfig } from "@capacitor/cli";

const liveServerUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: "com.devchanpark.campusrewardchain",
  appName: "K-AD",
  webDir: "dist",
  ios: {
    scheme: "KAD"
  },
  ...(liveServerUrl
    ? {
        server: {
          url: liveServerUrl,
          cleartext: liveServerUrl.startsWith("http://")
        }
      }
    : {})
};

export default config;
