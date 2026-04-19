# Anthropic → OpenCode Proxy v2

> Proxy yang translate Anthropic API ke OpenCode Zen Go API dengan **Tool Simulation** untuk model tanpa native tool support

## ✨ Features Baru

### 🔧 Tool Simulation (Yang Anda Request)

Untuk model yang **tidak support native tool calling**, proxy sekarang bisa:

1. **Inject tool definitions ke system prompt** sebagai instruksi teks
2. **Parse tool calls dari response** model menggunakan format:
   ```
   <tool_call>
   {"name": "tool_name", "arguments": {"param": "value"}}
   </tool_call>
   ```
3. **Extract dan format** sebagai proper Anthropic `tool_use` blocks

**Contoh System Prompt yang di-generate:**
```
You have access to the following tools:

1. read_file: Read a file
Parameters: {"type": "object", "properties": {"path": {"type": "string"}}}

When you need to use a tool, respond with a JSON object in this exact format:
<tool_call>
{"name": "tool_name", "arguments": {"param1": "value1"}}
</tool_call>
```

## 🏗️ Architecture Final

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         ANTHROPIC → OPENCODE PROXY                     │
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │                    Request Processing                           │  │
│  │                                                                  │  │
│  │  1. Terima Anthropic Request                                   │  │
│  │     - Model name (e.g., claude-3-opus-20240229)                 │  │
│  │     - Messages                                                  │  │
│  │     - Tools (jika ada)                                          │  │
│  │                                                                  │  │
│  │  2. Check Model Capabilities                                    │  │
│  │     ├─ supportsTools: true → Native tool translation            │  │
│  │     └─ supportsTools: false → Tool Simulation                  │  │
│  │                                                                  │  │
│  │  3. Translate ke OpenAI Format:                                   │  │
│  │     ├─ Native: Kirim tools parameter                           │  │
│  │     └─ Simulation: Inject tool prompt ke system message        │  │
│  └────────────────────────────────────────────────────────────────┘  │
│                                    │                                     │
│                                    ▼                                     │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │                   Response Processing                           │  │
│  │                                                                  │  │
│  │  4. Terima OpenAI Response Stream                               │  │
│  │                                                                  │  │
│  │  5. Check Response Type:                                          │  │
│  │     ├─ Native tool_calls → Translate ke Anthropic format       │  │
│  │     └─ Simulated (text dengan <tool_call>) → Parse & extract   │  │
│  │                                                                  │  │
│  │  6. Return Anthropic Stream Events:                              │  │
│  │     - message_start                                             │  │
│  │     - content_block_start (text/tool_use)                       │  │
│  │     - content_block_delta                                      │  │
│  │     - content_block_stop                                       │  │
│  │     - message_stop                                              │  │
│  └────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

## 📋 Model Capabilities Config

```typescript
// Model dengan native tool support
"kimi-k2.5": {
  supportsTools: true,
  supportsReasoning: true,
  supportsVision: true,
}

// Model tanpa tool support (menggunakan simulation)
"kimi-k2": {
  supportsTools: false,
  supportsReasoning: false,
  supportsVision: false,
}

"gpt-3.5-turbo": {
  supportsTools: false, // Akan menggunakan simulation
  supportsReasoning: false,
  supportsVision: false,
}
```

## 🔄 Flow Tool Simulation

### Request Flow (Model tanpa native tools):

```
Claude Code Request:
{
  "model": "claude-3-opus-20240229",
  "tools": [{"name": "read_file", ...}],
  "messages": [...]
}

         ↓ (mapped to kimi-k2 yang tidak support tools)

Proxy Inject Tool Prompt ke System:
{
  "model": "kimi-k2",
  "messages": [
    {
      "role": "system",
      "content": "You have access to tools... <tool_call> format..."
    },
    ...user messages
  ]
  // NO tools parameter!
}

         ↓

OpenCode Zen Go → Kimi k2
```

### Response Flow (Model mengembalikan tool calls dalam teks):

```
Kimi k2 Response:
"I'll read the file for you. <tool_call>{"name": "read_file", "arguments": {"path": "/tmp/test.txt"}}</tool_call>"

         ↓

Proxy Parse dan Extract:
1. Detect <tool_call> tags
2. Parse JSON: {"name": "read_file", "arguments": {...}}
3. Generate tool_use ID: toolu_abc123

         ↓

Anthropic Stream Events:
event: content_block_start
{"type": "text", "text": "I'll read the file for you."}

event: content_block_start
{"type": "tool_use", "id": "toolu_abc123", "name": "read_file", "input": {}}

event: content_block_delta
{"type": "input_json_delta", "partial_json": "{\"path\": \"/tmp/test.txt\"}"}

event: content_block_stop
```

## 🚀 Penggunaan

### 1. Configure API Key

```bash
export OPENCODE_API_KEY="sk-opencode-your-actual-key"
```

### 2. Jalankan Proxy

```bash
npm install
npm run dev
```

### 3. Claude Code dengan Tool Simulation

```bash
# Generate command
npm run claude-code

# Atau manual:
ANTHROPIC_BASE_URL=http://localhost:3456 \
ANTHROPIC_AUTH_TOKEN=dummy-token-for-proxy \
ANTHROPIC_MODEL=claude-3-opus-20240229 \
claude
```

### 4. Test Tool Simulation

Kirim request dengan tools ke model yang tidak support native tools:

```bash
curl -X POST http://localhost:3456/v1/messages \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-3-opus-20240229",  // mapped to kimi-k2 (no native tools)
    "messages": [{"role": "user", "content": "Read file /tmp/test.txt"}],
    "tools": [{
      "name": "read_file",
      "description": "Read a file",
      "input_schema": {
        "type": "object",
        "properties": {"path": {"type": "string"}},
        "required": ["path"]
      }
    }],
    "max_tokens": 1024,
    "stream": true
  }'
```

Proxy akan:
1. Log: `[Proxy] Model kimi-k2 doesn't support tools natively, using simulation`
2. Inject tool prompt ke system message
3. Parse response dan extract tool calls
4. Return sebagai proper Anthropic `tool_use` blocks

## 📝 File Structure

```
src/
├── lib/
│   ├── config.ts              # Model capabilities
│   └── tool-simulation.ts     # ⭐ Tool simulation logic
├── routes/messages/
│   ├── translation.ts         # ⭐ Updated dengan tool simulation
│   ├── handler.ts
│   ├── anthropic-types.ts
│   └── openai-types.ts
└── ...
```

## 🎯 Key Features

| Feature | Status |
|---------|--------|
| Native Tool Support | ✅ Untuk model seperti kimi-k2.5 |
| Tool Simulation | ✅ Untuk model tanpa native support |
| Reasoning/Effort | ✅ Budget tokens mapping |
| Streaming | ✅ SSE dengan proper events |
| Auth Conflict Fix | ✅ ANTHROPIC_AUTH_TOKEN=dummy |

## 🧪 Testing Tool Simulation

```bash
# 1. Start proxy
npm run dev

# 2. In another terminal, test dengan curl:
curl -N http://localhost:3456/v1/messages \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-3-opus-20240229",
    "messages": [{"role": "user", "content": "What files are here?"}],
    "tools": [{
      "name": "bash",
      "description": "Run bash command",
      "input_schema": {
        "type": "object",
        "properties": {"command": {"type": "string"}},
        "required": ["command"]
      }
    }],
    "max_tokens": 1024,
    "stream": true
  }'

# 3. Watch console logs untuk melihat:
#    - "Using simulation for X tool(s)"
#    - Tool calls being extracted
```

## 🙏 Credits

- Based on [copilot-api](https://github.com/ericc-ch/copilot-api) architecture
- Tool simulation inspired by Vercel AI SDK approach

---

**Siap digunakan dengan tool simulation!** 🎉
