# Streaming Architecture Documentation

## 🌊 How Streaming Works

### Data Flow

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  Claude Code │────▶│     Proxy    │────▶│  OpenCode    │────▶│   Kimi k2.5  │
│   (Client)   │     │ (Translator) │     │    API       │     │    (Model)   │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
       │                    │                    │                    │
       │ 1. POST /v1/m      │ 2. POST /v1/cha  │ 3. Stream chunks   │ 4. Generate
       │    stream=true     │    t/completions   │    (SSE)           │    token by
       │    messages: [...] │    messages: [...] │                    │    token
       │                    │                    │                    │
       │                    │◀───data: {...}─────│                    │
       │◀──event: msg_start──│                    │                    │
       │◀──event: block_sta──│                   │                    │
       │◀──event: text_delta──│                   │                    │
       │◀──event: text_delta──│                   │                    │
       │◀──... (real-time)   │                   │                    │
       │◀──event: msg_stop───│◀───data: [DONE]───│◀───────────────────│
```

## 📡 SSE (Server-Sent Events) Format

### Event Types

#### 1. `message_start`
```
event: message_start
data: {"type":"message_start","message":{"id":"...","role":"assistant",...}}
```

#### 2. `content_block_start` (text)
```
event: content_block_start
data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}
```

#### 3. `content_block_delta` (text)
```
event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hello"}}
```

#### 4. `content_block_start` (tool_use)
```
event: content_block_start
data: {"type":"content_block_start","index":1,"content_block":{"type":"tool_use","id":"toolu_abc","name":"get_time","input":{}}}
```

#### 5. `content_block_delta` (tool input)
```
event: content_block_delta
data: {"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"{}"}}
```

#### 6. `content_block_stop`
```
event: content_block_stop
data: {"type":"content_block_stop","index":0}
```

#### 7. `message_delta`
```
event: message_delta
data: {"type":"message_delta","delta":{"stop_reason":"tool_use"},"usage":{...}}
```

#### 8. `message_stop`
```
event: message_stop
data: {"type":"message_stop"}
```

## 🔧 Implementation Details

### Reading Stream (Proxy Side)

```typescript
const reader = response.body?.getReader()
while (true) {
  const { done, value } = await reader.read()
  if (done) break
  
  buffer += new TextDecoder().decode(value)
  const lines = buffer.split("\n")
  buffer = lines.pop() || ""
  
  for (const line of lines) {
    if (line.startsWith("data: ")) {
      const data = line.slice(6)
      if (data === "[DONE]") return
      
      const chunk = JSON.parse(data)
      const events = translateChunkToAnthropicEvents(chunk, state)
      
      for (const event of events) {
        await stream.writeSSE({
          event: event.type,
          data: JSON.stringify(event),
        })
      }
    }
  }
}
```

### Writing SSE (Hono)

```typescript
return streamSSE(c, async (stream) => {
  for (const event of events) {
    await stream.writeSSE({
      event: event.type,     // e.g., "content_block_delta"
      data: JSON.stringify(event),
    })
  }
})
```

## ⚡ Real-Time Example

### Request
```bash
curl -N -X POST http://localhost:3456/v1/messages \
  -H "Content-Type: application/json" \
  -d '{
    "model": "kimi-k2.5",
    "messages": [{"role": "user", "content": "Hi"}],
    "stream": true
  }'
```

### Response Timeline

```
T+0ms   event: message_start
T+10ms  event: content_block_start
T+50ms  event: content_block_delta (text: "Hello")
T+100ms event: content_block_delta (text: "!")
T+150ms event: content_block_delta (text: " How")
T+200ms event: content_block_delta (text: " can")
T+250ms event: content_block_delta (text: " I")
T+300ms event: content_block_delta (text: " help")
T+350ms event: content_block_delta (text: " you")
T+400ms event: content_block_delta (text: "?")
T+450ms event: content_block_stop
T+500ms event: message_delta
T+550ms event: message_stop
```

## 🎯 Key Features

1. **Real-time**: Data arrives as soon as model generates it
2. **Token-by-token**: Each word/chunk sent separately
3. **Efficient**: No waiting for full response
4. **Compatible**: Anthropic SSE format
5. **Reasoning support**: Handles kimi-k2.5 reasoning content

## 🔍 Debugging

### View Raw Stream
```bash
curl -N http://localhost:3456/v1/messages \
  -H "Content-Type: application/json" \
  -d '{"model":"kimi-k2.5","messages":[{"role":"user","content":"Test"}],"stream":true}'
```

### Check Events Only
```bash
curl -N ... 2>&1 | grep "^event:"
```

### Check Data Only  
```bash
curl -N ... 2>&1 | grep "^data:"
```
