export type BotCommandName = 'scan' | 'help';
export type BotTargetKind =
  | 'solana_address'
  | 'evm_address'
  | 'ticker'
  | 'x_handle'
  | 'url'
  | 'none';

export type ParsedBotCommand =
  | {
      ok: true;
      command: BotCommandName;
      target: string;
      targetType: BotTargetKind;
      raw: string;
    }
  | {
      ok: false;
      error: string;
      raw: string;
    };

function classifyTarget(target: string): BotTargetKind {
  if (!target) return 'none';
  if (/^0x[a-fA-F0-9]{40}$/.test(target)) return 'evm_address';
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(target)) return 'solana_address';
  if (/^@[a-zA-Z0-9_]{1,30}$/.test(target)) return 'x_handle';
  if (/^https?:\/\//i.test(target)) return 'url';
  return 'ticker';
}

/**
 * Parses incoming X mention or Telegram bot messages into normalized commands.
 *
 * Unit-test-style examples:
 * - parseCommand("@toxicology scan DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263")
 *   => { ok: true, command: "scan", target: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", targetType: "solana_address" }
 *
 * - parseCommand("/scan 0x6982508145454Ce325dDbE47a25d4ec3d2311933")
 *   => { ok: true, command: "scan", target: "0x6982508145454Ce325dDbE47a25d4ec3d2311933", targetType: "evm_address" }
 *
 * - parseCommand("/scan@toxicology_bot BONK")
 *   => { ok: true, command: "scan", target: "BONK", targetType: "ticker" }
 *
 * - parseCommand("scan $PEPE")
 *   => { ok: true, command: "scan", target: "PEPE", targetType: "ticker" }
 *
 * - parseCommand("@toxicology help")
 *   => { ok: true, command: "help", target: "", targetType: "none" }
 *
 * - parseCommand("@toxicology scan")
 *   => { ok: false, error: "Missing target after 'scan'. Provide a contract address, $TICKER, or DEX URL." }
 *
 * - parseCommand("hello world")
 *   => { ok: false, error: "Unrecognized command. Supported: '@toxicology scan <target>', '/scan <target>', or 'scan $TICKER'." }
 */
export function parseCommand(text: string): ParsedBotCommand {
  const raw = String(text ?? '');
  const trimmed = raw.trim().replace(/\s+/g, ' ');

  if (!trimmed) {
    return { ok: false, error: 'Empty message.', raw };
  }

  // Strip optional leading bot mention (@toxicology or @toxicology_bot)
  const withoutMention = trimmed.replace(/^@toxicology(?:_bot)?\s+/i, '');

  // Check help command
  if (/^\/?help(?:@toxicology(?:_bot)?)?$/i.test(withoutMention)) {
    return {
      ok: true,
      command: 'help',
      target: '',
      targetType: 'none',
      raw,
    };
  }

  // Match "/scan <target>", "/scan@bot <target>", or "scan <target>"
  const scanMatch = withoutMention.match(
    /^\/?scan(?:@[a-zA-Z0-9_]+)?(?:\s+(.*))?$/i,
  );

  if (!scanMatch) {
    return {
      ok: false,
      error:
        "Unrecognized command. Supported: '@toxicology scan <target>', '/scan <target>', or 'scan $TICKER'.",
      raw,
    };
  }

  const targetRaw = (scanMatch[1] || '').trim().split(/\s+/)[0] || '';
  if (!targetRaw) {
    return {
      ok: false,
      error:
        "Missing target after 'scan'. Provide a contract address, $TICKER, or DEX URL.",
      raw,
    };
  }

  // Normalize leading $ for tickers ($BONK -> BONK)
  const target = targetRaw.startsWith('$') ? targetRaw.slice(1) : targetRaw;
  if (!target) {
    return {
      ok: false,
      error: 'Ticker symbol cannot be blank after "$".',
      raw,
    };
  }

  // Reject malformed 0x hex strings that are clearly truncated
  if (/^0x[a-fA-F0-9]+$/i.test(target) && !/^0x[a-fA-F0-9]{40}$/.test(target)) {
    return {
      ok: false,
      error: 'Malformed EVM address (expected 42 characters starting with 0x).',
      raw,
    };
  }

  return {
    ok: true,
    command: 'scan',
    target,
    targetType: classifyTarget(target),
    raw,
  };
}
