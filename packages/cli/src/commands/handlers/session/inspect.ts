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
  Commands.commands.session.commands.inspect,
  Effect.fn("cli.session.inspect")(function* (input) {
    const server = yield* ServerConnection.resolve()
    const client = OpenCode.make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) })
    const info = yield* Effect.promise(() =>
      client.experimental.runtime.sessionInspect({ sessionID: input.sessionID }),
    )
    process.stdout.write(JSON.stringify(info, null, 2) + EOL)
  }),
)
