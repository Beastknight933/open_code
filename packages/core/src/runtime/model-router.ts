// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

export * as ModelRouter from "./model-router.js"

import type { AgentRuntime } from "@opencode/schema/runtime"

export interface ModelCandidate {
  readonly providerID: string
  readonly modelID: string
  readonly tools: boolean
  readonly streaming: boolean
  readonly contextWindow: number
  readonly inputCostPerMillion?: number
  readonly available: boolean
  readonly supportedRuntimes?: ReadonlyArray<string>
}

/**
 * Capability-aware deterministic model router. Contains zero hardcoded provider
 * names and returns explicit scoring reasons for every selection.
 */
export function selectModel(
  candidates: ReadonlyArray<ModelCandidate>,
  criteria: AgentRuntime.ModelRoutingCriteria = {},
): AgentRuntime.ModelSelectionResult | undefined {
  const scored: AgentRuntime.ModelSelectionResult[] = []

  for (const candidate of candidates) {
    if (!candidate.available) continue
    if (criteria.requiresTools && !candidate.tools) continue
    if (criteria.requiresStreaming && !candidate.streaming) continue
    if (criteria.minContextWindow !== undefined && candidate.contextWindow < criteria.minContextWindow) continue
    if (
      criteria.maxCostPerMillionInput !== undefined &&
      candidate.inputCostPerMillion !== undefined &&
      candidate.inputCostPerMillion > criteria.maxCostPerMillionInput
    ) {
      continue
    }
    if (
      criteria.runtimeID &&
      candidate.supportedRuntimes &&
      candidate.supportedRuntimes.length > 0 &&
      !candidate.supportedRuntimes.includes(criteria.runtimeID)
    ) {
      continue
    }

    const reasons: string[] = []
    let score = 0

    if (criteria.preferredProvider && candidate.providerID === criteria.preferredProvider) {
      score += 50
      reasons.push(`matches preferred provider "${criteria.preferredProvider}"`)
    }
    if (criteria.preferredModel && candidate.modelID === criteria.preferredModel) {
      score += 100
      reasons.push(`matches preferred model "${criteria.preferredModel}"`)
    }
    if (candidate.tools) {
      score += 15
      reasons.push("supports tool calling")
    }
    if (candidate.streaming) {
      score += 10
      reasons.push("supports streaming")
    }
    const ctxBonus = Math.min(20, Math.floor(candidate.contextWindow / 32_000) * 5)
    if (ctxBonus > 0) {
      score += ctxBonus
      reasons.push(`context window ${candidate.contextWindow}`)
    }
    if (candidate.inputCostPerMillion !== undefined) {
      const costBonus = Math.max(0, Math.round(15 - candidate.inputCostPerMillion))
      score += costBonus
      reasons.push(`input cost $${candidate.inputCostPerMillion}/1M`)
    }

    scored.push({
      providerID: candidate.providerID,
      modelID: candidate.modelID,
      score,
      reasons,
    })
  }

  scored.sort((a, b) => b.score - a.score)
  return scored[0]
}
