# Performance Optimization Report

**Branch**: `nightly`  
**Date**: 2026-12-25

---

## 1. Algorithmic & I/O Optimizations Applied

| Module | Bottleneck Found | Optimization Applied | Expected Scaling Impact |
| :--- | :--- | :--- | :--- |
| `packages/core/src/workspace-manager/multi-folder.ts` (`addFolders`) | Queried `getCanonical`, called `listFoldersInternal` (manifest read + stat all folders), and rewrote `workspace.json` **inside the loop** for every folder. | Hoisted `getCanonical` and `listFoldersInternal` outside loop, tracked membership with `Map`, wrote `workspace.json` once if dirty. | **O(N²) → O(N)** manifest & DB reads/writes. |
| `packages/core/src/workspace-manager/multi-folder.ts` (`listFoldersInternal`) | Called `fs.existsSafe` twice per folder (once when assembling defaults, once in refresh loop), sequentially. | Assembled list first, then ran `fs.existsSafe` **once** per folder with `Effect.forEach(..., { concurrency: 8 })`. | **~50% fewer stat syscalls**; concurrent I/O. |
| `packages/core/src/workspace-manager/multi-folder.ts` (`getUnifiedTree`) | Re-checked `fs.existsSafe(folder.path)` after `listFoldersInternal` had already checked it, and read directories sequentially. | Reused `folder.status` directly and scanned active roots with `Effect.forEach(..., { concurrency: 8 })`. | Eliminates redundant stat pass; parallel root reads. |
| `packages/core/src/extension/security.ts` (`scanDirectory`) | Read extension files sequentially in a `for` loop. | Filtered safe paths first, then read/scanned files via `Effect.forEach(..., { concurrency: 8 })`. | Parallelized directory scanning (bounded to 8 concurrent handles). |
| `packages/core/src/extension/plugin/adapter.ts` (`inspect`) | Read plugin `.ts`/`.js` files sequentially. | Parallelized reads via `Effect.forEach(..., { concurrency: 8 })`. | Parallelized plugin inspection. |
| `packages/core/src/extension/registry.ts` (`readRegistry`, `getHistory`) | Read `project` and `global` JSON files sequentially. | Read both scopes concurrently via `Effect.all(..., { concurrency: 2 })`. | Eliminates serialized dual-scope wait. |
| `packages/core/src/extension/security.ts` (`scanContent`) | `SEC-ENV-EXFIL` ran inside the per-line loop AND again on full content via single `exec()`. | Separated `LINE_PATTERNS` from `MULTILINE_RULES`; switched multiline scan to global `matchAll()` with non-greedy `[\s\S]{0,120}?`. | Eliminated double evaluation while closing a real missed-detection bug. |

---

## 2. Measured Before / After Benchmarks

### `ExtensionSecurity.scanContent` (72,027 B synthetic JS file, 200 iterations, 2 multi-line `SEC-ENV-EXFIL` sites at lines 1001 & 1003)

| Revision | Total (200 scans) | Per Scan | Multi-line Exfil Lines Detected | Notes |
| :--- | ---: | ---: | :--- | :--- |
| Baseline (pre-optimization) | `34.24 ms` | `0.171 ms` | `[1001]` (**missed 1003**) | Redundant per-line + greedy single `exec()`. |
| Split + global `matchAll` (greedy) | `30.00 ms` | `0.150 ms` | `[1001]` (**missed 1003**) | **−12.4%** faster, greedy pattern bridged across line 1002. |
| Final (split + global `matchAll` + non-greedy `[\s\S]{0,120}?`) | `38.40 ms` | `0.192 ms` | `[1001, 1003]` (**both caught**) | Explicit **+12.1%** (+0.021 ms/scan) security correctness trade-off. |

### Repository Check & Test Wall Times

| Command | Before | After | Note |
| :--- | ---: | ---: | :--- |
| `bun run check` (35 tasks) | `30.754 s` | `13.916 s` turbo (`16.228 s` wall) | Warm Turbo cache contributed to the faster run — not claimed solely as code speedup. |
| `packages/core` custom suite | `2,284 ms` (80 tests, 14 files) | `2,508 ms` (85 tests, 15 files) | Includes +5 tests (`preload.test.ts` + 2 `security.test.ts`). |
| `packages/desktop` `guardrails.ps1` | `0.7 s` | `0.8 s` | Unchanged (14/14 pass). |

---

## 3. Unmeasured Items (Honest Scope)

- Cold/warm interactive Desktop GUI frame timings, server cold-start latency, and full multi-drive `addFolders` wall-time benchmarks on large HDD/SSD trees were **not** measured on this pass. Algorithmic complexity improvements (`O(N²) → O(N)`, 50% fewer stats) are verified by source structure and unit/integration suites.
