/// <reference types="vite/client" />

declare module "*.svg" {
  const src: string;
  export default src;
}

interface ImportMetaEnv {
  readonly VITE_ETHEREUM_RPC_URL?: string;
  readonly VITE_GOOGLE_IOS_CLIENT_ID?: string;
  readonly VITE_GOOGLE_IOS_URL_SCHEME?: string;
  readonly VITE_SEPOLIA_RPC_URL?: string;
}
