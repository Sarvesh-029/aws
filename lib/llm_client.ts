export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface LlmGenerateOptions {
  systemPrompt: string;
  messages: ChatMessage[];
  timeoutMs?: number;
}

export type LlmErrorCode =
  | "CONFIG"
  | "AUTH"
  | "MODEL_NOT_FOUND"
  | "QUOTA"
  | "BAD_REQUEST"
  | "TIMEOUT"
  | "RATE_LIMIT"
  | "NETWORK"
  | "PROVIDER";

export class LlmError extends Error {
  readonly code: LlmErrorCode;
  readonly httpStatus: number | null;
  readonly providerCode: string | null;

  constructor(
    code: LlmErrorCode,
    message: string,
    httpStatus: number | null = null,
    providerCode: string | null = null
  ) {
    super(message);
    this.name = "LlmError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.providerCode = providerCode;
  }
}

export type LlmGenerator = (opts: LlmGenerateOptions) => Promise<string>;

const DEFAULT_TIMEOUT_MS = 15_000;

// ── Error classification ─────────────────────────────────────────────────────

function classifyGeminiError(
  httpStatus: number,
  errorMessage: string,
  errorStatus: string | null
): LlmErrorCode {
  const lower = errorMessage.toLowerCase();

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    lower.includes("api key not valid") ||
    lower.includes("api_key_invalid") ||
    lower.includes("permission denied") ||
    lower.includes("forbidden")
  ) {
    return "AUTH";
  }

  if (
    httpStatus === 404 ||
    lower.includes("not found") ||
    lower.includes("is not found") ||
    errorStatus === "NOT_FOUND"
  ) {
    return "MODEL_NOT_FOUND";
  }

  if (
    httpStatus === 429 ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("resource_exhausted") ||
    lower.includes("resource has been exhausted") ||
    errorStatus === "RESOURCE_EXHAUSTED"
  ) {
    return "RATE_LIMIT";
  }

  if (
    httpStatus === 400 ||
    lower.includes("invalid argument") ||
    errorStatus === "INVALID_ARGUMENT"
  ) {
    return "BAD_REQUEST";
  }

  return "PROVIDER";
}

function logClassifiedError(
  code: LlmErrorCode,
  model: string,
  httpStatus: number | null,
  providerMessage: string,
  providerCode: string | null
) {
  const tag = "[chat]";
  const statusStr = httpStatus !== null ? `HTTP ${httpStatus}` : "no HTTP status";

  switch (code) {
    case "AUTH":
      console.error(
        `${tag} AUTH_ERROR (${statusStr}): API key rejected for model "${model}". ` +
          `Provider: ${providerMessage}`
      );
      break;
    case "MODEL_NOT_FOUND":
      console.error(
        `${tag} MODEL_NOT_FOUND (${statusStr}): Model "${model}" does not exist or is not accessible. ` +
          `Provider: ${providerMessage}`
      );
      break;
    case "RATE_LIMIT":
      console.error(
        `${tag} QUOTA_EXCEEDED (${statusStr}): Rate limit or quota exhausted for model "${model}". ` +
          `Provider: ${providerMessage}`
      );
      break;
    case "BAD_REQUEST":
      console.error(
        `${tag} BAD_REQUEST (${statusStr}): Invalid request to model "${model}". ` +
          `Provider: ${providerMessage}`
      );
      break;
    case "NETWORK":
      console.error(
        `${tag} NETWORK_ERROR: Could not reach LLM provider for model "${model}". ` +
          `Details: ${providerMessage}`
      );
      break;
    case "TIMEOUT":
      console.error(
        `${tag} TIMEOUT: Request to model "${model}" timed out. Details: ${providerMessage}`
      );
      break;
    case "CONFIG":
      console.error(
        `${tag} CONFIG_ERROR: ${providerMessage} (model: "${model}")`
      );
      break;
    default:
      console.error(
        `${tag} UNKNOWN_ERROR (${statusStr}): Unexpected failure for model "${model}". ` +
          `Code: ${providerCode ?? "none"}, Provider: ${providerMessage}`
      );
  }
}

// ── Gemini provider ──────────────────────────────────────────────────────────

async function callGemini(opts: LlmGenerateOptions): Promise<string> {
  const apiKey = process.env.LLM_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim() || "gemini-2.5-flash";

  if (!apiKey) {
    logClassifiedError("CONFIG", model, null, "LLM_API_KEY is not configured.", null);
    throw new LlmError("CONFIG", "LLM_API_KEY is not configured.");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = opts.messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    opts.timeoutMs ?? DEFAULT_TIMEOUT_MS
  );

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: opts.systemPrompt }],
        },
        contents,
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 450,
        },
      }),
    });

    if (!res.ok) {
      let errorMessage = res.statusText || `HTTP ${res.status}`;
      let errorStatus: string | null = null;
      try {
        const json = (await res.json()) as {
          error?: { message?: string; code?: number; status?: string };
        };
        errorMessage = json.error?.message ?? errorMessage;
        errorStatus = json.error?.status ?? null;
      } catch {
        // keep default errorMessage
      }

      const code = classifyGeminiError(res.status, errorMessage, errorStatus);
      logClassifiedError(code, model, res.status, errorMessage, errorStatus);
      throw new LlmError(code, errorMessage, res.status, errorStatus);
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";

    if (!text) {
      logClassifiedError("PROVIDER", model, res.status, "Gemini returned an empty response (no candidate text).", null);
      throw new LlmError("PROVIDER", "LLM provider returned an empty response.", res.status);
    }

    return text;
  } catch (err) {
    if (err instanceof LlmError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      logClassifiedError("TIMEOUT", model, null, "LLM request timed out.", null);
      throw new LlmError("TIMEOUT", "LLM request timed out.");
    }
    const msg = err instanceof Error ? err.message : String(err);
    logClassifiedError("NETWORK", model, null, msg, null);
    throw new LlmError("NETWORK", msg);
  } finally {
    clearTimeout(timeout);
  }
}

// ── OpenAI-compatible provider ───────────────────────────────────────────────

async function callOpenAiCompatible(opts: LlmGenerateOptions): Promise<string> {
  const apiKey = process.env.LLM_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim() || "gpt-4o-mini";

  if (!apiKey) {
    logClassifiedError("CONFIG", model, null, "LLM_API_KEY is not configured.", null);
    throw new LlmError("CONFIG", "LLM_API_KEY is not configured.");
  }

  const baseUrl =
    process.env.LLM_BASE_URL?.trim().replace(/\/+$/, "") ||
    "https://api.openai.com/v1";

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    opts.timeoutMs ?? DEFAULT_TIMEOUT_MS
  );

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 450,
        messages: [
          { role: "system", content: opts.systemPrompt },
          ...opts.messages,
        ],
      }),
    });

    if (!res.ok) {
      let errorMessage = `LLM provider returned status ${res.status}.`;
      try {
        const json = (await res.json()) as {
          error?: { message?: string; code?: string };
        };
        errorMessage = json.error?.message ?? errorMessage;
      } catch {
        // keep default
      }

      const code: LlmErrorCode = res.status === 429 ? "RATE_LIMIT"
        : res.status === 401 || res.status === 403 ? "AUTH"
        : res.status === 404 ? "MODEL_NOT_FOUND"
        : "PROVIDER";
      logClassifiedError(code, model, res.status, errorMessage, null);
      throw new LlmError(code, errorMessage, res.status);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const text = data.choices?.[0]?.message?.content?.trim() ?? "";
    if (!text) {
      logClassifiedError("PROVIDER", model, res.status, "OpenAI-compatible provider returned an empty response.", null);
      throw new LlmError("PROVIDER", "LLM provider returned an empty response.", res.status);
    }

    return text;
  } catch (err) {
    if (err instanceof LlmError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      logClassifiedError("TIMEOUT", model, null, "LLM request timed out.", null);
      throw new LlmError("TIMEOUT", "LLM request timed out.");
    }
    const msg = err instanceof Error ? err.message : String(err);
    logClassifiedError("NETWORK", model, null, msg, null);
    throw new LlmError("NETWORK", msg);
  } finally {
    clearTimeout(timeout);
  }
}

// ── Bedrock provider ─────────────────────────────────────────────────────────

async function callBedrock(opts: LlmGenerateOptions): Promise<string> {
  const { BedrockRuntimeClient, ConverseCommand } = await import(
    "@aws-sdk/client-bedrock-runtime"
  );
  const region = process.env.AWS_REGION?.trim() || "ap-south-1";
  const modelId =
    process.env.LLM_MODEL?.trim() ||
    process.env.BEDROCK_MODEL_ID?.trim() ||
    "amazon.nova-lite-v1:0";

  const client = new BedrockRuntimeClient({ region });
  const command = new ConverseCommand({
    modelId,
    system: [{ text: opts.systemPrompt }],
    messages: opts.messages.map((m) => ({
      role: m.role,
      content: [{ text: m.content }],
    })),
    inferenceConfig: {
      temperature: 0.2,
      maxTokens: 450,
    },
  });

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    opts.timeoutMs ?? DEFAULT_TIMEOUT_MS
  );

  try {
    const response = await client.send(command, {
      abortSignal: controller.signal,
    });
    const text =
      response.output?.message?.content
        ?.map((c) => c.text ?? "")
        .join("")
        .trim() ?? "";
    if (!text) {
      logClassifiedError("PROVIDER", modelId, null, "Bedrock returned an empty response.", null);
      throw new LlmError("PROVIDER", "Bedrock returned an empty response.");
    }
    return text;
  } catch (err) {
    if (err instanceof LlmError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      logClassifiedError("TIMEOUT", modelId, null, "Bedrock request timed out.", null);
      throw new LlmError("TIMEOUT", "LLM request timed out.");
    }
    const msg = err instanceof Error ? err.message : String(err);
    logClassifiedError("PROVIDER", modelId, null, msg, null);
    throw new LlmError("PROVIDER", msg);
  } finally {
    clearTimeout(timeout);
  }
}

// ── Provider-agnostic entry point ────────────────────────────────────────────

/**
 * Single provider-agnostic entry point for chat completions.
 * Swap providers via LLM_PROVIDER (gemini | openai | bedrock) without touching callers.
 */
export async function generateChatReply(
  opts: LlmGenerateOptions
): Promise<string> {
  const provider = (process.env.LLM_PROVIDER?.trim().toLowerCase() || "gemini");
  if (provider === "bedrock") {
    return callBedrock(opts);
  }
  if (provider === "openai") {
    return callOpenAiCompatible(opts);
  }
  return callGemini(opts);
}

// ── Startup validation ──────────────────────────────────────────────────────

/**
 * Call at server startup to verify the API key and model name.
 * Logs warnings — never throws.
 */
export async function validateLlmConfig(): Promise<void> {
  const provider = (process.env.LLM_PROVIDER?.trim().toLowerCase() || "gemini");
  const apiKey = (process.env.LLM_API_KEY ?? "").trim();
  const model = (process.env.LLM_MODEL ?? "gemini-2.5-flash").trim();
  const tag = "[chat:startup]";

  if (provider !== "gemini") {
    console.log(
      `${tag} LLM_PROVIDER="${provider}" — skipping Gemini-specific startup check.`
    );
    return;
  }

  if (!apiKey) {
    console.warn(`${tag} LLM_API_KEY is empty. Chat will fail with auth errors.`);
    return;
  }

  // Key format check
  if (!apiKey.startsWith("AIza")) {
    console.warn(
      `${tag} ⚠ LLM_API_KEY does not start with "AIza". ` +
        `The Gemini Developer API (generativelanguage.googleapis.com) requires ` +
        `an API key that starts with "AIza". Your key appears to be for a ` +
        `different service. Get one at https://aistudio.google.com/apikey`
    );
  }

  // List models and check LLM_MODEL exists
  const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(listUrl, {
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      let detail = res.statusText;
      try {
        const json = (await res.json()) as {
          error?: { message?: string };
        };
        detail = json.error?.message ?? detail;
      } catch {
        // keep statusText
      }

      if (res.status === 401 || res.status === 403) {
        console.error(
          `${tag} ✗ API key REJECTED (HTTP ${res.status}): ${detail}. ` +
            `Chat will not work. Get a valid key at https://aistudio.google.com/apikey`
        );
      } else {
        console.warn(
          `${tag} Could not list models (HTTP ${res.status}): ${detail}`
        );
      }
      return;
    }

    const json = (await res.json()) as {
      models?: Array<{ name?: string }>;
    };

    const modelNames = (json.models ?? []).map((m) => m.name ?? "");
    const qualifiedName = `models/${model}`;
    const found = modelNames.some(
      (n) => n === qualifiedName || n === model
    );

    if (found) {
      console.log(
        `${tag} ✓ API key accepted. Model "${model}" is available.`
      );
    } else {
      console.warn(
        `${tag} ⚠ API key accepted, but model "${model}" was NOT found in the ` +
          `available models list. Chat will fail with 404. ` +
          `Available models include: ${modelNames.slice(0, 8).join(", ")}…`
      );
    }
  } catch (fetchErr: unknown) {
    const msg =
      fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
    console.warn(
      `${tag} Network error checking models: ${msg}. ` +
        `Chat may not work if the server cannot reach the Gemini API.`
    );
  }
}
