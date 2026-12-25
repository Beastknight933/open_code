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
  Commands.commands.runtime.commands.list,
  Effect.fn("cli.runtime.list")(function* () {
    const server = yield* ServerConnection.resolve()
    const client = OpenCode.make({ baseUrl: server.endpoint.url, headers: Service.headers(server.endpoint) })
    const result = yield* Effect.promise(() => client.experimental.runtime.list())
    const lines = result.data.map((rt) => {
      const marker = rt.isSelected ? "*" : " "
      const commit = rt.pinnedCommit ? ` @${rt.pinnedCommit.slice(0, 10)}` : ""
      return `${marker} ${rt.id.padEnd(18)} ${rt.health.status.padEnd(12)} v${rt.version}${commit}  ${rt.name}`
    })
    process.stdout.write(lines.join(EOL) + EOL)
  }),
)
