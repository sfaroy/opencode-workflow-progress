# OpenCode Workflow Progress

Workflow Progress v0.5.2 displays live agent-reported stages above the OpenCode TUI composer or in a Desktop strip and movable window. A separate demo lets you try the interface without a model.

## Install or upgrade

Clone the repository and use its absolute directory as the plugin path.

```sh
git clone https://github.com/sfaroy/opencode-workflow-progress.git
cd opencode-workflow-progress
opencode debug paths
```

For an existing clone, use `git pull --ff-only` with a clean working tree. No build or npm installation is needed. In the active global opencode.json or opencode.jsonc, preserve other plugins and add one entry pointing to the directory containing package.json. Replace any old Workflow Lab entry. The new plugin ID is `workflow-progress`. The old /lab-* commands have been retired.

```json
{
  "plugins": ["/home/user/opencode-workflow-progress"]
}
```

On Windows use a path such as `C:/Users/user/opencode-workflow-progress`. Restart the local Desktop app and approve the renamed plugin after reviewing its windows and server-rpc permissions. On Linux try `opencode --standalone`. Open an existing session. The board is absent from the home screen.

## Real workflow mode

Restart OpenCode after upgrading. Open a session and run your existing skill. The TUI and Desktop strip stay empty until an agent calls `workflow_progress` or you start the demo. To test without a skill, ask the agent to call `workflow_progress` with this input.

```json
{
  "title": "Analysis: MR 213 comments",
  "stages": [
    {"id":"s1","name":"Read MR diff","expectedMin":5,"elapsedMin":5,"remainsMin":0,"status":"DONE","notes":"","workers":"main"},
    {"id":"s2","name":"Review feedback","status":"RUNNING","notes":"Check edge cases","remainsMin":12}
  ],
  "finish": {"activeRemainingMin":12,"expectedFinish":"14:37"}
}
```

Expect `{"ok":true,"stages":2}`. Ask the agent to send another complete snapshot with both stages DONE and zero remaining. The board should update immediately and remain visible. Switch to another session to check isolation.

- Every successful push replaces the invoking session's entire board. Send from the orchestrator to show subagent work in the parent session. A child calling directly updates its own session.
- Supply a nonblank title and at least one stage with nonblank id, name and an exact [status value](docs/COMPATIBILITY.md#contract-v1). All minute fields are optional nonnegative numbers.
- Current step shows notes, then workers as a fallback. Elapsed and ETA show elapsedMin and remainsMin. The tool stores expectedMin. Total and finish time come directly from finish. Missing total displays Unknown.
- The skill owns timing, dependencies, retries and completion. Only a new push changes live values. The latest snapshot survives completion, session switches and module reloads within the same JavaScript runtime. Restarting the server clears it.
- A demo temporarily covers the board. Resetting the demo reveals the last live snapshot. A new push also returns to live mode.

After a live push, a failed or unexpectedly empty snapshot shows one warning line and retries every five seconds. A successful read restores the board. Idle sessions stay hidden by default.

## Try the demo

Choose a recognized command from slash completion or search for Workflow Progress in the command palette.

| Command | Effect |
|---|---|
| /progress-demo | Start this session's demo. Repeating it preserves progress |
| /progress-refresh | Fetch a fresh snapshot without resuming |
| /progress-continue | Release the manual wait after 10 seconds |
| /progress-reset | Clear the demo and restore live progress or hide the board |

Desktop also has **Toggle window** and **Toggle strip** in the palette. Compare both views, move the window, and type an unsent draft during the wait. Check that the draft and cursor stay intact. Switch to a second session and check that it starts idle.

Scope lasts 5 seconds. Analysis and risk assessment then run in parallel for 5 and 4 seconds. At 10 seconds the demo waits indefinitely. Continue starts 10 seconds of verification and 5 seconds of integration review. Completion stays visible until reset. State is in memory and resets on server restart.

## Reading the demo table

Task name, elapsed minutes, status, current step and ETA in minutes are visible by default. A dash means no value is available. Elapsed time excludes the approval wait. ETA is remaining work for that row, excluding dependency delays. Completed work has zero ETA.

**Total est. remaining** uses the longest dependency path, assuming sufficient workers. The demo begins at 25 seconds (0.42 min), including parallel work. Waiting, failure, missing estimates, expired estimates on unfinished tasks, missing dependencies or cycles make the total unknown. Reviewing counts as active work with an estimate. The demo has no forced failure. Status labels remain visible with theme-aware colors.

## Customize

Use the object form of the plugin entry. Substitute your own path. This example selects a named layout for the current installation.

```json
{
  "plugins": [{
    "package": "/home/user/opencode-workflow-progress",
    "options": {
      "columns": ["name", "elapsed", "status", "step", "eta"],
      "widths": {"name": 20, "step": 25},
      "labels": {"step": "Current step"},
      "panel": "strip",
      "idle": "hidden",
      "refreshSeconds": 60,
      "demoRefreshSeconds": 1,
      "syncSeconds": 120,
      "profile": "demo",
      "profiles": {
        "compact": {"columns": ["name", "status", "eta"]},
        "demo": {"labels": {"name": "Task name"}}
      }
    }
  }]
}
```

- List only visible columns in display order. Invalid or duplicate IDs are ignored. Empty selections restore defaults. Widths are 5–60 characters, minimum 10 for an explicit status width. Live status automatically fits the header and longest active label up to 18 characters. An explicit width sets a minimum. Narrow displays shrink columns, then drop step, elapsed, ETA and name as needed.
- A selected profile replaces top-level options by key, including entire width and label maps. Select profiles manually via configuration.
- `"idle": "hidden"` (default) removes the entire idle board from the TUI and Desktop strip. Set `"idle": "title"` to show the demo hint. Commands remain available either way. The separate Desktop window is unaffected.
- Desktop panel choices are strip (default), window or both. TUI uses the composer slot. Reload after changing the config.
- The normal local display interval defaults to 60 seconds. The accelerated demo defaults to 1 second unless refreshSeconds is explicitly set. demoRefreshSeconds takes precedence. State boundaries can repaint sooner. syncSeconds controls fallback RPC reads, default 120 seconds. All intervals accept integer seconds from 1 through 3600.
- The plugin takes a snapshot when mounted, responds to RPC change events and commands, and retries errors after 5 seconds. Desktop also resyncs on reconnect. TUI uses the fallback snapshot to recover missed events. Periodic display updates use local time without sending prompts or calling a model.

## Verification and development

Live tool calls and terminal colors were verified on Linux TUI 2.5.1 and 2.6.5. Desktop tests use mocks. Native Windows v0.5.0 still needs a manual check. See the [compatibility record](docs/COMPATIBILITY.md).

Use Node 22+ for tests. Edit the shared logic in gui/model.js and gui/controller.js, then run `node generate.mjs` to update the TUI ES module. The generated file ships in the repository because Desktop uses CommonJS and the TUI loader needs ES modules.

```sh
node generate.mjs --check
node --test test.mjs
```

To uninstall, remove the plugin entry and restart OpenCode.
