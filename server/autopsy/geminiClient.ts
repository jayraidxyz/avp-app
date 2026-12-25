import { GoogleGenAI, Type, type Schema } from '@google/genai';

export interface JsonSchemaField {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description?: string;
  items?: JsonSchemaField;
  properties?: Record<string, JsonSchemaField>;
  required?: string[];
}

export interface GenerateAutopsyJsonOptions {
  prompt: string;
  systemInstruction: string;
  jsonSchema: JsonSchemaField;
  timeoutMs?: number;
  label?: string;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const RETRY_BACKOFF_MS = 500;

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /\b(503|500|502|504|429)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|TIMEOUT|ABORT/i.test(
    msg,
  );
}

function summarizeError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown error');
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (/503|UNAVAILABLE|high demand/i.test(trimmed)) return 'Upstream model temporarily unavailable (503)';
  if (/429|RESOURCE_EXHAUSTED/i.test(trimmed)) return 'Rate limit reached (429)';
  if (/TIMEOUT/i.test(trimmed)) return 'Request timed out';
  return trimmed.slice(0, 120);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise.finally(() => {
      if (timer) clearTimeout(timer);
    }),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label}_TIMEOUT`)), timeoutMs);
    }),
  ]);
}

function toGenAiSchema(node: JsonSchemaField): Schema {
  const typeMap: Record<JsonSchemaField['type'], Type> = {
    string: Type.STRING,
    number: Type.NUMBER,
    integer: Type.INTEGER,
    boolean: Type.BOOLEAN,
    array: Type.ARRAY,
    object: Type.OBJECT,
  };
  const out: Schema = { type: typeMap[node.type] };
  if (node.description) out.description = node.description;
  if (node.items) out.items = toGenAiSchema(node.items);
  if (node.properties) {
    const props: Record<string, Schema> = {};
    for (const [k, v] of Object.entries(node.properties)) {
      props[k] = toGenAiSchema(v);
    }
    out.properties = props;
  }
  if (node.required) out.required = node.required;
  return out;
}

export function hasConfiguredGeminiKey(): boolean {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(apiKey && !apiKey.startsWith('MY_'));
}

function getClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: (process.env.GEMINI_API_KEY || '').trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

/**
 * Generates structured JSON using the Interactions API (gemini-3.5-flash-lite)
 * with retry backoff and fallback to generateContent on transient 503/demand spikes.
 */
export async function generateAutopsyJson<T>(
  opts: GenerateAutopsyJsonOptions,
): Promise<{ data: T; model: string }> {
  const ai = getClient();
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const label = opts.label ?? 'AUTOPSY';

  const attempts: { name: string; run: () => Promise<string> }[] = [
    {
      name: 'gemini-3.5-flash-lite (interactions)',
      run: async () => {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: opts.prompt,
            system_instruction: opts.systemInstruction,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: opts.jsonSchema,
            },
          }),
          timeoutMs,
          label,
        );
        return (interaction.output_text ?? '').trim();
      },
    },
    {
      name: 'gemini-3.5-flash-lite (generateContent)',
      run: async () => {
        const response = await withTimeout(
          ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: opts.prompt,
            config: {
              systemInstruction: opts.systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: toGenAiSchema(opts.jsonSchema),
            },
          }),
          timeoutMs,
          label,
        );
        return (response.text ?? '').trim();
      },
    },
    {
      name: 'gemini-3.1-flash-lite (generateContent)',
      run: async () => {
        const response = await withTimeout(
          ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: opts.prompt,
            config: {
              systemInstruction: opts.systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: toGenAiSchema(opts.jsonSchema),
            },
          }),
          timeoutMs,
          label,
        );
        return (response.text ?? '').trim();
      },
    },
  ];

  let lastErr: unknown = new Error('No model attempt executed');

  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    try {
      const rawText = await attempt.run();
      if (!rawText) {
        throw new Error('Empty JSON output from model');
      }
      const parsed = JSON.parse(rawText) as T;
      return { data: parsed, model: attempt.name };
    } catch (err) {
      lastErr = err;
      if (!isTransientError(err) && i === 0) {
        // Non-transient error (e.g. invalid API key or schema 400): don't waste retries
        throw new Error(`${attempt.name}: ${summarizeError(err)}`);
      }
      if (i < attempts.length - 1) {
        await sleep(RETRY_BACKOFF_MS * (i + 1));
      }
    }
  }

  throw new Error(`All Gemini attempts failed: ${summarizeError(lastErr)}`);
}
