type EthereumEventMap = {
  accountsChanged: (accounts: string[]) => void;
  chainChanged: (chainId: string) => void;
};

interface EthereumProvider {
  request: <T = unknown>(args: { method: string; params?: unknown[] }) => Promise<T>;
  on<K extends keyof EthereumEventMap>(event: K, callback: EthereumEventMap[K]): void;
  removeListener<K extends keyof EthereumEventMap>(event: K, callback: EthereumEventMap[K]): void;
  isMetaMask?: boolean;
}

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

export {};
