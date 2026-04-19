import { Hono } from "hono"
import { cors } from "hono/cors"
import { logger } from "hono/logger"
import { config } from "./lib/config.js"
import { messageRoutes } from "./routes/messages/route.js"

export const app = new Hono()

// Middleware
app.use(cors())
app.use(logger())

// Health check
app.get("/health", (c) => {
  return c.json({
    status: "ok",
    service: "anthropic-opencode-proxy",
    version: "2.0.0",
  })
})

// Anthropic API routes
app.route("/v1/messages", messageRoutes)

// Models endpoint - Expose ACTUAL OpenCode models (not disguised)
app.get("/v1/models", (c) => {
  const models = config.availableModels.map((modelId) => ({
    id: modelId,
    object: "model",
    created: 0,
    owned_by: "opencode",
  }))

  return c.json({
    object: "list",
    data: models,
  })
})
