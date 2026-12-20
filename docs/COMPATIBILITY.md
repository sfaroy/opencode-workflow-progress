# Workflow Progress v0.5.1

Linux TUI 2.5.1 passed the idle, demo and reset checks with both the hidden default and the opt-in title. Set `idle` in the plugin options in opencode.json. The server forwards the title preference because a combined plugin may receive empty TUI options.

# Workflow Progress v0.5.0

## Contract v1

The server registers `workflow_progress` through `ctx.tool.transform` with `options.codemode=false` so the model receives a direct tool. The server takes `context.sessionID` from OpenCode. Each valid call replaces the full in-memory snapshot, emits `changed` for that session and returns `{ok:true, stages:count}` as structured output and JSON text. Invalid input leaves the existing snapshot intact.

- Required fields are a nonblank string `title` and nonempty array `stages`. Each stage requires nonblank strings `id`, `name` and one exact `status` below.
- Optional stage fields are nonnegative finite numbers `expectedMin`, `elapsedMin`, `remainsMin` and strings `notes`, `workers`.
- Optional `finish` accepts `activeRemainingMin` (nonnegative finite number) and `expectedFinish` (display string). Extra fields are rejected. See the [example](../README.md#real-workflow-mode).

| Status | Theme role |
|---|---|
| PENDING | Muted |
| RUNNING | Info |
| DONE | Success |
| DONE_WITH_CONCERNS | Reviewing purple |
| NEEDS_CONTEXT | Reviewing purple |
| BLOCKED | Error |
| WAITING_USER | Warning |

## Live checks

A local OpenAI-compatible stub sent two synthetic tool requests in a real OpenCode session. The test inspected the direct tool list, both acknowledgments and the rendered 140×40 terminal, including foreground colors for all seven labels. Times below measure stub emission to visible board, excluding model inference.

| Client | Observed result |
|---|---|
| Linux TUI 2.5.1 | Idle board hidden. Two pushes rendered in 64 and 44 ms. Demo and reset restored live state. |
| Linux TUI 2.6.5 | Two pushes rendered in 91 and 81 ms. Desktop manifest discovery passed. |
| Windows Desktop 1.1.1 with engine 2.6.5 | Light and dark mocked renderer checks only for v0.5.0. Native verification pending. |

Repeat the README example in a fresh session, verify the title, estimated finish and total, then replace the entire stage list. Verify the other session stays empty. Repeat with all seven statuses in light and dark themes.

# Workflow Progress v0.4.1

| Client | Status color verification |
|---|---|
| Linux TUI 2.5.1 | Local tester verified all six status colors with the v0.4.1 fix |
| TUI 2.6.x | Inline colors unverified |
| Windows Desktop 1.1.1 with engine 2.6.5 | Colors confirmed on v0.4.0. Separate renderer unchanged, patch not retested on Windows |

In TUI 2.5.1, inline `<span>` ignores direct `fg`. Use `style={{fg: color}}`. Standalone `<text fg={color}>` worked in the same session.

## Manual check for each TUI version

1. Open a session and run `/progress-demo`. Check that Running, Pending and Completed are distinguishable.
2. At the approval pause, check Waiting. Run `/progress-continue` and check Reviewing during integration.
3. Repeat in light and dark themes. Use a separate local probe for Failed, which the demo does not trigger.
4. Record the engine version and visual result. Unit tests check token selection only.

# Baseline verification history

This document records the v0.3 prototype. See the [current guide](../README.md) for v0.4 names, configuration and testing.

# Version-specific compatibility and test record

## Source inspection

Checked the exact upstream Git tags v2.5.1 and v2.6.5. Their TUI context files have identical blob SHA b4f60ff24d1aeadd19b54ce64a7a3f849ec300b0. The RPC schema and Promise RPC domain files are also identical across these tags. The desktop host in upstream 2.6.x uses a native Rune/Psychoscript GUI contract; the v2.5.1 Desktop had the older Electron GUI SDK. The lab targets v2.5.1 **TUI** and the v2.6.5 **Rune Desktop** host.

| Interface | Evidence | Adaptation |
|---|---|---|
| Server definition, RPC registration & disposal | Both tags expose Plugin.define, ctx.rpc.register and Registration.dispose | Host runtime SDK; registration disposed on unload |
| RPC schema | Identical Rpc.define contract. Actual POST request expects {"input":{...}} and returns {"output":{...}} | TUI uses typed client (unwraps). GUI accepts the enveloped or unwrapped payload |
| TUI slot | session.composer.top receives sessionID, both tags | Reactive, row-per-line display; active-session command layer |
| TUI commands | ctx.keymap.layer, palette, slash, router.current in 2.5.1 | Commands scoped to the active session, no model prompts |
| Runtime loading | 2.5.1 runtime-plugin-support injects TUI SDK through OpenTUI | No npm install or dependency pin. Confirmed in actual CLI |
| GUI format | v2.6.5 contract 1.22, CommonJS in plugin.toml folder | Contract 1.22 manifest, server-rpc and windows permissions |
| GUI slot and auxiliary window | window.bottom, AddWindow, Windows.Open/Close/IsOpen | Persistent wide strip and movable window; main window route determines session |
| GUI event and RPC | Sessions.Routed/RoutedChanged, Server.RpcAsync, task.spawn/wait, CreateSignal, view.Memo | One shared poll loop per Desktop main window. Queue serializes actions. Stale replies after route change ignored |

The v0.2 prototype incorrectly assumed direct GUI RPC payload shape and pinned the SDK to 2.6.3. v0.3 removes the dependency installation requirement, handles both response forms, fixes polling/command ordering and cleans up registration. The narrower server-rpc permission was added in contract 1.22. A native Windows Desktop shell accepting 1.22 remains an installation-specific preflight.

## Test record

- Both binaries obtained from official scoped npm packages @opencode/cli-linux-x64 at 2.5.1 and 2.6.5. Verified executable --version.
- Isolated HOME/XDG config/data/state/cache, empty test project and loopback-only private server. No user's data or model requests used.
- Both versions: GET /api/plugin ultimately lists workflowlab as active. POST /api/rpc/workflowlab/snapshot with input wrapper returns 200 with expected four task lines. 2.6.5 also returns 200 on GET /api/plugin/gui?id=workflowlab with the manifest path.
- Actual 2.5.1 TUI, 140 columns × 40 rows, previously created empty session, driven via PTY with a terminal screen emulator. Verified visible idle → /lab-start → running → waiting → automatic refresh while active time frozen → /lab-refresh → continued waiting → /lab-continue → running → done → /lab-reset → idle.
- Node 24.24.0: 3 tests passed. These test exact state transitions, isolation, repeat continue, reset, both GUI response shapes, shared snapshot rendering, strip/window commands and route changes through mocked host services.
- Not tested: native Windows renderer, actual Windows app contract negotiation and permission dialog, physical window placement/focus, narrow terminal dimensions, multi-client cross-server synchronization, real subagents or model scheduling. Windows completion criteria are in README.md. No claim of native Windows runtime success.

## Source links

- [Release v2.5.1](https://github.com/anomalyco/opencode/releases/tag/v2.5.1) | [Release v2.6.5](https://github.com/anomalyco/opencode/releases/tag/v2.6.5)
- [TUI context v2.5.1](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/plugin/src/tui/context.ts) | [TUI context v2.6.5](https://github.com/anomalyco/opencode/blob/v2.6.5/packages/plugin/src/tui/context.ts)
- [TUI runtime injection v2.5.1](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/tui/src/plugin/runtime-plugin-support.bun.ts)
- [Server Plugin v2.5.1](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/plugin/src/promise/plugin.ts) | [Server Plugin v2.6.5](https://github.com/anomalyco/opencode/blob/v2.6.5/packages/plugin/src/promise/plugin.ts)
- [RPC domain v2.5.1](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/plugin/src/promise/rpc.ts) | [RPC domain v2.6.5](https://github.com/anomalyco/opencode/blob/v2.6.5/packages/plugin/src/promise/rpc.ts) | [RPC schema v2.5.1](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/schema/src/rpc.ts) | [RPC client v2.5.1](https://github.com/anomalyco/opencode/blob/v2.5.1/packages/client/src/promise/rpc.ts)
- [Desktop GUI contract v2.6.5](https://github.com/anomalyco/opencode/blob/v2.6.5/packages/desktop/crates/opencode-plugin-spec/docs/api.md) (SlotName, WindowSpec, Windows, Sessions, CommandSpec, ServerResponse, ServerRequestOptions, capabilities)
- [Desktop transition v2.6.0](https://github.com/anomalyco/opencode/releases/tag/v2.6.0) | [Desktop release architecture v2.6.5](https://github.com/anomalyco/opencode/blob/v2.6.5/packages/desktop/docs/releasing.md) | [Mixed install issue](https://github.com/anomalyco/opencode/issues/72303)
- [Plugin config and loading](https://opencode.ai/docs/build/plugins/) | [TUI docs](https://opencode.ai/docs/build/plugins/cli/) | [GUI docs](https://opencode.ai/docs/build/plugins/gui/) | [RPC docs](https://opencode.ai/docs/build/plugins/rpc/)

## Follow-up validation

The repository owner reported that the v0.3 Windows Desktop prototype loads and that start, continue, and reset commands work. This confirms basic Windows interactive operation on the reported installation. Window repositioning, focus preservation and other layout details remain separate checks.
