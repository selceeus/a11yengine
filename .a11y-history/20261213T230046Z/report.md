# Web Accessibility Audit

An audit of web content, run on 2026-12-13. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-12-13 |
| Scope | 1 item |
| Skills run | aria-specialist, forms-specialist, keyboard-navigator |
| Tooling | node v24.17.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 10 |

Audited:

- `resources/js/components/scheduled-scan-form.tsx`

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

10 checks ran and found nothing.

- Both inputs expose aria-invalid only when their corresponding server error is present.
- Field-level server errors are associated with their inputs and clear when corrected.
- Full-site page limits are visibly labeled and constrained to 1–500 pages.
- Property defaults initialize new schedule controls, and saved schedule settings initialize review controls.
- The controls are rendered only for full-site scans; no custom keyboard handlers or positive tabindex values were added.
- The help text explains that the starting page and discovered pages count toward the page limit.
- The new page limit and sitemap controls are native inputs in the form's DOM order.
- The page-limit control is focused when its server validation fails.
- The page-limit field has a visible label, range guidance, and conditional error description.
- The sitemap option is a natively labeled checkbox with associated help and conditional error text.

## Needs a human

Items a skill could not decide, or could not check automatically.

- **forms-specialist**: The pre-implementation findings were addressed. Targeted scheduled-scan feature tests, TypeScript, and ESLint passed.
- **keyboard-navigator**: The pre-implementation keyboard finding was addressed; no post-change specialist re-review was performed.
- **aria-specialist**: The pre-implementation findings were addressed. No post-change specialist re-review was performed.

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
    "keyboard-navigator"
  ],
  "scope": [
    "resources/js/components/scheduled-scan-form.tsx"
  ],
  "findings": [],
  "passed": [
    "Both inputs expose aria-invalid only when their corresponding server error is present.",
    "Field-level server errors are associated with their inputs and clear when corrected.",
    "Full-site page limits are visibly labeled and constrained to 1–500 pages.",
    "Property defaults initialize new schedule controls, and saved schedule settings initialize review controls.",
    "The controls are rendered only for full-site scans; no custom keyboard handlers or positive tabindex values were added.",
    "The help text explains that the starting page and discovered pages count toward the page limit.",
    "The new page limit and sitemap controls are native inputs in the form's DOM order.",
    "The page-limit control is focused when its server validation fails.",
    "The page-limit field has a visible label, range guidance, and conditional error description.",
    "The sitemap option is a natively labeled checkbox with associated help and conditional error text."
  ],
  "notes": [
    {
      "skill": "forms-specialist",
      "note": "The pre-implementation findings were addressed. Targeted scheduled-scan feature tests, TypeScript, and ESLint passed."
    },
    {
      "skill": "keyboard-navigator",
      "note": "The pre-implementation keyboard finding was addressed; no post-change specialist re-review was performed."
    },
    {
      "skill": "aria-specialist",
      "note": "The pre-implementation findings were addressed. No post-change specialist re-review was performed."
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
  "checks": 10,
  "generated": "2026-12-13",
  "template": "web"
}
```
