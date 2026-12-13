# Web Accessibility Audit

An audit of web content, run on 2026-12-13. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-12-13 |
| Scope | 1 item |
| Skills run | aria-specialist, forms-specialist, keyboard-navigator, modal-specialist |
| Tooling | node v24.17.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 12 |

Audited:

- `resources/js/pages/scans/index.tsx`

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

12 checks ran and found nothing.

- All required scan fields now have visible required text.
- Correcting scan fields clears their stale server validation errors.
- The UI integration test verifies keyboard focus and Space activation at 320 CSS pixels.
- The UI integration test verifies the new page-limit and sitemap controls remain within the 320 CSS pixel viewport.
- The disabled Start scan state is explained in a status region.
- The existing scan dialog still closes with Escape and returns focus to its opener.
- The page limit has a visible 1–500 range instruction and its validation error is associated with the input.
- The page-limit input has a visible label, help text, and a valid conditional error description.
- The scan UI integration test verifies the configuration payload and disabled-button explanation.
- The scan modal retains focus containment, Escape dismissal, and focus return.
- The sitemap checkbox follows the page-limit input in DOM and Tab order.
- The sitemap option uses a labeled native checkbox with a valid description reference.

## Needs a human

Items a skill could not decide, or could not check automatically.

- **forms-specialist**: The pre-implementation review findings were addressed in the form.
- **keyboard-navigator**: The new scan controls were exercised by the UI test; the pre-implementation review had not covered them.
- **aria-specialist**: The pre-implementation review findings were addressed in the form.
- **modal-specialist**: The existing dialog structure was retained; additional form controls remain in its scrollable, wrapping content.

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
    "aria-specialist",
    "forms-specialist",
    "keyboard-navigator",
    "modal-specialist"
  ],
  "scope": [
    "resources/js/pages/scans/index.tsx"
  ],
  "findings": [],
  "passed": [
    "All required scan fields now have visible required text.",
    "Correcting scan fields clears their stale server validation errors.",
    "The UI integration test verifies keyboard focus and Space activation at 320 CSS pixels.",
    "The UI integration test verifies the new page-limit and sitemap controls remain within the 320 CSS pixel viewport.",
    "The disabled Start scan state is explained in a status region.",
    "The existing scan dialog still closes with Escape and returns focus to its opener.",
    "The page limit has a visible 1–500 range instruction and its validation error is associated with the input.",
    "The page-limit input has a visible label, help text, and a valid conditional error description.",
    "The scan UI integration test verifies the configuration payload and disabled-button explanation.",
    "The scan modal retains focus containment, Escape dismissal, and focus return.",
    "The sitemap checkbox follows the page-limit input in DOM and Tab order.",
    "The sitemap option uses a labeled native checkbox with a valid description reference."
  ],
  "notes": [
    {
      "skill": "forms-specialist",
      "note": "The pre-implementation review findings were addressed in the form."
    },
    {
      "skill": "keyboard-navigator",
      "note": "The new scan controls were exercised by the UI test; the pre-implementation review had not covered them."
    },
    {
      "skill": "aria-specialist",
      "note": "The pre-implementation review findings were addressed in the form."
    },
    {
      "skill": "modal-specialist",
      "note": "The existing dialog structure was retained; additional form controls remain in its scrollable, wrapping content."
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
  "checks": 12,
  "generated": "2026-12-13",
  "template": "web"
}
```
