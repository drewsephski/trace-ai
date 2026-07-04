# Contract Tests

Contract tests pin renderer-facing bridge routes, payload envelopes, mapper compatibility, and WebSocket event names.
They are fixture-based and backend-independent so they can run before larger adapter or lifecycle refactors.

Run them with:

```bash
bun run test:contract
```
