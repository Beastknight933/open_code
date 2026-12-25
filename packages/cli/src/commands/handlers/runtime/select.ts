// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

import { EOL } from "node:os"
import { Effect } from "effect"
import { OpenCode } from "@opencode/client"
import { Service } from "@opencode/client/effect/service"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { ServerConnection } from "../../../services/server-connection"

export default Runtime.handler(
  Commands.commands.runtime.commands.select,
  Effect.fn("cli.runtime.select")(function* (input) {
    const server = yield* ServerConnection.resolve()
    const client = OpenCode.make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) })
    const selected = yield* Effect.promise(() =>
      client.experimental.runtime.select({ runtimeID: input.runtimeID }),
    )
    process.stdout.write(`Selected default runtime: ${selected.id} (${selected.health.status})` + EOL)
  }),
)
