export interface CryptoPreset {
  ticker: string;
  name: string;
  coingeckoId: string;
}

export const CRYPTO_PRESETS: readonly CryptoPreset[] = [
  { ticker: "BTC", name: "Bitcoin", coingeckoId: "bitcoin" },
  { ticker: "ETH", name: "Ethereum", coingeckoId: "ethereum" },
  { ticker: "SOL", name: "Solana", coingeckoId: "solana" },
  { ticker: "BNB", name: "BNB", coingeckoId: "binancecoin" },
  { ticker: "XRP", name: "XRP", coingeckoId: "ripple" },
  { ticker: "DOGE", name: "Dogecoin", coingeckoId: "dogecoin" },
  { ticker: "ADA", name: "Cardano", coingeckoId: "cardano" },
];

/** Case-insensitive lookup by ticker (e.g. "btc" → Bitcoin preset). */
export function findCryptoPreset(ticker: string): CryptoPreset | undefined {
  const normalized = ticker.trim().toUpperCase();
  return CRYPTO_PRESETS.find((preset) => preset.ticker === normalized);
}
