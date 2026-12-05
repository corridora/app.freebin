# Investigation examples

These are MCP tool arguments, not shell commands. Use the connected server's discovered schemas. Replace example names, dates, source markers, and body paths with evidence from the user's task. The example marker must already be present on the historical captures being queried.

## Development POST requests with a success status

Question: “How many POST requests to Development came from my local server during development, and did they contain success status?”

Assume the sender uses the known header `x-environment: development` and relevant captures have JSON status at `data.status`. Clarify or inspect first if either assumption is unsupported. Add the user's development time window to both calls when one is specified.

Count the base population with `summarize_requests`:

```json
{
  "filters": {
    "binName": "Development",
    "method": "POST",
    "header": { "name": "x-environment", "value": "development" }
  },
  "groupBy": ["bin", "method"]
}
```

Count successful body values with `summarize_requests`, retaining those filters:

```json
{
  "filters": {
    "binName": "Development",
    "method": "POST",
    "header": { "name": "x-environment", "value": "development" },
    "bodyJson": { "path": "data.status", "equals": "success" }
  },
  "groupBy": ["bin", "method"]
}
```

For a top-level status use `status`; for an array field use a path such as `events.0.status`. JSON equality distinguishes `true`, `1`, `"1"`, and null. Dot-path segments support letters, digits, underscores, and hyphens; arbitrary JSONPath expressions are unsupported. Use `remoteAddress` instead of or alongside `header` when the recorded address is known and relevant; the filters combine with AND.

Use `search_requests` with the successful filters to find evidence and `get_request` to inspect a capture. Do not add `groupBy` to a search call. Report success matches and the base count, together with excluded gzip bodies; the excluded bodies have unknown status. Remaining unmatched captures may also have missing fields or malformed JSON, so do not automatically label every unmatched capture as a failure.

## Today's traffic by bin and method

Question: “How many requests today split by bin and METHOD?”

For October 11, 2026 in America/Chicago, call `summarize_requests` with:

```json
{
  "filters": {
    "since": "2026-10-11T00:00:00-05:00",
    "until": "2026-10-12T00:00:00-05:00"
  },
  "groupBy": ["bin", "method"]
}
```

Recompute these boundaries for the actual current date and timezone, including differing offsets across daylight-saving transitions. This range filters capture times, not forwarding completion times. Follow `hasMore` with `offset` for a complete group listing, while using `totals.requestCount` once for the account-wide total. Groups contain matching captures; absent bins/methods are not returned as zero-valued groups.

## Automatic forwarding outcomes

Question: “Did forwarding succeed for Development requests?”

Call `summarize_requests`:

```json
{
  "filters": { "binName": "Development" },
  "groupBy": ["forwardStatus"]
}
```

The totals include `forwardingDelivered`, `forwardingFailed`, `forwardingPending`, and `forwardingNotAttempted`. They count each captured request once by its latest automatic result.

Find failures with `search_requests`:

```json
{
  "filters": {
    "binName": "Development",
    "forwardStatus": "failed"
  },
  "limit": 20,
  "offset": 0
}
```

Call `get_request` with a returned `binId` and `requestId`. Inspect `forwardingAttempts` for destination, response status, error, duration, and completion time. A 503 is a destination HTTP failure; a transport error may have no response status. A delivered retry can coexist with an older failed attempt; explain the latest result and relevant history. A null historical destination means it was not retained, not that the current forwarding URL was used.

Use `list_bins` for current `forwardingEnabled`, `forwardingUrl`, and `forwardingConditions` when relevant. `not_attempted` does not establish why no forwarding occurred; current conditions or settings alone cannot prove the historical reason. Diagnose from available evidence without replaying or changing settings unless requested.
