# Bug and Security Log

Dates below are documentation dates. Original report dates were not recorded. Some user-reported behaviors have been tested in real Chrome; the specific checks and remaining untested behaviors are listed in SEC-003. Do not treat those behavior checks as security testing.

## Reported bugs

### AP-BUG-001 — Repeated pause on first playback

- **Date:** 2026-12-12 (documented; original report date not recorded)
- **Type:** Bug
- **Severity:** High
- **Description:** The user reported that a video repeatedly paused shortly after first play.
- **How found:** User report from real Chrome; source-path review was used to investigate.
- **Root cause:** The prior worker-based design reacted to playback-state updates and could send a pause command back to a background tab, creating repeated pause decisions. The current design does not issue pause commands in response to `play`.
- **Fix:** Removed the worker-driven control path; pause decisions now run only on departure events. The `play` handler only clears stale ownership.
- **How verified:** Node mock tests cover that a play event does not trigger a pause and that departure pauses once. User-reported Chrome checks confirm tab switching pauses and resumes playback, but do not specifically verify the reported repeated-pause issue.
- **Status:** Needs testing

### AP-BUG-002 — Slow pause after leaving a tab

- **Date:** 2026-12-12 (documented; original report date not recorded)
- **Type:** Bug
- **Severity:** Medium
- **Description:** The user reported that playback paused too slowly when leaving the tab.
- **How found:** User report from real Chrome; source-path review traced the former delay path.
- **Root cause:** The previous design routed tab/focus decisions through worker messaging and longer timers. The current implementation responds directly to `visibilitychange`; only app/window blur has a 100 ms focus check.
- **Fix:** Replaced worker messaging for departure with direct page event handling and reduced the blur delay to 100 ms.
- **How verified:** Mock tests exercise visibility departure and the 100 ms blur behavior. User-reported Chrome checks confirm tab switching and Alt+Tab pause playback and resume on return, and minimizing Chrome pauses playback; exact timing was not measured.
- **Status:** Needs testing

### AP-BUG-003 — Extension intermittently did nothing

- **Date:** 2026-12-12 (documented; original report date not recorded)
- **Type:** Bug
- **Severity:** High
- **Description:** The user reported that the extension sometimes did not work.
- **How found:** User report from real Chrome; architecture and state flow were reviewed.
- **Root cause:** The previous design depended on worker-maintained active-tab state and multiple asynchronous message paths; MV3 worker suspension and event timing could make state stale.
- **Fix:** Removed the service worker and moved pause ownership and page lifecycle decisions into the content script.
- **How verified:** Mock tests cover content-script pause ownership, return behavior, rapid blur/focus cycles, SPA video identity, and master-switch behavior. User-reported Chrome checks confirm the listed tab, app-switch, minimize, manual-pause, channel-persistence, Shorts, music, and PiP scenarios. Other scenarios remain untested; see SEC-003.
- **Status:** Needs testing

### AP-BUG-004 — Music videos paused on tab switch

- **Date:** 2026-12-12 (documented; original report date not recorded)
- **Type:** Bug
- **Severity:** High
- **Description:** The user reported that music videos did not keep playing in the background.
- **How found:** User report from real Chrome; metadata acquisition and SPA update paths were reviewed.
- **Root cause:** The prior implementation relied on page DOM/script scraping and cached metadata, which could be unavailable or stale after YouTube changed videos without reloading.
- **Fix:** Added a MAIN-world bridge that reads `movie_player.getPlayerResponse()` and republishes metadata on player/navigation events. Current code checks the Music category and `- Topic` channel suffix at departure.
- **How verified:** Mock tests exercise the bridge with Music/Topic metadata and SPA changes. The user reports that Music videos keep playing in Chrome; `- Topic` detection and other metadata behavior remain untested in Chrome.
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
- **How verified:** Static inspection only. The manifest requests `storage` and `https://www.youtube.com/*`; settings are an enabled value and opt-in channel ID/name pairs in `chrome.storage.local`; the MAIN/isolated bridge uses JSON in a custom DOM event; the content script handles the popup's `GET_CHANNEL` request and returns current metadata; popup values are rendered with `textContent`; no `eval`, `innerHTML`, remote scripts, or network endpoints were found. Shared DOM events, page metadata, and message payloads are untrusted and must remain behavior-only inputs, not authorization. The user-reported browser behavior checks in SEC-003 are not security tests.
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

### SEC-003 — User-reported real Chrome behavior checks

- **Date:** 2026-12-13
- **Type:** Browser behavior verification
- **Severity:** Informational
- **Description:** The user reported testing selected playback scenarios in real Chrome.
- **How found:** User-provided test results.
- **Root cause:** Not applicable; this entry records test evidence.
- **Fix:** No code change was made as part of this verification update.
- **How verified:** User reports these checks passed: switching tabs pauses playback and returning resumes it; Alt+Tab to another app pauses and returning resumes; minimizing Chrome pauses playback; a video paused by the user stays paused; Music keeps playing when leaving; a saved channel remains saved after restarting Chrome; Shorts pause and resume; Picture-in-Picture keeps playing.
- **Not tested:** All behaviors not named above, including `- Topic` channel detection, saved-channel removal, SPA navigation, multiple tabs, live streams, ads, miniplayer, settings changes, and error handling. These results are user-reported and were not independently reproduced during this documentation update.
- **Status:** Listed checks passed; other scenarios not tested

### SEC-004 — Personal email in local Git history

- **Date:** 2026-12-13
- **Type:** Privacy
- **Severity:** Medium
- **Description:** A local pre-publication scan found a personal email address in commit author and committer metadata in the reachable Git history. The address is intentionally not repeated here.
- **How found:** Read-only scan of all locally reachable commit identities and file objects. No Git remote was configured, so remote history was not checked.
- **Root cause:** Commits were created using a Git identity containing a personal email address.
- **Fix:** No history was rewritten. Review the affected commit metadata and decide whether to update the identity or rewrite history before publishing; rewriting published history can disrupt collaborators.
- **How verified:** The local scan covered 11 reachable commits and 19 reachable file objects. It found one non-noreply author/committer email identity and no matches for the scanned secret/token/private-key patterns or local user-path patterns in file contents. This scan does not establish that the remote history is clean.
- **Status:** Needs review before publication

No confirmed exploitable security vulnerability was identified by the static review. This is not a penetration test or a certification; the real-Chrome checks in SEC-003 cover only the listed playback behaviors and do not validate security. SEC-004 records a separate privacy issue in commit metadata. Details of any unconfirmed or unfixed security flaw must not be added to public documentation.

## Security and bug process

1. **Find:** Reproduce the issue where safe, identify affected code paths, and separate observed facts from hypotheses.
2. **Record:** Add an ID, documentation date, type, severity, description, discovery method, root-cause assessment, proposed/implemented fix, verification evidence, and status here. Do not publish sensitive or exploit-enabling details for an unfixed security flaw.
3. **Fix:** Make the smallest safe change, request approval before adding permissions or external code, and preserve privacy boundaries.
4. **Test:** Add focused tests and run them. Use a real browser for behavior that depends on Chrome, OS focus events, or live YouTube. Mark entries **Fixed** only after real-browser verification; otherwise use **Needs testing**.
5. **Update:** Update this log, `AGENTS/AGENTS.md`, and `README.md` when relevant. Report security issues privately using the process in root `SECURITY.md`.
