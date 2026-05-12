export {};

declare global {
  type EIP6963ProviderInfo = {
    uuid: string;
    name: string;
    icon: string;
    rdns: string;
  };

  type EIP6963ProviderDetail = {
    info: EIP6963ProviderInfo;
    provider: EthereumProvider;
  };

  type EIP6963AnnounceProviderEvent = CustomEvent<EIP6963ProviderDetail>;

  type GoogleCredentialResponse = {
    credential: string;
  };

  interface GoogleIdentity {
    initialize(input: {
      client_id: string;
      callback: (response: GoogleCredentialResponse) => void;
    }): void;
    renderButton(
      element: HTMLElement,
      options: {
        theme?: string;
        size?: string;
        shape?: string;
        text?: string;
        width?: number;
        locale?: string;
      }
    ): void;
  }

  type GoogleTokenResponse = {
    access_token?: string;
    error?: string;
    error_description?: string;
    expires_in?: number;
    prompt?: string;
    scope?: string;
    token_type?: string;
  };

  type GoogleTokenClient = {
    requestAccessToken: (overrideConfig?: {
      prompt?: string;
      scope?: string;
    }) => void;
  };

  interface GoogleOAuth2 {
    initTokenClient(input: {
      client_id: string;
      scope: string;
      callback: (response: GoogleTokenResponse) => void;
      error_callback?: (error: { type?: string }) => void;
    }): GoogleTokenClient;
  }

  interface Window {
    google?: {
      accounts: {
        id: GoogleIdentity;
        oauth2: GoogleOAuth2;
      };
    };
    ethereum?: EthereumProvider;
  }

  interface WindowEventMap {
    "eip6963:announceProvider": EIP6963AnnounceProviderEvent;
  }

  interface EthereumProvider {
    isMetaMask?: boolean;
    isOkxWallet?: boolean;
    isOKExWallet?: boolean;
    isBraveWallet?: boolean;
    isCoinbaseWallet?: boolean;
    _metamask?: unknown;
    providers?: EthereumProvider[];
    on?(eventName: string, listener: (...args: unknown[]) => void): void;
    request(args: { method: string; params?: unknown[] | Record<string, unknown>[] }): Promise<unknown>;
  }
}
