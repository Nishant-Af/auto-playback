# Bug and Security Log

Dates below are documentation dates. Original report dates were not recorded. Bug fixes described here are source changes and mock-tested only; no entry is marked **Fixed** because the changed behavior has not been tested in a real browser.

## Reported bugs

### AP-BUG-001 — Repeated pause on first playback

- **Date:** 2026-12-12 (documented; original report date not recorded)
- **Type:** Bug
- **Severity:** High
- **Description:** The user reported that a video repeatedly paused shortly after first play.
- **How found:** User report from real Chrome; source-path review was used to investigate.
- **Root cause:** The prior worker-based design reacted to playback-state updates and could send a pause command back to a background tab, creating repeated pause decisions. The current design does not issue pause commands in response to `play`.
- **Fix:** Removed the worker-driven control path; pause decisions now run only on departure events. The `play` handler only clears stale ownership.
- **How verified:** Current Node mock tests cover that a play event does not trigger a pause and that departure pauses once. Not verified in real Chrome.
- **Status:** Needs testing

### AP-BUG-002 — Slow pause after leaving a tab

- **Date:** 2026-12-12 (documented; original report date not recorded)
- **Type:** Bug
- **Severity:** Medium
- **Description:** The user reported that playback paused too slowly when leaving the tab.
- **How found:** User report from real Chrome; source-path review traced the former delay path.
- **Root cause:** The previous design routed tab/focus decisions through worker messaging and longer timers. The current implementation responds directly to `visibilitychange`; only app/window blur has a 100 ms focus check.
- **Fix:** Replaced worker messaging for departure with direct page event handling and reduced the blur delay to 100 ms.
- **How verified:** Mock tests exercise visibility departure and the 100 ms blur behavior. Timing and OS behavior are not verified in real Chrome.
- **Status:** Needs testing

### AP-BUG-003 — Extension intermittently did nothing

- **Date:** 2026-12-12 (documented; original report date not recorded)
- **Type:** Bug
- **Severity:** High
- **Description:** The user reported that the extension sometimes did not work.
- **How found:** User report from real Chrome; architecture and state flow were reviewed.
- **Root cause:** The previous design depended on worker-maintained active-tab state and multiple asynchronous message paths; MV3 worker suspension and event timing could make state stale.
- **Fix:** Removed the service worker and moved pause ownership and page lifecycle decisions into the content script.
- **How verified:** Mock tests cover content-script pause ownership, return behavior, rapid blur/focus cycles, SPA video identity, and master-switch behavior. No real-browser verification.
- **Status:** Needs testing

### AP-BUG-004 — Music videos paused on tab switch

- **Date:** 2026-12-12 (documented; original report date not recorded)
- **Type:** Bug
- **Severity:** High
- **Description:** The user reported that music videos did not keep playing in the background.
- **How found:** User report from real Chrome; metadata acquisition and SPA update paths were reviewed.
- **Root cause:** The prior implementation relied on page DOM/script scraping and cached metadata, which could be unavailable or stale after YouTube changed videos without reloading.
- **Fix:** Added a MAIN-world bridge that reads `movie_player.getPlayerResponse()` and republishes metadata on player/navigation events. Current code checks the Music category and `- Topic` channel suffix at departure.
- **How verified:** Mock tests exercise the bridge with Music/Topic metadata and SPA changes. Live YouTube metadata behavior has not been verified.
- **Status:** Needs testing

### AP-BUG-005 — Malformed metadata or storage could change extension decisions

- **Date:** 2026-12-12
- **Type:** Bug/Security hardening
- **Severity:** Medium
- **Description:** Invalid JSON metadata, malformed `enabled` or `alwaysPlayChannels` storage, or unexpected YouTube player API values could be treated as valid behavior inputs.
- **How found:** Double review of cross-world metadata and popup/settings state.
- **Root cause:** JSON parsing was guarded, but storage types and bridge metadata field types were not normalized consistently, and channel lookup could observe inherited object properties.
- **Fix:** Metadata fields are type-checked, storage maps and booleans fall back to safe defaults, and saved-channel lookup uses own properties. Invalid metadata is ignored.
- **How verified:** Expanded Node mock tests cover invalid JSON, malformed settings, and bridge/API exceptions. Not verified in real Chrome.
- **Status:** Needs testing

### AP-BUG-006 — Pause API failure could leave stale ownership

- **Date:** 2026-12-12
- **Type:** Bug
- **Severity:** Medium
- **Description:** If `HTMLMediaElement.pause()` threw, departure handling could leave extension pause ownership marked even though the video was never paused.
- **How found:** Review of the pause/ownership state transition.
- **Root cause:** The pause call was not exception-contained and ownership was set before the call.
- **Fix:** `pause()` is now caught; ownership and pending state are cleared before warning on failure.
- **How verified:** Mock test covers a thrown pause call and confirms no stale ownership or later resume. Not verified in real Chrome.
- **Status:** Needs testing

## Security review

### SEC-001 — Static permissions, storage, messages, and DOM review

- **Date:** 2026-12-12
- **Type:** Security
- **Severity:** Informational
- **Description:** Static review of requested permissions, locally stored values, page-to-content and popup-to-content messages, and popup HTML insertion.
- **How found:** Read-through of `manifest.json`, `content.js`, `player-bridge.js`, `popup.js`, and popup markup.
- **Root cause:** Not applicable; this is a review record, not a reported vulnerability.
- **Fix:** No code change was made as part of this documentation task.
- **How verified:** Static inspection only. The manifest requests `storage` and `https://www.youtube.com/*`; settings are an enabled value and opt-in channel ID/name pairs in `chrome.storage.local`; the MAIN/isolated bridge uses JSON in a custom DOM event; the content script handles the popup's `GET_CHANNEL` request and returns current metadata; popup values are rendered with `textContent`; no `eval`, `innerHTML`, remote scripts, or network endpoints were found. Shared DOM events, page metadata, and message payloads are untrusted and must remain behavior-only inputs, not authorization.
- **Status:** Needs testing

### SEC-002 — Cross-world metadata and storage hardening review

- **Date:** 2026-12-12
- **Type:** Security
- **Severity:** Informational
- **Description:** A review of malformed MAIN-world metadata, local-storage value types, channel-key lookup, and media API exceptions.
- **How found:** Double review of `content.js`, `player-bridge.js`, `popup.js`, and the mock harness.
- **Root cause:** Not applicable; this record documents hardening review and validation changes.
- **Fix:** The MAIN-world bridge catches player API and metadata-processing failures, validates field types, and validates metadata JSON in the isolated world. Settings fall back to defaults when storage types are unexpected; channel IDs are checked with own-property lookup rather than inherited object properties.
- **How verified:** Static review plus the expanded Node mock suite. No real-browser or live-YouTube validation was performed.
- **Status:** Needs testing

No confirmed exploitable security vulnerability was identified by this static review. This is not a penetration test or a certification; real-browser validation was not performed. Details of any unconfirmed or unfixed security flaw must not be added to public documentation.

## Security and bug process

1. **Find:** Reproduce the issue where safe, identify affected code paths, and separate observed facts from hypotheses.
2. **Record:** Add an ID, documentation date, type, severity, description, discovery method, root-cause assessment, proposed/implemented fix, verification evidence, and status here. Do not publish sensitive or exploit-enabling details for an unfixed security flaw.
3. **Fix:** Make the smallest safe change, request approval before adding permissions or external code, and preserve privacy boundaries.
4. **Test:** Add focused tests and run them. Use a real browser for behavior that depends on Chrome, OS focus events, or live YouTube. Mark entries **Fixed** only after real-browser verification; otherwise use **Needs testing**.
5. **Update:** Update this log, `AGENTS/AGENTS.md`, and `README.md` when relevant. Report security issues privately using the process in root `SECURITY.md`.
