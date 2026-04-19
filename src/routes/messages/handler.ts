import type { Context } from "hono"
import { streamSSE } from "hono/streaming"
import consola from "consola"
import { config } from "../../lib/config.js"
import type { AnthropicMessagesPayload, AnthropicStreamState } from "./anthropic-types.js"
import { 
  translateChunkToAnthropicEvents, 
  translateToOpenAI,
  resetToolSimulation 
} from "./translation.js"

export async function handleCompletion(c: Context) {
  // Reset tool simulation state for new request
  resetToolSimulation()
  
  const payload = await c.req.json<AnthropicMessagesPayload>()
  consola.debug("Anthropic request:", JSON.stringify(payload, null, 2))

  // Translate to OpenAI format
  const openaiPayload = translateToOpenAI(payload)
  
  // TEMPORARY DEBUG: Always log the payload
  console.log("[DEBUG] OpenAI payload sent to OpenCode:", JSON.stringify(openaiPayload, null, 2))

  // Call OpenCode API
  const response = await fetch(config.opencodeEndpoint, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${config.opencodeApiKey}`,
      "Content-Type": "application/json",
      "Accept": "text/event-stream",
    },
    body: JSON.stringify(openaiPayload),
  })

  if (!response.ok) {
    const errorText = await response.text()
    console.error("[ERROR] OpenCode API error:", errorText)
    console.error("[ERROR] Request payload:", JSON.stringify(openaiPayload).slice(0, 1000))
    return c.json(
      {
        error: {
          type: "api_error",
          message: `OpenCode API error: ${response.status} ${response.statusText} - ${errorText}`,
        },
      },
      response.status as any,
    )
  }

  // Handle non-streaming response
  if (!payload.stream) {
    const data = await response.json() as any
    console.log("[DEBUG] Non-streaming response:", JSON.stringify(data).slice(0, 500))
    
    // Convert OpenAI response to Anthropic format
    const anthropicResponse = {
      id: data.id,
      type: "message",
      role: "assistant",
      content: [
        {
          type: "text",
          text: data.choices?.[0]?.message?.content || data.choices?.[0]?.message?.reasoning || "",
        },
      ],
      model: payload.model,
      stop_reason: data.choices?.[0]?.finish_reason === "stop" ? "end_turn" : null,
      stop_sequence: null,
      usage: {
        input_tokens: data.usage?.prompt_tokens || 0,
        output_tokens: data.usage?.completion_tokens || 0,
      },
    }
    
    return c.json(anthropicResponse)
  }

  // Stream response
  return streamSSE(c, async (stream) => {
    const streamState: AnthropicStreamState = {
      messageStartSent: false,
      contentBlockIndex: 0,
      contentBlockOpen: false,
      toolCalls: {},
    }

    const reader = response.body?.getReader()
    if (!reader) {
      throw new Error("No response body")
    }

    let buffer = ""

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += new TextDecoder().decode(value)
        const lines = buffer.split("\n")
        buffer = lines.pop() || ""

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue

          const data = line.slice(6)

          if (data === "[DONE]") {
            consola.debug("Stream complete")
            return
          }

          try {
            const chunk = JSON.parse(data)
            const chunkStr = JSON.stringify(chunk)
            // Show full chunk if small, or first 500 chars if large
            console.log("[DEBUG] Chunk:", chunkStr.length < 500 ? chunkStr : chunkStr.slice(0, 500) + "...")
            const events = translateChunkToAnthropicEvents(chunk, streamState)

            for (const event of events) {
              consola.debug("Sending event:", event.type)
              await stream.writeSSE({
                event: event.type,
                data: JSON.stringify(event),
              })
            }
          } catch (e) {
            consola.warn("Failed to parse chunk:", e)
          }
        }
      }
    } finally {
      reader.releaseLock()
    }
  })
}
