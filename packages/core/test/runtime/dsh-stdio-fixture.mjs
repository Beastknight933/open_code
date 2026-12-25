// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933
// Protocol-conformant stdio JSON-RPC fixture mimicking deepseek-ai/deepseek-harness
// commit e018ed8b99eca2bef24dcd5299146e4e9ab002c4 (0.4.0-alpha.1) for real subprocess testing.

import readline from "node:readline"

const rl = readline.createInterface({ input: process.stdin })
const mode = process.env.DSH_TEST_MODE ?? "normal"
let nextId = 10_000
const pending = new Map()

function send(frame) {
  process.stdout.write(`${JSON.stringify(frame)}\n`)
}

function requestClient(method, params) {
  return new Promise((resolve) => {
    const id = nextId++
    pending.set(id, resolve)
    send({ jsonrpc: "2.0", id, method, params })
  })
}

rl.on("line", async (line) => {
  const trimmed = line.trim()
  if (!trimmed) return
  const msg = JSON.parse(trimmed)

  if (typeof msg.id === "number" && !msg.method) {
    const cb = pending.get(msg.id)
    if (cb) {
      pending.delete(msg.id)
      cb(msg.result)
    }
    return
  }

  if (msg.method === "initialize") {
    send({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        serverInfo: {
          name: "deepseek-harness-sdk-runtime",
          version: "0.4.0-alpha.1-fixture",
        },
      },
    })
    return
  }

  if (msg.method === "session/resume") {
    send({ jsonrpc: "2.0", id: msg.id, result: {} })
    return
  }

  if (msg.method === "session/prompt") {
    const sessionId = msg.params.sessionId
    const promptText = msg.params.contentBlocks?.map((b) => b.text ?? "").join("") ?? ""
    send({ jsonrpc: "2.0", id: msg.id, result: { messageId: `msg_${Date.now()}` } })

    if (mode === "crash-on-prompt") {
      process.stderr.write("simulated fatal runtime crash\n")
      process.exit(42)
      return
    }

    if (promptText.includes("[HANG]")) {
      return
    }

    setTimeout(async () => {
      send({ jsonrpc: "2.0", method: "session.status", params: { sessionId, status: "running" } })
      let approvalNote = ""
      if (promptText.includes("[ASK_READ_OUTSIDE]")) {
        const res = await requestClient("approval/request", {
          sessionId,
          toolName: "read",
          callId: "call_outside",
          reason: "../../secret.env",
        })
        approvalNote = `approval=${res?.outcome ?? "none"}`
      } else if (promptText.includes("[ASK_SAFE_ACTION]")) {
        const res = await requestClient("approval/request", {
          sessionId,
          toolName: "custom_safe",
          callId: "call_safe",
          reason: "src/index.ts",
        })
        approvalNote = `approval=${res?.outcome ?? "none"}`
      }

      send({
        jsonrpc: "2.0",
        method: "session.event",
        params: {
          sessionId,
          event: {
            type: "tool/call",
            toolName: "fixture_echo",
          },
        },
      })
      send({
        jsonrpc: "2.0",
        method: "session.event",
        params: {
          sessionId,
          event: {
            type: "assistant/message",
            data: {
              content: [{ type: "text", text: `DSH:${promptText}${approvalNote ? `|${approvalNote}` : ""}` }],
              usage: { inputTokens: 11, outputTokens: 7, cacheReadTokens: 3, cacheWriteTokens: 1, reasoningTokens: 2 },
            },
          },
        },
      })
      send({ jsonrpc: "2.0", method: "session.status", params: { sessionId, status: "idle" } })
      const waitReq = pending.get(`wait:${sessionId}`)
      if (waitReq) {
        pending.delete(`wait:${sessionId}`)
        waitReq()
      } else {
        pending.set(`done:${sessionId}`, true)
      }
    }, 20)
    return
  }

  if (msg.method === "session/wait") {
    const sessionId = msg.params.sessionId
    if (pending.get(`done:${sessionId}`)) {
      pending.delete(`done:${sessionId}`)
      send({ jsonrpc: "2.0", id: msg.id, result: {} })
      return
    }
    pending.set(`wait:${sessionId}`, () => {
      send({ jsonrpc: "2.0", id: msg.id, result: {} })
    })
    return
  }

  if (msg.method === "shutdown") {
    send({ jsonrpc: "2.0", id: msg.id, result: {} })
    process.exit(0)
  }
})
