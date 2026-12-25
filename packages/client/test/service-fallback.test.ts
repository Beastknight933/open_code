import { afterEach, expect, test } from "bun:test"
import { homedir } from "node:os"
import { join } from "node:path"
import { fallback } from "../src/service-probe"

const saved = process.env["XDG_STATE_HOME"]
const savedEnhanced = process.env["OPENCODE_ENHANCED_STATE_DIR"]

afterEach(() => {
  if (saved === undefined) delete process.env["XDG_STATE_HOME"]
  else process.env["XDG_STATE_HOME"] = saved
  if (savedEnhanced === undefined) delete process.env["OPENCODE_ENHANCED_STATE_DIR"]
  else process.env["OPENCODE_ENHANCED_STATE_DIR"] = savedEnhanced
})

test("an unset XDG_STATE_HOME resolves under the home state directory", () => {
  delete process.env["OPENCODE_ENHANCED_STATE_DIR"]
  delete process.env["XDG_STATE_HOME"]
  expect(fallback()).toBe(join(homedir(), ".local", "state", "opencode-enhanced", "service.json"))
})

test("an empty XDG_STATE_HOME resolves like an unset one", () => {
  delete process.env["OPENCODE_ENHANCED_STATE_DIR"]
  process.env["XDG_STATE_HOME"] = ""
  expect(fallback()).toBe(join(homedir(), ".local", "state", "opencode-enhanced", "service.json"))
})

test("an absolute XDG_STATE_HOME is used as the state directory", () => {
  delete process.env["OPENCODE_ENHANCED_STATE_DIR"]
  process.env["XDG_STATE_HOME"] = "/tmp/opencode-state"
  expect(fallback()).toBe(join("/tmp/opencode-state", "opencode-enhanced", "service.json"))
})

test("OPENCODE_ENHANCED_STATE_DIR overrides the state directory", () => {
  process.env["OPENCODE_ENHANCED_STATE_DIR"] = "/tmp/enhanced-state"
  expect(fallback()).toBe(join("/tmp/enhanced-state", "service.json"))
})
