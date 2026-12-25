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
  Commands.commands.agent.commands.list,
  Effect.fn("cli.agent.list")(function* (input) {
    const server = yield* ServerConnection.resolve()
    const client = OpenCode.make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) })
    const runtimeID = Option.getOrUndefined(input.runtimeID)
    const agents = yield* Effect.promise(() =>
      client.experimental.runtime.agents(runtimeID ? { runtimeID } : undefined),
    )
    if (agents.length === 0) {
      process.stdout.write("No agents reported" + EOL)
      return
    }
    const lines = agents.map(
      (agent) => `${agent.id.padEnd(18)} ${agent.runtimeID.padEnd(18)} ${agent.mode.padEnd(10)} ${agent.name}`,
    )
    process.stdout.write(lines.join(EOL) + EOL)
  }),
)
