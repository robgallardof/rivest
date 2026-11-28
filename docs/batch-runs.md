# Batch runs

Open a request and choose **Run multiple requests** in its toolbar. The in-app guide explains the controls in English or Spanish.

- Repeat a request up to 500 times, with 1 to 100 requests running at once. Use 1 for sequential execution.
- Set a counter start, step, minimum digits, prefix, and suffix. Reference it as `{{counter}}` in URLs, parameters, headers, authentication, or request bodies.
- For methods with a body, optionally enter a JSON array. Each item becomes one request body, so an array of 100 items sends 100 requests. Add `Content-Type: application/json` to the request when required by the server. String values in the payload may reference existing variables or `{{counter}}`; they are escaped by JSON serialization. Numbers, booleans, arrays, and objects retain their JSON types.
- Cancel stops queued cases and signals active requests. Review each case's status and inspect successful responses. Results remain in the dialog until it is closed; they are not written to history.

Start with a small count when testing an unfamiliar endpoint. A parallel run does not preserve server-side completion order, although results are displayed in input order. Request sequences with dependencies and automatic extraction from earlier responses are not currently supported.
