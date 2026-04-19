// Configuration for the proxy
import dotenv from "dotenv"
import { fileURLToPath } from "url"
import { dirname, join } from "path"

// Load .env file from project root
const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
dotenv.config({ path: join(__dirname, "../../.env") })

export const config = {
  // OpenCode settings
  opencodeEndpoint: process.env.OPENCODE_ENDPOINT || "https://opencode.ai/zen/go/v1/chat/completions",
  opencodeApiKey: process.env.OPENCODE_API_KEY || "sk-opencode-YOUR-API-KEY-HERE",
  
  // Proxy settings
  port: process.env.PROXY_PORT ? parseInt(process.env.PROXY_PORT) : 3456,
  logLevel: process.env.LOG_LEVEL || "info",
  
  // Model settings
  defaultModel: "kimi-k2.5",
  
  // Available OpenCode models - exposed as-is to Claude Code
  // These are the ACTUAL model IDs from OpenCode
  availableModels: [
    "kimi-k2.5",
    "kimi-k2-thinking", 
    "kimi-k2",
    "gpt-4",
    "gpt-4-turbo",
    "gpt-3.5-turbo",
  ] as string[],
  
  // For backward compatibility - if Claude sends a Claude model name,
  // map it to the default OpenCode model
  // (This is a fallback, ideally Claude should use OpenCode model names directly)
  modelMapping: {
    "claude-3-opus-20240229": "kimi-k2.5",
    "claude-3-sonnet-20240229": "kimi-k2.5",
    "claude-3-5-sonnet-20241022": "kimi-k2.5",
    "claude-3-7-sonnet-20250219": "kimi-k2.5",
    "claude-3-haiku-20240307": "kimi-k2.5",
  } as Record<string, string>,
  
  // Reasoning effort mapping
  reasoningEfforts: {
    low: 4096,
    medium: 8192,
    high: 16000,
    max: 31999,
  } as Record<string, number>,
}

// Model capabilities - important for handling tool support
export interface ModelCapabilities {
  supportsTools: boolean
  supportsReasoning: boolean
  supportsVision: boolean
}

export const MODEL_CAPABILITIES: Record<string, ModelCapabilities> = {
  "kimi-k2.5": {
    supportsTools: true,
    supportsReasoning: true,
    supportsVision: true,
  },
  "kimi-k2-thinking": {
    supportsTools: true,
    supportsReasoning: true,
    supportsVision: false,
  },
  "kimi-k2": {
    supportsTools: false,
    supportsReasoning: false,
    supportsVision: false,
  },
  "gpt-4": {
    supportsTools: true,
    supportsReasoning: false,
    supportsVision: false,
  },
  "gpt-3.5-turbo": {
    supportsTools: false,
    supportsReasoning: false,
    supportsVision: false,
  },
}

export function getModelCapabilities(model: string): ModelCapabilities {
  return MODEL_CAPABILITIES[model] || {
    supportsTools: false,
    supportsReasoning: false,
    supportsVision: false,
  }
}
