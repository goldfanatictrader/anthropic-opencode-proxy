#!/bin/bash

# Launch Claude Code with OpenCode Proxy
# Save this as: ~/claude-opencode.sh

# Ensure proxy is running
if ! curl -s http://localhost:3456/health > /dev/null 2>&1; then
    echo "⚠️  Proxy not running. Starting proxy..."
    cd ~/anthropic-opencode-proxy && npm start > /dev/null 2>&1 &
    sleep 3
    if ! curl -s http://localhost:3456/health > /dev/null 2>&1; then
        echo "❌ Failed to start proxy"
        echo "   Manual: cd ~/anthropic-opencode-proxy && npm start"
        exit 1
    fi
    echo "✅ Proxy started!"
fi

# Export environment variables for this session
export ANTHROPIC_BASE_URL="http://localhost:3456"
export ANTHROPIC_AUTH_TOKEN="dummy-token-for-proxy"
export ANTHROPIC_API_KEY="dummy-token-for-proxy"
export ANTHROPIC_MODEL="kimi-k2.5"

# Unset any conflicting tokens
unset ANTHROPIC_AUTH_TOKEN_PREVIOUS

echo "🚀 Launching Claude Code with OpenCode Proxy..."
echo "   Base URL: $ANTHROPIC_BASE_URL"
echo "   Model: $ANTHROPIC_MODEL"
echo ""

# Launch Claude
claude "$@"
