# Architecture Overview

Trace is a desktop-first Electron app backed by the Trace local runtime. Current runtime behavior is intentionally
backend-delegated: the renderer keeps the UI responsive, Electron owns native shell concerns, and the local runtime
owns conversation, team, MCP, cron, provider, file, and workspace API behavior.

## Runtime Surfaces

| Surface               | Primary path                                       | Responsibility                                                                                                                              | Boundary rule                                                                                               |
| --------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Electron shell        | `packages/desktop/src/index.ts`                    | App bootstrap, single-instance lock, backend lifecycle, main window, tray, deep links, updater, WebUI startup, shutdown cleanup             | Electron and Node.js APIs stay in main-process code                                                         |
| Main-process bridges  | `packages/desktop/src/process/bridge/`             | Electron-native IPC handlers for window, dialogs, app settings, notifications, updates, themes, WebUI controls, feedback                    | Register handlers only through preload-safe IPC                                                             |
| Preload               | `packages/desktop/src/preload/main.ts`             | Exposes `electronAPI`, backend port, initial language, startup-failure state, tray DOM events, feedback helpers                             | Uses `contextBridge` and `ipcRenderer`; does not own application logic                                      |
| Renderer              | `packages/desktop/src/renderer/`                   | React UI, routing, local view state, SWR caching, user interactions, WebSocket subscriptions                                                | No Node.js or Electron main APIs; calls shared bridge adapters                                              |
| Shared bridge adapter | `packages/desktop/src/common/adapter/ipcBridge.ts` | Renderer-facing compatibility layer that preserves the legacy bridge shape while routing most domains to REST/WS                            | Pure shared TypeScript; REST/WS goes through `httpBridge.ts`; Electron-native features remain IPC providers |
| WebUI host            | `packages/web-host/` and `scripts/webui.ts`        | Browser host for the renderer SPA, backend spawning/reuse, `/api` reverse proxy, `/ws` upgrade, auth/session flow                           | Zero Electron dependency                                                                                    |
| Trace local runtime   | repo-local or packaged `aioncore` binary           | Source of truth for persisted data, conversations, teams, MCP runtime, cron, providers, filesystem/workspace operations, health/system APIs | Accessed through HTTP and WebSocket contracts                                                               |

## Bridge Flow

```text
Desktop renderer
  -> packages/desktop/src/common/adapter/ipcBridge.ts
  -> packages/desktop/src/common/adapter/httpBridge.ts
  -> http://127.0.0.1:<backendPort>/api/*
  -> ws://127.0.0.1:<backendPort>/ws
  -> Trace local runtime (`aioncore`)
```

Electron-native actions take a shorter path:

```text
Desktop renderer
  -> ipcBridge Electron provider
  -> preload electronAPI
  -> packages/desktop/src/process/bridge/*
  -> Electron main APIs
```

WebUI uses the same shared adapter but has no preload-injected backend port. In browser mode, `httpBridge.ts` sends
same-origin `/api/*` and `/ws` requests; `@trace/web-host` reverse-proxies them to the Trace local runtime.

## Teams Contract

Team mode is a high-value boundary because the UI is leader-driven while the runtime depends on backend-created
conversations and hidden Team MCP configuration.

- Renderer calls `ipcBridge.team.*` from `packages/desktop/src/renderer/pages/team/`.
- The shared bridge routes Team REST calls to `/api/teams/*`.
- `common/adapter/team/` preserves assistant-first frontend shapes while translating backend fields and legacy aliases.
- Team WebSocket events use `team.*` names such as `team.agentStatusChanged`, `team.mcpStatus`, and `team.runUpdated`.
- MCP readiness must distinguish server/session reachability from tool-callability. The readiness phases include
  `mcp_tools_waiting` and `mcp_tools_ready`.

Contract tests for this boundary live under `tests/contract/` and should run before extracting or modularizing
`ipcBridge.ts`.
