// Translation functions: Anthropic ↔ OpenAI
// Based on copilot-api architecture

import { config, getModelCapabilities } from "../../lib/config.js"
import {
  extractToolCallsFromText,
  generateToolSystemPrompt,
  hasSimulatedToolCalls,
  removeToolCallsFromText,
} from "../../lib/tool-simulation.js"
import type {
  AnthropicAssistantMessage,
  AnthropicContentBlockDeltaEvent,
  AnthropicContentBlockStartEvent,
  AnthropicContentBlockStopEvent,
  AnthropicMessage,
  AnthropicMessageDeltaEvent,
  AnthropicMessageStartEvent,
  AnthropicMessagesPayload,
  AnthropicMessageStopEvent,
  AnthropicStreamEventData,
  AnthropicStreamState,
  AnthropicTextBlock,
  AnthropicThinkingBlock,
  AnthropicTool,
  AnthropicToolResultBlock,
  AnthropicToolUseBlock,
  AnthropicUserMessage,
} from "./anthropic-types.js"
import type { OpenAIChatCompletionChunk, OpenAIChatCompletionsPayload, OpenAIMessage, OpenAITool } from "./openai-types.js"

// ============================================================================
// Anthropic → OpenAI Translation
// ============================================================================

// Track if we're using tool simulation for this request
let useToolSimulation = false
let toolSimulationTools: AnthropicTool[] = []

export function translateToOpenAI(payload: AnthropicMessagesPayload): OpenAIChatCompletionsPayload {
  const targetModel = translateModelName(payload.model)
  const capabilities = getModelCapabilities(targetModel)
  
  // Check if conversation involves tools (in request or message history)
  const hasToolsInConversation = payload.tools && payload.tools.length > 0
  const hasToolResultsInMessages = payload.messages.some(msg => 
    Array.isArray(msg.content) && msg.content.some((block: any) => 
      block.type === "tool_result" || block.type === "tool_use"
    )
  )
  const isToolRelated = hasToolsInConversation || hasToolResultsInMessages
  
  // Check if model supports tools
  if (capabilities.supportsTools) {
    // Native tool support - use standard approach
    useToolSimulation = false
    toolSimulationTools = []
    
    // IMPORTANT: Disable thinking/reasoning for tool-related conversations
    // Kimi k2.5 requires reasoning_content in tool messages which causes errors
    // Also disable for kimi-k2.5 model specifically when any tools are involved
    const isKimiWithTools = targetModel.includes("kimi") && (isToolRelated || (payload.tools && payload.tools.length > 0))
    const reasoningConfig = (isToolRelated || isKimiWithTools) ? {} : translateReasoning(payload.thinking)
    if (isToolRelated || isKimiWithTools) {
      console.log(`[Proxy] Disabling thinking for ${targetModel} with tools`)
    }
    
    // Don't send empty tools array - it causes issues with kimi-k2.5 thinking
    const tools = translateTools(payload.tools)
    const hasTools = tools && tools.length > 0
    
    const openaiPayload: any = {
      model: targetModel,
      messages: translateMessages(payload.messages, payload.system),
      max_tokens: payload.max_tokens,
      temperature: payload.temperature ?? 1.0,
      top_p: payload.top_p ?? 0.95,
      stream: payload.stream ?? true,
      stop: payload.stop_sequences,
      ...reasoningConfig,
    }
    
    // Only include tools if there are actual tools
    if (hasTools) {
      openaiPayload.tools = tools
      openaiPayload.tool_choice = translateToolChoice(payload.tool_choice)
    }
    
    return openaiPayload
  } else {
    // No native tool support - use simulation via system prompt
    if (payload.tools && payload.tools.length > 0) {
      useToolSimulation = true
      toolSimulationTools = payload.tools
      console.log(`[Proxy] Model ${targetModel} doesn't support tools natively, using simulation for ${payload.tools.length} tool(s)`)
      
      // Generate tool system prompt
      const toolPrompt = generateToolSystemPrompt(payload.tools)
      
      return {
        model: targetModel,
        messages: translateMessagesWithToolSimulation(payload.messages, payload.system, toolPrompt),
        max_tokens: payload.max_tokens,
        temperature: payload.temperature ?? 1.0,
        top_p: payload.top_p ?? 0.95,
        stream: payload.stream ?? true,
        stop: payload.stop_sequences,
        // No tools parameter - using text-based simulation
        ...translateReasoning(payload.thinking),
      }
    } else {
      // No tools requested
      useToolSimulation = false
      toolSimulationTools = []
      
      return {
        model: targetModel,
        messages: translateMessages(payload.messages, payload.system),
        max_tokens: payload.max_tokens,
        temperature: payload.temperature ?? 1.0,
        top_p: payload.top_p ?? 0.95,
        stream: payload.stream ?? true,
        stop: payload.stop_sequences,
        ...translateReasoning(payload.thinking),
      }
    }
  }
}

function translateModelName(anthropicModel: string): string {
  return config.modelMapping[anthropicModel] || config.defaultModel
}

/**
 * Translate messages with tool simulation system prompt injected
 */
function translateMessagesWithToolSimulation(
  messages: Array<AnthropicMessage>,
  system: string | Array<AnthropicTextBlock> | undefined,
  toolPrompt: string
): Array<OpenAIMessage> {
  // Combine original system with tool prompt
  let combinedSystem: string
  
  if (!system) {
    combinedSystem = toolPrompt
  } else if (typeof system === "string") {
    combinedSystem = `${system}\n\n${toolPrompt}`
  } else {
    const systemText = system.map((block) => block.text).join("\n\n")
    combinedSystem = `${systemText}\n\n${toolPrompt}`
  }
  
  const systemMessages: Array<OpenAIMessage> = [{ role: "system", content: combinedSystem }]
  const otherMessages = messages.flatMap((message) =>
    message.role === "user" ? handleUserMessage(message) : handleAssistantMessage(message)
  )
  
  return [...systemMessages, ...otherMessages]
}

function translateMessages(
  messages: Array<AnthropicMessage>,
  system: string | Array<AnthropicTextBlock> | undefined,
): Array<OpenAIMessage> {
  const systemMessages = handleSystemPrompt(system)
  const otherMessages = messages.flatMap((message) =>
    message.role === "user" ? handleUserMessage(message) : handleAssistantMessage(message),
  )
  return [...systemMessages, ...otherMessages]
}

function handleSystemPrompt(system: string | Array<AnthropicTextBlock> | undefined): Array<OpenAIMessage> {
  if (!system) return []
  
  if (typeof system === "string") {
    return [{ role: "system", content: system }]
  }
  
  const systemText = system.map((block) => block.text).join("\n\n")
  return [{ role: "system", content: systemText }]
}

function handleUserMessage(message: AnthropicUserMessage): Array<OpenAIMessage> {
  const newMessages: Array<OpenAIMessage> = []

  if (Array.isArray(message.content)) {
    const toolResultBlocks = message.content.filter(
      (block): block is AnthropicToolResultBlock => block.type === "tool_result",
    )
    const otherBlocks = message.content.filter((block) => block.type !== "tool_result")

    // Tool results must come first
    for (const block of toolResultBlocks) {
      newMessages.push({
        role: "tool",
        tool_call_id: block.tool_use_id,
        content: block.content,
      })
    }

    if (otherBlocks.length > 0) {
      newMessages.push({
        role: "user",
        content: mapUserContent(otherBlocks),
      })
    }
  } else {
    newMessages.push({
      role: "user",
      content: message.content,
    })
  }

  return newMessages
}

function handleAssistantMessage(message: AnthropicAssistantMessage): Array<OpenAIMessage> {
  if (!Array.isArray(message.content)) {
    return [{ role: "assistant", content: message.content }]
  }

  const toolUseBlocks = message.content.filter(
    (block): block is AnthropicToolUseBlock => block.type === "tool_use",
  )
  const textBlocks = message.content.filter(
    (block): block is AnthropicTextBlock => block.type === "text",
  )
  const thinkingBlocks = message.content.filter(
    (block): block is AnthropicThinkingBlock => block.type === "thinking",
  )

  // Combine text and thinking blocks
  const allTextContent = [
    ...textBlocks.map((b) => b.text),
    ...thinkingBlocks.map((b) => b.thinking),
  ].join("\n\n")

  if (toolUseBlocks.length > 0) {
    // For kimi-k2.5 with thinking, use reasoning_content instead of content
    // when there are tool calls
    const assistantMessage: any = {
      role: "assistant",
      tool_calls: toolUseBlocks.map((toolUse) => ({
        id: toolUse.id,
        type: "function",
        function: {
          name: toolUse.name,
          arguments: JSON.stringify(toolUse.input),
        },
      })),
    }
    
    // Kimi-k2.5 requires reasoning_content for tool calls, not regular content
    if (allTextContent) {
      assistantMessage.reasoning_content = allTextContent
    } else {
      assistantMessage.reasoning_content = ""
    }
    
    return [assistantMessage]
  }

  return [{ role: "assistant", content: mapAssistantContent(message.content) }]
}

function mapUserContent(
  content: Array<AnthropicTextBlock | { type: "image"; source: { media_type: string } } | AnthropicToolResultBlock>,
): string {
  return content
    .filter((block): block is AnthropicTextBlock => block.type === "text")
    .map((block) => block.text)
    .join("\n\n")
}

function mapAssistantContent(
  content: Array<AnthropicTextBlock | AnthropicToolUseBlock | AnthropicThinkingBlock>,
): string {
  return content
    .filter((block): block is AnthropicTextBlock | AnthropicThinkingBlock =>
      block.type === "text" || block.type === "thinking",
    )
    .map((block) => (block.type === "text" ? block.text : block.thinking))
    .join("\n\n")
}

function translateTools(tools: Array<AnthropicTool> | undefined): Array<OpenAITool> | undefined {
  if (!tools) return undefined
  
  return tools.map((tool) => ({
    type: "function",
    function: {
      name: tool.name,
      description: tool.description || "",
      parameters: tool.input_schema,
    },
  }))
}

function translateToolChoice(
  toolChoice: AnthropicMessagesPayload["tool_choice"],
): OpenAIChatCompletionsPayload["tool_choice"] {
  if (!toolChoice) return undefined

  switch (toolChoice.type) {
    case "auto":
      return "auto"
    case "any":
      return "required"
    case "tool":
      return toolChoice.name
        ? { type: "function", function: { name: toolChoice.name } }
        : undefined
    case "none":
      return "none"
    default:
      return undefined
  }
}

function translateReasoning(thinking?: { type: "enabled"; budget_tokens?: number }): Record<string, unknown> {
  if (!thinking || thinking.type !== "enabled") return {}
  
  const budgetTokens = thinking.budget_tokens || config.reasoningEfforts.high
  
  return {
    thinking: {
      type: "enabled",
      budgetTokens,
    },
  }
}

// ============================================================================
// OpenAI → Anthropic Stream Translation
// ============================================================================

export function translateChunkToAnthropicEvents(
  chunk: OpenAIChatCompletionChunk,
  state: AnthropicStreamState,
): Array<AnthropicStreamEventData> {
  const events: Array<AnthropicStreamEventData> = []

  if (chunk.choices.length === 0) return events

  const choice = chunk.choices[0]
  const { delta } = choice

  // Message start event
  if (!state.messageStartSent) {
    const messageStartEvent: AnthropicMessageStartEvent = {
      type: "message_start",
      message: {
        id: chunk.id,
        type: "message",
        role: "assistant",
        content: [],
        model: chunk.model,
        stop_reason: null,
        stop_sequence: null,
        usage: {
          input_tokens: chunk.usage?.prompt_tokens || 0,
          output_tokens: 0,
        },
      },
    }
    events.push(messageStartEvent)
    state.messageStartSent = true

    // Start text content block
    const contentBlockStartEvent: AnthropicContentBlockStartEvent = {
      type: "content_block_start",
      index: 0,
      content_block: { type: "text", text: "" },
    }
    events.push(contentBlockStartEvent)
    state.contentBlockOpen = true
  }

  // Text content or Reasoning content (for models like kimi-k2.5)
  const textContent = delta.content || delta.reasoning || ""
  
  if (textContent) {
    if (isToolBlockOpen(state)) {
      // Close tool block before text
      events.push({ type: "content_block_stop", index: state.contentBlockIndex })
      state.contentBlockIndex++
      state.contentBlockOpen = false
    }

    if (!state.contentBlockOpen) {
      events.push({
        type: "content_block_start",
        index: state.contentBlockIndex,
        content_block: { type: "text", text: "" },
      })
      state.contentBlockOpen = true
    }

    const contentDeltaEvent: AnthropicContentBlockDeltaEvent = {
      type: "content_block_delta",
      index: state.contentBlockIndex,
      delta: { type: "text_delta", text: textContent },
    }
    events.push(contentDeltaEvent)
    
    // Check for simulated tool calls in text (for models without native tool support)
    if (useToolSimulation && delta.content && hasSimulatedToolCalls(delta.content)) {
      // Extract tool calls from text
      const simulatedToolCalls = extractToolCallsFromText(delta.content)
      
      if (simulatedToolCalls.length > 0) {
        // Close current text block
        events.push({ type: "content_block_stop", index: state.contentBlockIndex })
        state.contentBlockIndex++
        state.contentBlockOpen = false
        
        // Add each tool call
        for (const toolCall of simulatedToolCalls) {
          const toolBlockIndex = state.contentBlockIndex
          
          // Tool use start
          const toolBlockStartEvent: AnthropicContentBlockStartEvent = {
            type: "content_block_start",
            index: toolBlockIndex,
            content_block: {
              type: "tool_use",
              id: toolCall.id,
              name: toolCall.name,
              input: {},
            },
          }
          events.push(toolBlockStartEvent)
          
          // Tool arguments (as JSON delta)
          const argsJson = JSON.stringify(toolCall.arguments)
          const toolDeltaEvent: AnthropicContentBlockDeltaEvent = {
            type: "content_block_delta",
            index: toolBlockIndex,
            delta: {
              type: "input_json_delta",
              partial_json: argsJson,
            },
          }
          events.push(toolDeltaEvent)
          
          // Stop tool block
          events.push({ type: "content_block_stop", index: toolBlockIndex })
          state.contentBlockIndex++
        }
      }
    }
  }

  // Native tool calls (for models with native support)
  if (delta.tool_calls) {
    for (const toolCall of delta.tool_calls) {
      if (toolCall.id && toolCall.function?.name) {
        // New tool call starting
        if (state.contentBlockOpen) {
          events.push({ type: "content_block_stop", index: state.contentBlockIndex })
          state.contentBlockIndex++
          state.contentBlockOpen = false
        }

        const anthropicBlockIndex = state.contentBlockIndex
        state.toolCalls[toolCall.index] = {
          id: toolCall.id,
          name: toolCall.function.name,
          anthropicBlockIndex,
        }

        const toolBlockStartEvent: AnthropicContentBlockStartEvent = {
          type: "content_block_start",
          index: anthropicBlockIndex,
          content_block: {
            type: "tool_use",
            id: toolCall.id,
            name: toolCall.function.name,
            input: {},
          },
        }
        events.push(toolBlockStartEvent)
        state.contentBlockOpen = true
      }

      if (toolCall.function?.arguments) {
        const toolCallInfo = state.toolCalls[toolCall.index]
        if (toolCallInfo) {
          const toolDeltaEvent: AnthropicContentBlockDeltaEvent = {
            type: "content_block_delta",
            index: toolCallInfo.anthropicBlockIndex,
            delta: {
              type: "input_json_delta",
              partial_json: toolCall.function.arguments,
            },
          }
          events.push(toolDeltaEvent)
        }
      }
    }
  }

  // Finish
  if (choice.finish_reason) {
    if (state.contentBlockOpen) {
      events.push({ type: "content_block_stop", index: state.contentBlockIndex })
      state.contentBlockOpen = false
    }

    const messageDeltaEvent: AnthropicMessageDeltaEvent = {
      type: "message_delta",
      delta: {
        stop_reason: mapOpenAIStopReasonToAnthropic(choice.finish_reason),
        stop_sequence: null,
      },
      usage: {
        input_tokens: chunk.usage?.prompt_tokens || 0,
        output_tokens: chunk.usage?.completion_tokens || 0,
      },
    }
    events.push(messageDeltaEvent)

    const messageStopEvent: AnthropicMessageStopEvent = { type: "message_stop" }
    events.push(messageStopEvent)
  }

  return events
}

function isToolBlockOpen(state: AnthropicStreamState): boolean {
  if (!state.contentBlockOpen) return false
  return Object.values(state.toolCalls).some(
    (tc) => tc.anthropicBlockIndex === state.contentBlockIndex,
  )
}

function mapOpenAIStopReasonToAnthropic(
  finishReason: string | null,
): AnthropicMessageDeltaEvent["delta"]["stop_reason"] {
  switch (finishReason) {
    case "stop":
      return "end_turn"
    case "length":
      return "max_tokens"
    case "tool_calls":
      return "tool_use"
    case "content_filter":
      return null
    default:
      return null
  }
}

/**
 * Reset tool simulation state for new request
 */
export function resetToolSimulation(): void {
  useToolSimulation = false
  toolSimulationTools = []
}
