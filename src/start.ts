#!/usr/bin/env node

import { defineCommand } from "citty"
import clipboard from "clipboardy"
import consola from "consola"
import { serve } from "@hono/node-server"
import { config } from "./lib/config.js"
import { app } from "./server.js"

interface RunServerOptions {
  port: number
  verbose: boolean
  claudeCode: boolean
}

export async function runServer(options: RunServerOptions): Promise<void> {
  if (options.verbose) {
    consola.level = 5
    consola.info("Verbose logging enabled")
  }

  // Validate config
  if (!config.opencodeApiKey || config.opencodeApiKey.includes("YOUR-API-KEY")) {
    consola.error("❌ OpenCode API key not configured!")
    consola.info("Please set OPENCODE_API_KEY environment variable")
    consola.info("Or edit src/lib/config.ts with your actual API key")
    process.exit(1)
  }

  consola.info(`🔑 Using OpenCode API key: ${config.opencodeApiKey.slice(0, 20)}...`)
  consola.info(`🎯 Target endpoint: ${config.opencodeEndpoint}`)
  consola.info(`🤖 Available models: ${config.availableModels.join(", ")}`)

  const serverUrl = `http://localhost:${options.port}`

  if (options.claudeCode) {
    consola.log("")
    consola.info("🎯 Configure Claude Code to use OpenCode models")
    consola.log("")

    // Let user select ACTUAL OpenCode models (not disguised)
    // This is the KEY to avoiding deprecation warnings!
    const selectedModel = await consola.prompt(
      "Select main model:",
      {
        type: "select",
        options: config.availableModels,
      },
    )

    const selectedSmallModel = await consola.prompt(
      "Select small/fast model:",
      {
        type: "select",
        options: config.availableModels,
      },
    )

    // Generate command with ACTUAL model names
    const envVars = {
      ANTHROPIC_BASE_URL: serverUrl,
      ANTHROPIC_AUTH_TOKEN: "dummy-token-for-proxy",
      // Use ACTUAL OpenCode model names - no disguising!
      ANTHROPIC_MODEL: selectedModel,
      ANTHROPIC_DEFAULT_SONNET_MODEL: selectedModel,
      ANTHROPIC_SMALL_FAST_MODEL: selectedSmallModel,
      ANTHROPIC_DEFAULT_HAIKU_MODEL: selectedSmallModel,
      DISABLE_NON_ESSENTIAL_MODEL_CALLS: "1",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    }

    const envString = Object.entries(envVars)
      .map(([key, value]) => `${key}="${value}"`)
      .join(" ")

    const command = `${envString} claude`

    try {
      clipboard.writeSync(command)
      consola.success("📋 Command copied to clipboard!")
    } catch {
      consola.warn("⚠️  Failed to copy to clipboard")
    }

    consola.log("")
    consola.box(`Run this command to start Claude Code:\n\n${command}`)
    consola.log("")
    consola.info(`✅ Using model: ${selectedModel} (actual OpenCode model)`)
    consola.info(`✅ No deprecation warnings because we're using real model IDs!`)
    consola.log("")
  }

  consola.box(`🌐 Proxy server starting at ${serverUrl}`)
  consola.info("Available endpoints:")
  consola.info("  • GET  /health           - Health check")
  consola.info("  • GET  /v1/models        - List models (OpenCode models exposed as-is)")
  consola.info("  • POST /v1/messages        - Chat completion")
  consola.log("")

  serve({
    fetch: app.fetch,
    port: options.port,
  })
}

export const start = defineCommand({
  meta: {
    name: "start",
    description: "Start the Anthropic → OpenCode proxy server",
  },
  args: {
    port: {
      alias: "p",
      type: "string",
      default: "3456",
      description: "Port to listen on",
    },
    verbose: {
      alias: "v",
      type: "boolean",
      default: false,
      description: "Enable verbose logging",
    },
    "claude-code": {
      alias: "c",
      type: "boolean",
      default: false,
      description: "Generate Claude Code launch command with model selection",
    },
  },
  run({ args }) {
    return runServer({
      port: Number.parseInt(args.port, 10),
      verbose: args.verbose,
      claudeCode: args["claude-code"],
    })
  },
})
