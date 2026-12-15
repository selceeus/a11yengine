# Web Accessibility Audit

An audit of web content, run on 2026-12-15. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-12-15 |
| Scope | 5 items |
| Skills run | aria-specialist, keyboard-navigator, tables-data-specialist |
| Tooling | node v24.17.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 11 |

Audited:

- `resources/js/components/AuditPdfStatistics.tsx`
- `resources/js/components/FindingStatisticsTable.tsx`
- `resources/js/pages/audits/show.tsx`
- `resources/js/pages/shared/show.tsx`
- `resources/views/audits/pdf.blade.php`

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

11 checks ran and found nothing.

- Caption IDs are distinct across the provided audit and shared report usages.
- Column headers use th with scope=col; scan, document, and violation rows use scope=row where appropriate.
- Empty report states are presented as text rather than empty data tables.
- Named scroll regions reference captions, and section labels reference matching headings.
- Native tables, captions, scoped headers, and DOM order are used.
- No positive tabindex values or non-native click targets were found.
- Scrollable report table wrappers are keyboard-focusable and show a visible focus outline.
- Scrollable table wrappers are keyboard-focusable and named by their captions.
- Statistics tables use native table captions and scoped row/column headers.
- Tables have descriptive captions placed first inside each table.
- Visible horizontal-scroll instructions were added beside responsive report tables.

## Needs a human

Items a skill could not decide, or could not check automatically.

- **keyboard-navigator**: Runtime keyboard traversal was not verified; the report pages require specific audit data.
- **tables-data-specialist**: The initial review identified missing visible scroll instructions; they were added before final validation.
- **aria-specialist**: Static source review only; rendered DOM was not tested.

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
    "keyboard-navigator",
    "tables-data-specialist"
  ],
  "scope": [
    "resources/js/components/AuditPdfStatistics.tsx",
    "resources/js/components/FindingStatisticsTable.tsx",
    "resources/js/pages/audits/show.tsx",
    "resources/js/pages/shared/show.tsx",
    "resources/views/audits/pdf.blade.php"
  ],
  "findings": [],
  "passed": [
    "Caption IDs are distinct across the provided audit and shared report usages.",
    "Column headers use th with scope=col; scan, document, and violation rows use scope=row where appropriate.",
    "Empty report states are presented as text rather than empty data tables.",
    "Named scroll regions reference captions, and section labels reference matching headings.",
    "Native tables, captions, scoped headers, and DOM order are used.",
    "No positive tabindex values or non-native click targets were found.",
    "Scrollable report table wrappers are keyboard-focusable and show a visible focus outline.",
    "Scrollable table wrappers are keyboard-focusable and named by their captions.",
    "Statistics tables use native table captions and scoped row/column headers.",
    "Tables have descriptive captions placed first inside each table.",
    "Visible horizontal-scroll instructions were added beside responsive report tables."
  ],
  "notes": [
    {
      "skill": "keyboard-navigator",
      "note": "Runtime keyboard traversal was not verified; the report pages require specific audit data."
    },
    {
      "skill": "tables-data-specialist",
      "note": "The initial review identified missing visible scroll instructions; they were added before final validation."
    },
    {
      "skill": "aria-specialist",
      "note": "Static source review only; rendered DOM was not tested."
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
  "checks": 11,
  "generated": "2026-12-15",
  "template": "web"
}
```
