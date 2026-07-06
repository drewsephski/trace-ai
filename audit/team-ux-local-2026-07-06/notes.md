# Local Teams UX Audit - 2026-07-06

## Runtime

- Started local dev app with `bun run start:multi` from `/Users/drewsepeczi/Downloads/trace`.
- Renderer: `http://localhost:5173`.
- CDP: `http://127.0.0.1:9230`.
- Backend: `127.0.0.1:49756`.
- Dev data dir: `/Users/drewsepeczi/.trace-dev-2`.

## Flow Tested

1. Opened main chat and used the `Create team` CTA.
2. Created `Local UX Test Team` with `Gemini CLI` leader.
3. Opened `Team setup` and started the demo flow.
4. Created `Local UX OpenCode Team` with `OpenCode` leader.
5. Started the built-in team demo prompt.
6. Tried to proceed after the leader proposed a multi-role lineup.
7. Verified final team state with backend API.

## Backend Evidence

- Gemini team creation succeeded, but session attachment failed: `Authentication required`.
- OpenCode team creation succeeded after about 35 seconds.
- OpenCode Team MCP authenticated and session warmed up.
- OpenCode demo run emitted `team.runAccepted`, `team.runStarted`, `team.childTurnStarted`, `team.childTurnCompleted`, and `team.runCompleted`.
- Final backend state for both teams showed one assistant only: the leader. No additional teammates were provisioned.

## UX Findings

1. Create-team modal does not make the multi-agent model clear.
   - The first required choice is only `Team Leader`.
   - The richer explanation that role agents will be added appears later in `Team setup`.

2. Disabled assistants are visible but not actionable.
   - Several rows say `This assistant cannot be used in team mode right now`.
   - The UI does not expose why, how to fix it, or a direct settings link.

3. Gemini failure is too technical for a normal user.
   - The banner shows slot ids and nested backend errors.
   - It should lead with the fix: authenticate Gemini CLI or choose a connected leader.

4. OpenCode creation has weak long-running progress feedback.
   - The successful create path took about 35 seconds.
   - The modal showed a spinner but no staged progress such as creating workspace, starting MCP, warming leader, or checking tools.

5. Readiness banner can become stale.
   - UI kept showing `Leader tools are still connecting. Wait before sending a team task.`
   - Backend had already warmed OpenCode and accepted/processed a team run.

6. Built-in demo prompt overpromises.
   - `Start team demo` says it will add role agents and ping each one.
   - In practice, the leader only proposed a lineup and asked for confirmation.

7. Follow-up confirmation flow is confusing.
   - A follow-up typed into the composer became a queued command instead of sending normally.
   - The send button remained disabled while queued commands were visible, leaving no obvious next action.

8. Sidebar Teams add affordance needs an accessible label.
   - The add icon works, but the accessibility tree exposes it only as an image/button in the Teams section, not as `Create team`.

## Recommended Improvements

1. Move the demo/team-composition explanation into the create-team modal.
2. Add readiness checks before allowing team creation with a selected leader.
3. Replace raw backend banners with user-level recovery actions and keep technical details expandable.
4. Show staged progress during team provisioning.
5. Bind the readiness banner to actual Team MCP/tool readiness and clear it after `available_commands_update`.
6. Make `Start team demo` deterministic: either create teammates directly through the app API or label it as `Ask leader to propose a team`.
7. Clarify queued-command behavior in the composer and provide an obvious run/send action for queued commands.
8. Add accessible labels/tooltips for Teams icon buttons.

## Valid Screenshot

- `10-current-electron-test.png` shows the final OpenCode team state with stale readiness banner, leader proposal, and queued commands.
