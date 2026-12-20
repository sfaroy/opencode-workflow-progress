# OpenCode Workflow Progress

A prototype OpenCode plugin for real-time workflow progress tracking in Desktop and TUI. The current v0.3 baseline runs an interactive simulation so the display, refresh and user interaction can be tested independently of LLM inference.

## Compatibility

- Linux TUI 2.5.1: full simulated flow verified in the actual TUI.
- Windows Desktop with bundled engine 2.6.5: basic start, continue and reset commands verified by the repository owner. The engine's GUI discovery and RPC interface were also tested.
- Native Desktop GUI extensions rely on the upstream Rune plugin contract 1.22.

See [compatibility and verification details](docs/COMPATIBILITY.md).

## Installation

Clone this repository to an appropriate user-owned directory, or download and extract its source archive.

```sh
git clone https://github.com/sfaroy/opencode-workflow-progress.git
cd opencode-workflow-progress
```

Find the active OpenCode configuration directory using `opencode debug paths`. Edit the existing global `opencode.json` or `opencode.jsonc` and add the absolute repository directory to the `plugins` array. Preserve other entries and remove any old Workflow Lab entry to avoid duplicate IDs.

Linux example:

```json
{
  "plugins": ["/home/user/opencode-workflow-progress"]
}
```

Windows example:

```json
{
  "plugins": ["C:/Users/user/opencode-workflow-progress"]
}
```

No npm installation or build is required. OpenCode supplies the runtime SDK. On Linux, restart using `opencode --standalone` in a test project. On Desktop, fully restart the app, open the local server and approve the plugin's `windows` and `server-rpc` capabilities after reviewing the source. Open an existing test session.

## Interactive test

The TUI shows the table above the input composer. Desktop shows a wide bottom strip and offers an auxiliary window. Use the palette or the recognized slash completions.

| Command | Action |
|---|---|
| /lab-start | Start the simulation |
| /lab-refresh | Refresh the displayed snapshot |
| /lab-continue | Resume from the waiting state |
| /lab-reset | Reset the simulation for this session |

The Desktop palette also offers **Workflow Lab: Toggle window** and **Workflow Lab: Toggle strip**.

The simulation runs for 10 seconds, waits indefinitely for Continue, then finishes after another 15 seconds of active work. During the wait, the elapsed active time stays fixed and the refresh counter increases approximately once per second. Verify that the prompt remains usable. Try switching between sessions to confirm their states are separate. The simulated data is held in memory and resets on server or plugin restart.

No skills, agents or models are invoked by the simulation. UI refreshes use RPC to the local OpenCode server. See the compatibility notes for remaining test cases and version-specific API sources.

## Development

Node 22 or later is sufficient to run the unit tests.

```sh
node --test test.mjs
```

- `src/` contains the shared server simulation, RPC and TUI adapter.
- `gui/` contains the experimental Desktop adapter and manifest.
- `test.mjs` covers state transitions and mocked GUI behavior.
- `docs/COMPATIBILITY.md` records tested versions and API references.

The next iteration is tracked in GitHub Issues. The repository currently preserves the validated interactive prototype and does not yet integrate real agent workflows.
