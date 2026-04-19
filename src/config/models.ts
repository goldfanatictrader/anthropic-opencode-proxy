// Model mapping configuration
export const MODEL_MAPPING: Record<string, string> = {
  // Claude model names → OpenCode/Kimi model names
  "claude-3-opus-20240229": "kimi-k2.5",
  "claude-3-sonnet-20240229": "kimi-k2.5",
  "claude-3-haiku-20240307": "kimi-k2.5",
  "claude-3-5-sonnet-20240620": "kimi-k2.5",
  "claude-3-5-sonnet-20241022": "kimi-k2.5",
  "claude-opus-4": "kimi-k2.5",
  "claude-sonnet-4": "kimi-k2.5",
  "claude-sonnet-4-6": "kimi-k2.5",
  "claude-opus-4-6": "kimi-k2.5",
  "claude-3-7-sonnet-20250219": "kimi-k2.5",
  
  // Fallback
  "claude-3-opus": "kimi-k2.5",
  "claude-3-sonnet": "kimi-k2.5",
  "claude-3-haiku": "kimi-k2.5",
};

export const DEFAULT_MODEL = "kimi-k2.5";

// Model capabilities
export interface ModelCapabilities {
  contextWindow: number;
  maxOutput: number;
  supportsTools: boolean;
  supportsReasoning: boolean;
  supportsVision: boolean;
}

export const MODEL_CAPABILITIES: Record<string, ModelCapabilities> = {
  "kimi-k2.5": {
    contextWindow: 262144,
    maxOutput: 262144,
    supportsTools: true,
    supportsReasoning: true,
    supportsVision: true,
  },
  "kimi-k2-thinking": {
    contextWindow: 262144,
    maxOutput: 262144,
    supportsTools: true,
    supportsReasoning: true,
    supportsVision: false,
  },
};

// Proxy configuration
export const CONFIG = {
  PORT: process.env.PROXY_PORT ? parseInt(process.env.PROXY_PORT) : 3456,
  OPENCODE_ENDPOINT: process.env.OPENCODE_ENDPOINT || "https://opencode.ai/zen/go/v1/chat/completions",
  OPENCODE_API_KEY: process.env.OPENCODE_API_KEY || "sk-opencode-YOUR-API-KEY-HERE",
  ANTHROPIC_VERSION: "2023-06-01",
  LOG_LEVEL: process.env.LOG_LEVEL || "info",
};

// Validate config on startup
export function validateConfig(): void {
  if (CONFIG.OPENCODE_API_KEY.includes("YOUR-API-KEY")) {
    console.warn("⚠️  WARNING: Please set your actual OpenCode API key in OPENCODE_API_KEY environment variable");
    console.warn("   Or edit src/config/models.ts and replace the default value");
  }
}
