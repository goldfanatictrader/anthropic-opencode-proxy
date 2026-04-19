# Anthropic → OpenCode Proxy

> A proxy that translates Anthropic API requests to OpenCode Zen Go API, enabling Claude Code to use Kimi AI models.

## 🎯 Overview

This proxy allows you to use **Claude Code** (Anthropic's CLI) with **Kimi AI** models (via OpenCode's Zen Go API) instead of Anthropic's native API. It translates Anthropic API format to OpenAI-compatible format that OpenCode uses.

## ✨ Features

- ✅ **Full Anthropic API Compatibility** - Works with Claude Code seamlessly
- ✅ **Streaming Support** - Real-time SSE (Server-Sent Events) streaming
- ✅ **Tool Calling** - Full support for Bash, Edit, Glob, and other tools
- ✅ **Thinking/Reasoning Models** - Special handling for Kimi k2.5's reasoning content
- ✅ **Tool Simulation** - For models without native tool support
- ✅ **No Auth Conflicts** - Uses proper environment variable setup

## 🚀 Quick Start

### 1. Clone and Setup

```bash
git clone https://github.com/YOUR_USERNAME/anthropic-opencode-proxy.git
cd anthropic-opencode-proxy
npm install
```

### 2. Configure API Key

Edit `.env` file or set environment variable:

```bash
export OPENCODE_API_KEY="sk-opencode-YOUR-API-KEY-HERE"
```

### 3. Start Proxy

```bash
npm start
```

### 4. Launch Claude Code

```bash
export ANTHROPIC_BASE_URL=http://localhost:3456
export ANTHROPIC_AUTH_TOKEN=dummy-token-for-proxy
export ANTHROPIC_MODEL=kimi-k2.5
claude
```

Or use the launcher script:

```bash
./claude-opencode.sh
```

## 📋 Requirements

- Node.js 18+ 
- OpenCode API Key ([Get one here](https://opencode.ai))
- Claude Code installed

## 🏗️ Architecture

```
Claude Code ──► Proxy ──► OpenCode Zen Go ──► Kimi k2.5
(Anthropic API) (Translate) (OpenAI API)     (Model)
```

### Translation Flow

1. **Request**: Claude Code sends Anthropic format request
2. **Translate**: Proxy converts to OpenAI format
3. **Upstream**: Send to OpenCode API
4. **Generate**: Kimi k2.5 generates response
5. **Downstream**: Receive streaming chunks
6. **Translate**: Convert back to Anthropic format
7. **Response**: Stream to Claude Code

## 🔧 Configuration

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENCODE_API_KEY` | ✅ | Your OpenCode API key |
| `OPENCODE_ENDPOINT` | ❌ | API endpoint (default: https://opencode.ai/zen/go/v1/chat/completions) |
| `PROXY_PORT` | ❌ | Proxy port (default: 3456) |
| `LOG_LEVEL` | ❌ | Logging level (default: info) |

### Model Mapping

The proxy exposes actual OpenCode models:

- `kimi-k2.5` - Kimi k2.5 (default)
- `kimi-k2-thinking` - Kimi k2.5 with thinking
- `kimi-k2` - Kimi k2 (base model)
- `gpt-4` - GPT-4 via OpenCode
- `gpt-4-turbo` - GPT-4 Turbo
- `gpt-3.5-turbo` - GPT-3.5 Turbo

## 🛠️ Technical Details

### Supported Endpoints

- `GET /health` - Health check
- `GET /v1/models` - List available models
- `POST /v1/messages` - Chat completion (streaming & non-streaming)

### Streaming Format

Uses Server-Sent Events (SSE) with Anthropic-compatible event types:

```
event: message_start
event: content_block_start
event: content_block_delta
event: content_block_stop
event: message_delta
event: message_stop
```

### Special Handling for Kimi k2.5

Kimi k2.5 is a "thinking model" that returns reasoning content separately:

**Problem**: Returns `content: ""` but `reasoning: "text"`
**Solution**: Proxy uses `delta.content || delta.reasoning` for text content

**Problem**: Tool calls need `reasoning_content` field
**Solution**: Proxy sets `reasoning_content` instead of `content` for tool messages

## 📝 Project Structure

```
anthropic-opencode-proxy/
├── src/
│   ├── lib/
│   │   ├── config.ts              # Model configuration
│   │   └── tool-simulation.ts       # Tool simulation logic
│   ├── routes/messages/
│   │   ├── translation.ts         # Core translation layer
│   │   ├── handler.ts             # Request handlers
│   │   ├── anthropic-types.ts     # Anthropic type definitions
│   │   └── openai-types.ts        # OpenAI type definitions
│   ├── server.ts                  # Hono server setup
│   └── start.ts                   # CLI entry point
├── dist/                          # Compiled JavaScript
├── .env                           # Environment configuration
├── claude-opencode.sh             # Launcher script
└── package.json
```

## 🐛 Troubleshooting

### Port Already in Use

```bash
lsof -ti:3456 | xargs kill -9
```

### Proxy Not Responding

```bash
curl http://localhost:3456/health
```

### API Key Issues

Ensure `OPENCODE_API_KEY` is set correctly in `.env` or environment.

### Model Not Found

Check available models:

```bash
curl http://localhost:3456/v1/models
```

## 🤝 Contributing

Feel free to fork, modify, and improve! This is a personal project that grew from a specific need.

## 🙏 Credits

- Based on the architecture from [copilot-api](https://github.com/ericc-ch/copilot-api) by Eric Chan
- Uses [Hono](https://hono.dev/) web framework
- [OpenCode](https://opencode.ai) for the API
- [Kimi AI](https://www.moonshot.cn/) by Moonshot AI

## 📄 License

MIT License - Feel free to use and modify as needed!

## 🎉 Success

Enjoy using Claude Code with Kimi AI through OpenCode! 🚀

---

**Status**: ✅ Production Ready  
**Version**: 2.0.0  
**Last Updated**: April 2026
