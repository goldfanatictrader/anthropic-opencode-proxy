// Tool Simulation for Models Without Native Tool Support
// Inspired by Vercel AI SDK approach

import type { AnthropicTool } from "../routes/messages/anthropic-types.js"

/**
 * Generate system prompt that instructs model to use tools via text format
 */
export function generateToolSystemPrompt(tools: AnthropicTool[]): string {
  if (tools.length === 0) return ""

  const toolDescriptions = tools
    .map((tool, index) => {
      const params = JSON.stringify(tool.input_schema, null, 2)
      return `${index + 1}. ${tool.name}: ${tool.description || "No description"}
Parameters: ${params}`
    })
    .join("\n\n")

  return `
You have access to the following tools:

${toolDescriptions}

When you need to use a tool, respond with a JSON object in this exact format:
<tool_call>
{"name": "tool_name", "arguments": {"param1": "value1", "param2": "value2"}}
</tool_call>

You can make multiple tool calls if needed. After the tool results are provided, you will continue the conversation.

Important: Always wrap tool calls in <tool_call>...</tool_call> tags.
`.trim()
}

/**
 * Extract tool calls from model text response
 */
export function extractToolCallsFromText(text: string): Array<{
  id: string
  name: string
  arguments: Record<string, unknown>
}> {
  const toolCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }> = []
  const regex = /<tool_call>\s*(\{[\s\S]*?\})\s*<\/tool_call>/g
  let match
  let index = 0

  while ((match = regex.exec(text)) !== null) {
    try {
      const parsed = JSON.parse(match[1])
      toolCalls.push({
        id: generateToolCallId(index),
        name: parsed.name,
        arguments: parsed.arguments || {},
      })
      index++
    } catch (e) {
      console.error("Failed to parse tool call:", match[1], e)
    }
  }

  return toolCalls
}

/**
 * Remove tool call tags from text response
 */
export function removeToolCallsFromText(text: string): string {
  return text.replace(/<tool_call>[\s\S]*?<\/tool_call>/g, "").trim()
}

/**
 * Generate tool call ID
 */
function generateToolCallId(index: number): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
  let id = "toolu_"
  for (let i = 0; i < 12; i++) {
    id += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return `${id}_${index}`
}

/**
 * Check if text contains simulated tool calls
 */
export function hasSimulatedToolCalls(text: string): boolean {
  return /<tool_call>/.test(text)
}
