# Batch runs and request history

The batch engine assigns stable case indexes before execution. Counter variables support start, step, padding, prefix and suffix; for example, ORD-0001-MX. Use concurrency 1 for sequential execution, or opt into bounded parallel execution. Preserve result order for inspection while reporting completion independently. Cancellation stops queuing new cases and signals active requests.

## Integration milestones

1. Add a bilingual Run dialog with payload cards, a resolved preview, counter variables, and sequential or parallel mode. Use JSON serialization for typed substitutions rather than concatenating unescaped text. Require explicit confirmation for parallel runs and write methods in production profiles.
2. Store a redacted wire snapshot per case: method, effective URL, selected headers, exact body when it contains no marked secrets, environment, status, timing and error. Apply redaction to structured values, query parameters and headers before storage. Defer raw payload retention to an explicit opt-in with expiry; do not persist raw payloads by default.
3. Add history detail and filters by run, environment and status, with copy and restore actions. Restoring a snapshot opens an editable draft and never sends it.
4. Add ordered multi-request sequences and typed extraction of a prior response into a run variable. Preserve sequential dependencies; only independent cases may run in parallel.
5. Add a bilingual completion summary and optional OS notifications when the window is unfocused. Show counts only, never request data. Verify desktop behavior per platform.

Release requires integration tests against a local fixture, including partial failures, timeouts, cancellation, counter uniqueness, redaction and replay review. The UI and transport integration are not implemented by the engine patch.
