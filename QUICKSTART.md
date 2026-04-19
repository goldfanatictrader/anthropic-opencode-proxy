# 🚀 Quick Start Guide - Claude Code + OpenCode Proxy

## Status: ✅ READY TO USE

### Proxy Status
- **URL**: http://localhost:3456
- **Target**: https://opencode.ai/zen/go/v1/chat/completions  
- **Model**: kimi-k2.5 (via model mapping)
- **API Key**: Configured
- **PID**: Check with `lsof -ti:3456`

## 🎯 Launch Claude Code

### Option 1: Launcher Script (Recommended)
```bash
/tmp/anthropic-opencode-proxy/claude-with-proxy.sh
```

### Option 2: Environment Variables
```bash
export ANTHROPIC_BASE_URL=http://localhost:3456
export ANTHROPIC_AUTH_TOKEN=dummy-token-for-proxy
export ANTHROPIC_MODEL=claude-3-opus-20240229
claude
```

### Option 3: One-Liner
```bash
ANTHROPIC_BASE_URL=http://localhost:3456 ANTHROPIC_AUTH_TOKEN=dummy-token ANTHROPIC_MODEL=claude-3-opus-20240229 claude
```

## 🔧 Commands

### Start Proxy
```bash
cd /tmp/anthropic-opencode-proxy
npm start
```

### Stop Proxy
```bash
lsof -ti:3456 | xargs kill -9
```

### Check Proxy Status
```bash
curl http://localhost:3456/health
```

### View Logs
```bash
tail -f /tmp/anthropic-opencode-proxy/proxy-output.log
```

## 📊 Features

- ✅ Anthropic API → OpenCode translation
- ✅ Native tool calling (kimi-k2.5)
- ✅ Tool simulation (for models without native support)
- ✅ Reasoning/effort settings
- ✅ SSE streaming
- ✅ No auth conflicts

## 🔍 Testing

### Test Chat
```bash
curl -X POST http://localhost:3456/v1/messages \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-3-opus-20240229",
    "messages": [{"role": "user", "content": "Hello"}],
    "max_tokens": 256,
    "stream": true
  }'
```

### Test Tools
```bash
curl -X POST http://localhost:3456/v1/messages \
  -H "Content-Type: application/json" \
  -d '{
    "model": "claude-3-opus-20240229",
    "messages": [{"role": "user", "content": "What time is it?"}],
    "tools": [{"name": "get_time", "description": "Get current time", "input_schema": {"type": "object"}}],
    "stream": true
  }'
```

## 📁 Files

- Source: `/tmp/anthropic-opencode-proxy/src/`
- Config: `/tmp/anthropic-opencode-proxy/.env`
- Launcher: `/tmp/anthropic-opencode-proxy/claude-with-proxy.sh`
- Logs: `/tmp/anthropic-opencode-proxy/proxy-output.log`

## 🆘 Troubleshooting

### Port Already in Use
```bash
lsof -ti:3456 | xargs kill -9
```

### Proxy Not Responding
```bash
curl http://localhost:3456/health
# Restart if needed:
npm start
```

### Auth Conflict
Make sure to use `ANTHROPIC_AUTH_TOKEN` not `ANTHROPIC_API_KEY`

## 🎉 Enjoy!

Your Claude Code is now connected to OpenCode Zen Go (Kimi k2.5) via the proxy!
