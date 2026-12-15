# Web Accessibility Audit

An audit of web content, run on 2026-12-15. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-12-15 |
| Scope | 4 items |
| Skills run | keyboard-navigator, tables-data-specialist |
| Tooling | node v24.17.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 10 |

Audited:

- `resources/js/components/AuditPdfStatistics.tsx`
- `resources/js/components/FindingStatisticsTable.tsx`
- `resources/views/audits/pdf.blade.php`
- `resources/views/pdf/layout.blade.php`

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

6 checks ran and found nothing.

- All six PDF template table regions are keyboard-focusable, named by their captions, and have a visible focus outline in screen styles.
- Both PDF summary tables have only PDF and per-document violation-count columns.
- Both React table scroll regions are keyboard-focusable and define visible focus outlines.
- Both tables retain captions, column headers with scope="col", and row headers with scope="row".
- Neither PDF summary table includes granular issue details or a status column.
- The tables use semantic table markup with captions and scoped headers; no custom keyboard widgets or positive tabindex values were found.

## Needs a human

Items a skill could not decide, or could not check automatically.

- **tables-data-specialist**: The Blade report retains separate WCAG compliance-status and issue-details sections outside the PDF summary table.
- **keyboard-navigator**: Source review only; keyboard behavior and focus styling were not runtime-tested in a browser. PDF-reader navigation and tagging were not assessed.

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
    "keyboard-navigator",
    "tables-data-specialist"
  ],
  "scope": [
    "resources/js/components/AuditPdfStatistics.tsx",
    "resources/js/components/FindingStatisticsTable.tsx",
    "resources/views/audits/pdf.blade.php",
    "resources/views/pdf/layout.blade.php"
  ],
  "findings": [],
  "passed": [
    "All six PDF template table regions are keyboard-focusable, named by their captions, and have a visible focus outline in screen styles.",
    "Both PDF summary tables have only PDF and per-document violation-count columns.",
    "Both React table scroll regions are keyboard-focusable and define visible focus outlines.",
    "Both tables retain captions, column headers with scope=\"col\", and row headers with scope=\"row\".",
    "Neither PDF summary table includes granular issue details or a status column.",
    "The tables use semantic table markup with captions and scoped headers; no custom keyboard widgets or positive tabindex values were found."
  ],
  "notes": [
    {
      "skill": "tables-data-specialist",
      "note": "The Blade report retains separate WCAG compliance-status and issue-details sections outside the PDF summary table."
    },
    {
      "skill": "keyboard-navigator",
      "note": "Source review only; keyboard behavior and focus styling were not runtime-tested in a browser. PDF-reader navigation and tagging were not assessed."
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
  "generated": "2026-12-15",
  "template": "web"
}
```
