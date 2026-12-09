# Issue tracker: GitHub

Issues and specs live in GitHub Issues for `dungsnowaxe/dua-gop`. Use `gh` and pass `--repo dungsnowaxe/dua-gop` to scope issue operations.

- **Publish**: `gh issue create --title "..." --body "..."`. Use a heredoc for multiline bodies.
- **Fetch**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List**: `gh issue list --state open`, adding `--label` filters as needed.
- **Triage**: `gh issue edit <number> --add-label "..."` or `--remove-label "..."`. Use [Triage labels](triage-labels.md) to resolve label names.
- **Comment and close**: `gh issue comment <number> --body "..."`, then `gh issue close <number>` when closing.
- **Relationships**: Prefer GitHub sub-issues and issue dependencies. On `gh` 2.94+, use `gh issue edit <parent> --add-sub-issue <child>` and `gh issue edit <child> --add-blocked-by <blocker>`. If unavailable, record `Part of #<parent>` and `Blocked by: #<blocker>` at the top of the child issue. A ticket is unblocked once all blockers are closed.

**PRs as a request surface: no.**

## Wayfinding

Use an issue labelled `wayfinder:map` for Notes / Decisions-so-far / Fog and child issues labelled `wayfinder:<type>` (`research`, `prototype`, `grilling`, or `task`). When sub-issues are unavailable, keep a numbered child list in the map. Take the first open, unassigned, unblocked child in map order. Claim it with `gh issue edit <number> --add-assignee @me`; resolve it by posting the answer, closing the issue, and linking it from Decisions-so-far.
