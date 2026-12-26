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
  Commands.commands.agent.commands.run,
  Effect.fn("cli.agent.run")(function* (input) {
    const server = yield* ServerConnection.resolve()
    const client = OpenCode.make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) })
    const result = yield* Effect.promise(() =>
      client.experimental.runtime.run({
        prompt: input.prompt,
        cwd: process.cwd(),
        runtimeID: Option.getOrUndefined(input.runtimeID),
        agentID: Option.getOrUndefined(input.agentID),
        sessionID: Option.getOrUndefined(input.sessionID),
      }),
    )
    process.stdout.write(
      `[${result.runtimeID}] session=${result.sessionID} status=${result.status}` + EOL + result.output + EOL,
    )
  }),
)
