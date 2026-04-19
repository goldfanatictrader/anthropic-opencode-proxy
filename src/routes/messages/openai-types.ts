// OpenAI / OpenCode API Types

export interface OpenAITool {
  type: "function"
  function: {
    name: string
    description?: string
    parameters: Record<string, unknown>
  }
}

export interface OpenAIToolChoice {
  type: "function"
  function: {
    name: string
  }
}

export interface OpenAIToolCall {
  id: string
  type: "function"
  function: {
    name: string
    arguments: string
  }
}

export interface OpenAIMessage {
  role: "system" | "user" | "assistant" | "tool"
  content: string | Array<{ type: string; text?: string; image_url?: { url: string } }> | null
  tool_call_id?: string
  tool_calls?: Array<OpenAIToolCall>
}

export interface OpenAIChatCompletionsPayload {
  model: string
  messages: Array<OpenAIMessage>
  max_tokens?: number
  temperature?: number
  top_p?: number
  stream?: boolean
  stop?: Array<string>
  tools?: Array<OpenAITool>
  tool_choice?: "auto" | "required" | "none" | OpenAIToolChoice
  user?: string
  // Kimi/Anthropic reasoning settings
  thinking?: {
    type: "enabled"
    budgetTokens: number
  }
}

export interface OpenAIChatCompletionChunk {
  id: string
  object: "chat.completion.chunk"
  created: number
  model: string
  choices: Array<{
    index: number
    delta: {
      role?: string
      content?: string
      reasoning?: string
      reasoning_details?: Array<{
        type: string
        text: string
      }>
      tool_calls?: Array<{
        index: number
        id?: string
        type?: string
        function?: {
          name?: string
          arguments?: string
        }
      }>
    }
    finish_reason?: string | null
  }>
  usage?: {
    prompt_tokens?: number
    completion_tokens?: number
    total_tokens?: number
  }
}
