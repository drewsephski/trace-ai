# Trace Chat Redesign QA

final result: passed

## Inputs

- Reference: `/var/folders/qr/7ljk5thn44d88g6myzx1ns9c0000gn/T/codex-clipboard-d1d0f282-0cdc-403a-9d54-dcb3f40efeec.png`
- Empty task capture: `/tmp/trace-empty-task-light-final.png`
- Empty task no-mock capture: `/tmp/trace-empty-centered-no-mocks.png`
- Active workspace capture: `/tmp/trace-active-workspace-light-final-2.png`

## Environment

- App command: `bun run dev`
- Renderer URL: `http://localhost:5173/`
- CDP: `http://127.0.0.1:9230`
- Theme verified: built-in Light theme selected through Appearance settings.
- Backend verified: Trace Core started on a dynamic local port after `scripts/prepareAioncore.js` populated `resources/bundled-aioncore/darwin-arm64/aioncore`.

## Checks

- Empty task state uses the compact assistant selector, premium composer card, real sidebar history, functional workspace picker, and a centered single-column composition.
- Active workspace state preserves real task selection, message state, composer state, workspace tree, and project panel data.
- Message presentation now renders assistant/tool/file/permission-compatible items inside an event timeline frame without replacing the underlying message data.
- Workspace panel keeps only the existing real file tree and changes flow; the presentation-only Runs tab was removed.
- Sidebar and brand area now keep the Trace wordmark readable in light theme.
- Layout remains usable at the current desktop viewport with no incoherent overlap in captured states.

## Notes

- The active capture uses an existing completed conversation because no live in-progress task with command, edit, permission, and test events was available in the local data set. The UI implementation is wired to real processed message types, so those event labels render when those message types exist.
- The right workspace diff preview remains state-driven: it appears through the existing Changes tab and preview flow when file changes exist.
- The latest empty-state capture uses the currently selected dark theme, confirms the workspace rail is absent, and measures the composer centered in the app content area.

## Verification

- `bun run format -- ...changed files...`
- `bun run i18n:types`
- `node scripts/check-i18n.js`
- `bun run lint -- ...changed files...`
- `bunx tsc --noEmit`
- `bun run test -- tests/unit/renderer/hooks/guidPage.dom.test.tsx tests/unit/renderer/messageList.dom.test.tsx tests/unit/renderer/messageListStreaming.dom.test.tsx tests/unit/workspace/WorkspacePreviewSelection.dom.test.tsx tests/unit/workspace/WorkspaceToolbar.dom.test.tsx`
- `git diff --check`
