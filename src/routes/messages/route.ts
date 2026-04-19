import { Hono } from "hono"
import { handleCompletion } from "./handler.js"

export const messageRoutes = new Hono()

messageRoutes.post("/", async (c) => {
  try {
    return await handleCompletion(c)
  } catch (error) {
    console.error("Error handling completion:", error)
    return c.json(
      {
        error: {
          type: "internal_error",
          message: error instanceof Error ? error.message : "Unknown error",
        },
      },
      500,
    )
  }
})
