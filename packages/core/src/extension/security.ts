// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Copyright (c) 2026 Zevrik Contributors / Beastknight933

export * as ExtensionSecurity from "./security.js"

import path from "path"
import { Effect } from "effect"
import { FSUtil } from "@opencode/util/fs-util"
import type { Extension } from "@opencode/schema/extension"

const SUSPICIOUS_PATTERNS = [
  {
    code: "SEC-CMD-FORMAT",
    pattern: /\b(format\s+[a-z]:|mkfs|rm\s+-rf\s+[\/\\])/i,
    message: "Destructive filesystem operation detected",
    severity: "critical" as const,
  },
  {
    code: "SEC-SECRET-TOKEN",
    pattern:
      /(?:\b(ghp_[a-zA-Z0-9]{36}|github_pat_[a-zA-Z0-9_]{22,}|sk-[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z_-]{35}|AKIA[0-9A-Z]{16}|xox[baprs]-[0-9a-zA-Z-]{10,})|-----BEGIN\s+(?:[A-Z]+\s+)?PRIVATE\s+KEY-----)/,
    message: "Hardcoded secret or private key pattern detected",
    severity: "error" as const,
  },
  {
    code: "SEC-DANGEROUS-EVAL",
    pattern: /\b(eval\s*\(|new\s+Function\s*\(|(?<!\.)\bFunction\s*\()/i,
    message: "Dynamic code execution or eval detected",
    severity: "error" as const,
  },
  {
    code: "SEC-DYNAMIC-IMPORT",
    pattern: /\bimport\s*\(\s*[^"'`\s)]/,
    message: "Dynamic computed module import detected",
    severity: "warning" as const,
  },
  {
    code: "SEC-COMMAND-EXEC",
    pattern: /\b(child_process|exec\s*\(|spawn\s*\(|execSync\s*\(|spawnSync\s*\(|fork\s*\()/i,
    message: "Process execution or spawn invocation detected",
    severity: "warning" as const,
  },
  {
    code: "SEC-REMOTE-EXEC",
    pattern: /\b(curl|wget)\s+[^|\n]+\|\s*(ba|z|pw)?sh/i,
    message: "Unpinned remote execution pipe detected",
    severity: "warning" as const,
  },
  {
    code: "SEC-ENV-EXFIL",
    pattern: /\bprocess\.env\b[\s\S]{0,120}?\b(fetch|axios|http\.request|https\.request)\b/i,
    message: "Potential environment variable transmission detected",
    severity: "warning" as const,
  },
]

const LINE_PATTERNS = SUSPICIOUS_PATTERNS.filter((rule) => rule.code !== "SEC-ENV-EXFIL")
const MULTILINE_RULES = SUSPICIOUS_PATTERNS.filter((rule) => rule.code === "SEC-ENV-EXFIL").map((rule) => ({
  ...rule,
  globalPattern: new RegExp(rule.pattern.source, rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`),
}))

/**
 * Validates that a relative path cannot escape a target root directory
 * (blocks null bytes, absolute/drive-prefixed paths, and `..` segments on POSIX and Windows).
 */
export function isPathSafe(relativePath: string): boolean {
  if (!relativePath || relativePath.length === 0) return false
  if (relativePath.includes("\0")) return false
  // Reject Windows drive-relative (C:foo) and absolute (C:\foo, \\server\share, /foo) paths
  if (/^[a-zA-Z]:/.test(relativePath)) return false
  if (relativePath.startsWith("/") || relativePath.startsWith("\\")) return false
  const unified = relativePath.replaceAll("\\", "/")
  if (unified.split("/").some((segment) => segment === "..")) return false
  const normalized = path.normalize(relativePath)
  if (normalized.startsWith("..") || path.isAbsolute(normalized)) return false
  return true
}

/**
 * Verifies that `targetPath` resolves lexically inside `rootDir` (zip-slip / symlink boundary guard).
 */
export function isContainedWithin(rootDir: string, targetPath: string): boolean {
  const root = path.resolve(rootDir)
  const target = path.resolve(targetPath)
  const relative = path.relative(root, target)
  if (relative === "") return true
  return !relative.startsWith("..") && !path.isAbsolute(relative)
}

/**
 * Multi-layer pattern scanner for untrusted extension content (line-level plus bounded multi-line rules).
 * Note: This is a static pattern scanner, not a full language AST parser.
 */
export function scanContent(content: string, filename?: string): Extension.SecurityFinding[] {
  const findings: Extension.SecurityFinding[] = []
  const lines = content.split("\n")

  lines.forEach((line, index) => {
    for (const rule of LINE_PATTERNS) {
      if (rule.pattern.test(line)) {
        findings.push({
          severity: rule.severity,
          code: rule.code,
          message: rule.message,
          file: filename,
          line: index + 1,
        })
      }
    }
  })

  // Scan multi-line patterns globally so every match in a file is reported.
  for (const rule of MULTILINE_RULES) {
    for (const match of content.matchAll(rule.globalPattern)) {
      const idx = match.index ?? 0
      const lineNum = content.slice(0, idx).split("\n").length
      findings.push({
        severity: rule.severity,
        code: rule.code,
        message: rule.message,
        file: filename,
        line: lineNum,
      })
    }
  }

  return findings
}

export const scanDirectory = Effect.fn("ExtensionSecurity.scanDirectory")(function* (directory: string) {
  const fs = yield* FSUtil.Service
  const findings: Extension.SecurityFinding[] = []

  const files = yield* fs.scan("**/*", {
    cwd: directory,
    absolute: false,
    include: "file",
    dot: true,
    ignore: FSUtil.ignoreGlobs,
  }).pipe(Effect.orElseSucceed(() => []))

  const safeFiles: string[] = []
  for (const rel of files) {
    if (!isPathSafe(rel)) {
      findings.push({
        severity: "critical",
        code: "SEC-TRAVERSAL",
        message: `Unsafe relative path or path traversal detected: ${rel}`,
        file: rel,
      })
      continue
    }
    safeFiles.push(rel)
  }

  const perFile = yield* Effect.forEach(
    safeFiles,
    (rel) =>
      fs.readFileStringSafe(path.join(directory, rel)).pipe(
        Effect.orElseSucceed(() => undefined),
        Effect.map((content) => (content ? scanContent(content, rel) : [])),
      ),
    { concurrency: 8 },
  )
  for (const list of perFile) findings.push(...list)
  const scannedCount = safeFiles.length

  const criticalCount = findings.filter((f) => f.severity === "critical").length
  const errorCount = findings.filter((f) => f.severity === "error").length
  const warningCount = findings.filter((f) => f.severity === "warning").length

  const riskLevel = criticalCount > 0 ? "critical" : errorCount > 0 ? "high" : warningCount > 0 ? "medium" : "low"
  const safe = criticalCount === 0 && errorCount === 0

  const report: Extension.SecurityReport = {
    safe,
    riskLevel,
    findings,
    scannedFiles: scannedCount,
    timestamp: Date.now(),
  }

  return report
})
