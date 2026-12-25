export const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

export interface AddressLabelInfo {
  label: string;
  isPoolOrExchange: boolean;
}

/**
 * Curated well-known Solana burn, program authority, DEX pool authority, and exchange addresses.
 * Only verified public program/wallet identities are listed; unknown accounts are never guessed.
 */
const KNOWN_SOLANA_LABELS: Record<string, AddressLabelInfo> = {
  '11111111111111111111111111111111': {
    label: 'System Program',
    isPoolOrExchange: true,
  },
  '1nc1nerator11111111111111111111111111111111': {
    label: 'Solana Incinerator (Burn)',
    isPoolOrExchange: true,
  },
  '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1': {
    label: 'Raydium Authority V4 (AMM Pool)',
    isPoolOrExchange: true,
  },
  'GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL': {
    label: 'Raydium CPMM Vault Authority',
    isPoolOrExchange: true,
  },
  '39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg': {
    label: 'Pump.fun Migration Authority',
    isPoolOrExchange: true,
  },
  'Ce6TQqeHC9p8KetsN6JsjHK7UTZk7nasjjnr7XxXp9F1': {
    label: 'Pump.fun Event Authority',
    isPoolOrExchange: true,
  },
  'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo': {
    label: 'Meteora DLMM Program',
    isPoolOrExchange: true,
  },
  'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc': {
    label: 'Orca Whirlpool Program',
    isPoolOrExchange: true,
  },
  '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9': {
    label: 'Binance Hot Wallet',
    isPoolOrExchange: true,
  },
  '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM': {
    label: 'Binance Hot Wallet 2',
    isPoolOrExchange: true,
  },
  'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS': {
    label: 'Coinbase Hot Wallet',
    isPoolOrExchange: true,
  },
  '2AQdpHJ2JpcEgPiATUXjQxA8QmafFegfQwSLWSprPicm': {
    label: 'Coinbase Custody / Hot Wallet',
    isPoolOrExchange: true,
  },
  'FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5': {
    label: 'Kraken Hot Wallet',
    isPoolOrExchange: true,
  },
  'u6PJ8DtQuPFnfmwHbGFULQ4u4EgjDiyYKjVEsynXq2w': {
    label: 'Gate.io Hot Wallet',
    isPoolOrExchange: true,
  },
  'AC5RDfQFmDS1deWZos921JfqscXdByf8BKHs5ACWjtW2': {
    label: 'Bybit Hot Wallet',
    isPoolOrExchange: true,
  },
};

export function labelSolanaAccount(
  address: string,
  ownerAddress: string | null | undefined,
  knownPairAddresses: Set<string>,
): AddressLabelInfo | null {
  if (knownPairAddresses.has(address)) {
    return { label: 'DEX Liquidity Pool (DexScreener)', isPoolOrExchange: true };
  }
  if (ownerAddress && knownPairAddresses.has(ownerAddress)) {
    return { label: 'DEX Liquidity Pool Vault (DexScreener)', isPoolOrExchange: true };
  }
  if (KNOWN_SOLANA_LABELS[address]) {
    return KNOWN_SOLANA_LABELS[address];
  }
  if (ownerAddress && KNOWN_SOLANA_LABELS[ownerAddress]) {
    return {
      label: `${KNOWN_SOLANA_LABELS[ownerAddress].label} (owner)`,
      isPoolOrExchange: true,
    };
  }
  return null;
}
