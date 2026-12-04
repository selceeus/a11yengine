# Web Accessibility Audit

An audit of web content, run on 2026-12-04. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-12-04 |
| Scope | 4 items |
| Skills run | alt-text-headings, aria-specialist, contrast-master, forms-specialist, keyboard-navigator, live-region-controller |
| Tooling | node v24.17.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 17 |

Audited:

- `resources/css/theme.css`
- `resources/js/components/share-link-manager.tsx`
- `resources/js/components/ui/input.tsx`
- `resources/js/pages/shared/show.tsx`

## Executive summary

Pass. No critical or serious findings.

The headline numbers for this run.

| Measure | Value |
|---|---|
| Score | 100 out of 100 |
| Grade | A |
| Findings | 0 |
| Blocking (critical plus serious) | 0 |
| Verdict | Pass |

## Severity breakdown

Counts by severity, highest impact first.

| Severity | Count | What it means |
|---|---:|---|
| critical | 0 | Blocks a person from completing the task |
| serious | 0 | Major barrier with a difficult workaround |
| moderate | 0 | Real friction, workaround exists |
| minor | 0 | Noticeable but rarely blocking |

## Findings

No findings. Every check listed under "What passed" ran and came back clean.

## Remediation priorities

Nothing to remediate.

## What passed

17 checks ran and found nothing.

- Audit, governance, conformance, password-required, and unavailable states each have one H1; report headings follow a sequential hierarchy.
- Copy confirmations take precedence over the creation message while the new URL remains visible.
- Dismissal returns focus to the create button.
- Expiry-date and maximum-view fields retain their help text in aria-describedby and add the error description when present.
- Governance and conformance document titles include report-specific context.
- Live-status precedence covers processing, action feedback, new-link availability, and copy feedback.
- Password fields have associated labels, appropriate autocomplete values, and linked error descriptions.
- Password success announces “Report unlocked” and focuses the report h1, which is programmatically focusable and has a visible focus style.
- Password toggle has an action-oriented changing name without aria-pressed.
- Password visibility toggle uses a changing action name without aria-pressed.
- Password-field help and error descriptions remain associated.
- Report-specific titles and the page-level footer are present.
- Revocation confirmations take precedence over the creation message while the new URL remains visible.
- Revocation status takes precedence in the live region and focus returns to the Existing links heading.
- Share URL creation announces availability and moves focus to the URL field.
- The page-level footer is outside main.
- Validation focus follows DOM order.

## Needs a human

Items a skill could not decide, or could not check automatically.

- **keyboard-navigator**: Static review only; runtime keyboard behavior was not verified.
- **live-region-controller**: Source review only; screen-reader behavior was not manually verified.

## Next steps

1. Keep the current checks in continuous integration so this does not regress.
2. Re-audit when the interface changes materially, or quarterly.
3. Confirm the automated result with a manual screen reader and keyboard pass.

Automated checks find a minority of accessibility barriers. A passing score is a floor, not a guarantee.

## Findings data

The merged findings, embedded so the next run can compute a delta without parsing this document.

```json a11y-findings
{
  "skills": [
    "alt-text-headings",
    "aria-specialist",
    "contrast-master",
    "forms-specialist",
    "keyboard-navigator",
    "live-region-controller"
  ],
  "scope": [
    "resources/css/theme.css",
    "resources/js/components/share-link-manager.tsx",
    "resources/js/components/ui/input.tsx",
    "resources/js/pages/shared/show.tsx"
  ],
  "findings": [],
  "passed": [
    "Audit, governance, conformance, password-required, and unavailable states each have one H1; report headings follow a sequential hierarchy.",
    "Copy confirmations take precedence over the creation message while the new URL remains visible.",
    "Dismissal returns focus to the create button.",
    "Expiry-date and maximum-view fields retain their help text in aria-describedby and add the error description when present.",
    "Governance and conformance document titles include report-specific context.",
    "Live-status precedence covers processing, action feedback, new-link availability, and copy feedback.",
    "Password fields have associated labels, appropriate autocomplete values, and linked error descriptions.",
    "Password success announces “Report unlocked” and focuses the report h1, which is programmatically focusable and has a visible focus style.",
    "Password toggle has an action-oriented changing name without aria-pressed.",
    "Password visibility toggle uses a changing action name without aria-pressed.",
    "Password-field help and error descriptions remain associated.",
    "Report-specific titles and the page-level footer are present.",
    "Revocation confirmations take precedence over the creation message while the new URL remains visible.",
    "Revocation status takes precedence in the live region and focus returns to the Existing links heading.",
    "Share URL creation announces availability and moves focus to the URL field.",
    "The page-level footer is outside main.",
    "Validation focus follows DOM order."
  ],
  "notes": [
    {
      "skill": "keyboard-navigator",
      "note": "Static review only; runtime keyboard behavior was not verified."
    },
    {
      "skill": "live-region-controller",
      "note": "Source review only; screen-reader behavior was not manually verified."
    }
  ],
  "counts": {
    "critical": 0,
    "serious": 0,
    "moderate": 0,
    "minor": 0
  },
  "components": [],
  "score": 100,
  "grade": "A",
  "penalty": 0,
  "checks": 17,
  "generated": "2026-12-04",
  "template": "web"
}
```
