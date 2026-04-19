#!/usr/bin/env node

import { defineCommand, runMain } from "citty"

import { start } from "./start.js"

const main = defineCommand({
  meta: {
    name: "anthropic-opencode-proxy",
    description: "Anthropic API proxy for OpenCode Zen Go (Kimi k2.5)",
  },
  subCommands: { start },
})

await runMain(main)
