import { useCallback, useEffect, useState } from "react";
import { BrowserProvider, formatEther } from "ethers";
import { shortenAddress, isMetaMaskInstalled } from '../utils'

const SEPOLIA_CHAIN_ID = "0xaa36a7"; // 11155111 in hex

type ConnectionStatus = "not-connected" | "connecting" | "connected" | "error";

interface WalletState {
  status: ConnectionStatus;
  address: string | null;
  balance: string | null;
  chainId: string | null;
  networkName: string | null;
  error: string | null;
}

const initialState: WalletState = {
  status: "not-connected",
  address: null,
  balance: null,
  chainId: null,
  networkName: null,
  error: null,
};

const Welcome = () => {
  const [wallet, setWallet] = useState<WalletState>(initialState);
  const [isWrongNetwork, setIsWrongNetwork] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [hasMetaMask, setHasMetaMask] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    setHasMetaMask(isMetaMaskInstalled());
  }, []);

  const checkNetwork = useCallback(async (): Promise<boolean> => {
    if (!isMetaMaskInstalled()) return false;
    
    try {
      const chainId = await window.ethereum!.request({ method: "eth_chainId" });
      const isSepolia = chainId === SEPOLIA_CHAIN_ID;
      setIsWrongNetwork(!isSepolia);
      return isSepolia;
    } catch {
      return false;
    }
  }, []);

  // Get ETH balance
  const getBalance = useCallback(async (address: string): Promise<string | null> => {
    if (!isMetaMaskInstalled()) return null;
    
    try {
      const provider = new BrowserProvider(window.ethereum!);
      const balance = await provider.getBalance(address);
      return formatEther(balance);
    } catch {
      return null;
    }
  }, []);

  // Get network name from chain ID
  const getNetworkName = (chainId: string): string => {
    const networks: Record<string, string> = {
      "0x1": "Ethereum Mainnet",
      "0xaa36a7": "Sepolia",
      "0x89": "Polygon",
      "0xa4b1": "Arbitrum",
      "0x2105": "Base",
      "0xa": "Optimism",
      "0x38": "BNB Chain",
    };
    return networks[chainId] || `Unknown (${chainId})`;
  };

  // Connect to MetaMask (connects to any network)
  const connectToMetaMask = useCallback(async () => {
    if (!isMetaMaskInstalled()) {
      setWallet({
        ...initialState,
        status: "error",
        error: "MetaMask is not installed. Please install MetaMask to continue.",
      });
      return;
    }

    setWallet((prev) => ({ ...prev, status: "connecting", error: null }));

    try {
      // Request accounts first (connect to whatever network user is on)
      const accounts = await window.ethereum!.request<string[]>({
        method: "eth_requestAccounts",
      });

      if (!accounts || accounts.length === 0) {
        throw new Error("No accounts found");
      }

      const address = accounts[0];
      const chainId = await window.ethereum!.request<string>({ method: "eth_chainId" });
      const isSepolia = chainId === SEPOLIA_CHAIN_ID;
      const balance = await getBalance(address);
      const networkName = getNetworkName(chainId);

      setWallet({
        status: "connected",
        address,
        balance,
        chainId,
        networkName,
        error: null,
      });
      setIsWrongNetwork(!isSepolia);
    } catch (error: unknown) {
      let errorMessage = "Failed to connect to MetaMask";
      
      if (error instanceof Error) {
        // User rejected the connection
        if (error.message.includes("User rejected") || (error as { code?: number }).code === 4001) {
          errorMessage = "Connection rejected. Please approve the connection request.";
        } else {
          errorMessage = error.message;
        }
      }

      setWallet({
        ...initialState,
        status: "error",
        error: errorMessage,
      });
    }
  }, [getBalance]);

  // Prompt user to switch to Sepolia, if connected by some other network
  const switchToSepolia = useCallback(async () => {
    if (!isMetaMaskInstalled()) return;

    try {
      await window.ethereum!.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: SEPOLIA_CHAIN_ID }],
      });
      setIsWrongNetwork(false);
      await connectToMetaMask();
    } catch (error: unknown) {
      setWallet((prev) => ({
        ...prev,
        status: "error",
        error: "Failed to switch to Sepolia",
      }));
    }
  }, [connectToMetaMask]);

  // Disconnect wallet (reset state)
  const disconnect = useCallback(() => {
    setWallet(initialState);
    setIsWrongNetwork(false);
  }, []);

  // Listen for wallet changes
  useEffect(() => {
    if (!isMetaMaskInstalled()) return;

    const handleAccountsChanged = async (accounts: string[]) => {
      if (accounts.length === 0) {
        setWallet(initialState);
      } else if (wallet.status === "connected") {
        const newAddress = accounts[0];
        const balance = await getBalance(newAddress);
        setWallet((prev) => ({
          ...prev,
          address: newAddress,
          balance,
        }));
      }
    };

    const handleChainChanged = async (chainId: string) => {
      const isSepolia = chainId === SEPOLIA_CHAIN_ID;
      setIsWrongNetwork(!isSepolia);

      // Keep connected but update network info
      if (wallet.address) {
        const balance = await getBalance(wallet.address);
        const networks: Record<string, string> = {
          "0x1": "Ethereum Mainnet",
          "0xaa36a7": "Sepolia",
          "0x89": "Polygon",
          "0xa4b1": "Arbitrum",
          "0x2105": "Base",
          "0xa": "Optimism",
          "0x38": "BNB Chain",
        };
        const networkName = networks[chainId] || `Unknown (${chainId})`;
        
        setWallet((prev) => ({
          ...prev,
          chainId,
          networkName,
          balance,
          status: "connected",
          error: null,
        }));
      }
    };

    window.ethereum!.on("accountsChanged", handleAccountsChanged);
    window.ethereum!.on("chainChanged", handleChainChanged);

    checkNetwork();

    return () => {
      window.ethereum!.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum!.removeListener("chainChanged", handleChainChanged);
    };
  }, [wallet.status, wallet.address, getBalance, checkNetwork]);

  if (!isMounted) {
    return (
      <main className="flex items-center justify-center min-h-screen p-4">
        <div className="w-full max-w-md">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 space-y-4">
            <h1 className="text-2xl font-bold text-center text-gray-800 dark:text-white">
              Wallet Connection
            </h1>
            <div className="flex justify-center py-8">
              <svg
                className="animate-spin h-8 w-8 text-blue-500"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
            </div>
            <p className="text-gray-500 text-center text-sm">Loading...</p>
          </div>
        </div>
      </main>
    );
  }

  // Render wallet not installed (only after mount)
  if (!hasMetaMask) {
    return (
      <main className="flex items-center justify-center min-h-screen p-4">
        <div className="w-full max-w-md text-center">
          <div className="bg-yellow-100 border border-yellow-400 text-yellow-800 px-4 py-3 rounded-lg">
            <p className="font-bold text-lg mb-2">MetaMask Not Found</p>
            <p className="text-sm">
              Please install MetaMask to use this application.
            </p>
            <a
              href="https://metamask.io/download/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block mt-3 bg-yellow-500 hover:bg-yellow-600 text-white font-bold py-2 px-4 rounded transition-colors"
            >
              Install MetaMask
            </a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex items-center justify-center min-h-screen p-4">
      <div className="w-full max-w-md">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 space-y-4">
          <h1 className="text-2xl font-bold text-center text-gray-800 dark:text-white">
            Wallet Connection
          </h1>

          {/* Error Message */}
          {wallet.error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg text-sm break-words">
              {wallet.error}
            </div>
          )}

          {/* Connected State */}
          {wallet.status === "connected" && wallet.address && (
            <div className="space-y-3">
              {/* Wrong Network Warning - shown when connected but not on Sepolia */}
              {isWrongNetwork ? (
                <div className="bg-orange-100 border border-orange-400 text-orange-700 px-4 py-3 rounded-lg">
                  <p className="font-bold">⚠️ Not on Sepolia</p>
                  <p className="text-sm mb-2">
                    You're connected to {wallet.networkName}. This app requires Sepolia.
                  </p>
                  <button
                    onClick={switchToSepolia}
                    className="bg-orange-500 hover:bg-orange-600 text-white font-bold py-2 px-4 rounded transition-colors text-sm"
                  >
                    Switch to Sepolia
                  </button>
                </div>
              ) : (
                <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded-lg">
                  <p className="font-bold">✓ Connected to Sepolia</p>
                </div>
              )}

              <div className="bg-gray-100 dark:bg-gray-700 rounded-lg p-4 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-gray-600 dark:text-gray-300 text-sm">
                    Address:
                  </span>
                  <span className="font-mono text-sm text-gray-800 dark:text-white">
                    {shortenAddress(wallet.address)}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-gray-600 dark:text-gray-300 text-sm">
                    Network:
                  </span>
                  <span className={`font-semibold text-sm ${isWrongNetwork ? 'text-orange-600' : 'text-gray-800 dark:text-white'}`}>
                    {wallet.networkName}
                  </span>
                </div>

                {wallet.balance && (
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600 dark:text-gray-300 text-sm">
                      Balance:
                    </span>
                    <span className="font-semibold text-sm text-gray-800 dark:text-white">
                      {parseFloat(wallet.balance).toFixed(4)} ETH
                    </span>
                  </div>
                )}
              </div>

              <button
                onClick={disconnect}
                className="w-full bg-red-500 hover:bg-red-600 text-white font-bold py-3 px-4 rounded-lg transition-colors"
              >
                Disconnect
              </button>
            </div>
          )}

          {/* Not Connected / Connecting State */}
          {wallet.status !== "connected" && (
            <div className="space-y-3">
              {wallet.status === "not-connected" && !wallet.error && (
                <p className="text-gray-600 dark:text-gray-300 text-center text-sm">
                  Connect your wallet to get started
                </p>
              )}

              <button
                onClick={connectToMetaMask}
                disabled={wallet.status === "connecting"}
                className={`w-full font-bold py-3 px-4 rounded-lg transition-colors ${
                  wallet.status === "connecting"
                    ? "bg-gray-400 cursor-not-allowed"
                    : "bg-blue-500 hover:bg-blue-600"
                } text-white`}
              >
                {wallet.status === "connecting" ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg
                      className="animate-spin h-5 w-5"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    Connecting...
                  </span>
                ) : wallet.error ? (
                  "Try Again"
                ) : (
                  "Connect Wallet"
                )}
              </button>
            </div>
          )}
        </div>

        {/* Status indicator */}
        <div className="mt-4 text-center">
          <span
            className={`inline-flex items-center gap-2 text-sm ${
              wallet.status === "connected"
                ? "text-green-600"
                : wallet.status === "connecting"
                ? "text-yellow-600"
                : wallet.status === "error"
                ? "text-red-600"
                : "text-gray-500"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                wallet.status === "connected"
                  ? "bg-green-500"
                  : wallet.status === "connecting"
                  ? "bg-yellow-500 animate-pulse"
                  : wallet.status === "error"
                  ? "bg-red-500"
                  : "bg-gray-400"
              }`}
            />
            {wallet.status === "connected"
              ? "Connected"
              : wallet.status === "connecting"
              ? "Connecting..."
              : wallet.status === "error"
              ? "Error"
              : "Not Connected"}
          </span>
        </div>
      </div>
    </main>
  );
};

export default Welcome;
