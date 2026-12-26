// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

import { EOL } from "node:os"
import { Effect, Option } from "effect"
import { OpenCode } from "@opencode/client"
import { Service } from "@opencode/client/effect/service"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { ServerConnection } from "../../../services/server-connection"

export default Runtime.handler(
  Commands.commands.runtime.commands.status,
  Effect.fn("cli.runtime.status")(function* (input) {
    const server = yield* ServerConnection.resolve()
    const client = OpenCode.make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) })
    const runtimeID = Option.getOrUndefined(input.runtimeID)
    const items = yield* Effect.promise(() =>
      client.experimental.runtime.status(runtimeID ? { runtimeID } : undefined),
    )
    if (items.length === 0) {
      process.stdout.write("No matching runtime found" + EOL)
      return
    }
    const lines = items.map(
      (item) =>
        `${item.runtimeID.padEnd(18)} ${item.status.padEnd(12)} active=${item.activeSessions}  ${item.message ?? ""}`,
    )
    process.stdout.write(lines.join(EOL) + EOL)
  }),
)
