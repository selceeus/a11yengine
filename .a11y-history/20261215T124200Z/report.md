# Web Accessibility Audit

An audit of web content, run on 2026-12-15. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-12-15 |
| Scope | 3 items |
| Skills run | tables-data-specialist |
| Tooling | node v24.17.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 10 |

Audited:

- `resources/js/pages/audits/show.tsx`
- `resources/js/pages/shared/show.tsx`
- `resources/views/audits/pdf.blade.php`

## Executive summary

Pass. No critical or serious findings.

The headline numbers for this run.

| Measure | Value |
|---|---|
| Score | 98 out of 100 |
| Grade | A |
| Findings | 1 |
| Blocking (critical plus serious) | 0 |
| Verdict | Pass |

## Severity breakdown

Counts by severity, highest impact first.

| Severity | Count | What it means |
|---|---:|---|
| critical | 0 | Blocks a person from completing the task |
| serious | 0 | Major barrier with a difficult workaround |
| moderate | 0 | Real friction, workaround exists |
| minor | 1 | Noticeable but rarely blocking |

## Findings

1 findings, ordered by severity then by rule.

### Minor (1)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `TABLE-LABEL-001` | 2.4.6 AA | resources/js/pages/shared/show.tsx:244,570 | Generic title-casing renders WCAG compliance level labels as “Wcag Aa,” obscuring the standard acronym and making level names inconsistent. | Map WCAG level keys to explicit labels such as “WCAG Level AA,” preserving the acronym and clearly identifying each as a level. |

## Remediation priorities

The remaining 1 moderate and minor findings can follow in normal work.

## Needs a human

Items a skill could not decide, or could not check automatically.

- **tables-data-specialist**: No per-scan findings statistics table or row-per-scan display appears in the scoped files, so its header structure, responsive behavior, and keyboard access cannot be assessed. The visible statistics are aggregate summaries or severity breakdowns.
- **tables-data-specialist**: The existing audit and PDF compliance tables use captions and scoped column/row headers. The assessment sections also disclaim conformance determination.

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
    "tables-data-specialist"
  ],
  "scope": [
    "resources/js/pages/audits/show.tsx",
    "resources/js/pages/shared/show.tsx",
    "resources/views/audits/pdf.blade.php"
  ],
  "findings": [
    {
      "rule": "TABLE-LABEL-001",
      "wcag": "2.4.6 AA",
      "severity": "minor",
      "location": "resources/js/pages/shared/show.tsx:244,570",
      "summary": "Generic title-casing renders WCAG compliance level labels as “Wcag Aa,” obscuring the standard acronym and making level names inconsistent.",
      "fix": "Map WCAG level keys to explicit labels such as “WCAG Level AA,” preserving the acronym and clearly identifying each as a level.",
      "evidence": "titleCase(key) and titleCase(level) render the compliance keys.",
      "foundBy": [
        "tables-data-specialist"
      ]
    }
  ],
  "passed": [],
  "notes": [
    {
      "skill": "tables-data-specialist",
      "note": "No per-scan findings statistics table or row-per-scan display appears in the scoped files, so its header structure, responsive behavior, and keyboard access cannot be assessed. The visible statistics are aggregate summaries or severity breakdowns."
    },
    {
      "skill": "tables-data-specialist",
      "note": "The existing audit and PDF compliance tables use captions and scoped column/row headers. The assessment sections also disclaim conformance determination."
    }
  ],
  "counts": {
    "critical": 0,
    "serious": 0,
    "moderate": 0,
    "minor": 1
  },
  "components": [],
  "score": 98,
  "grade": "A",
  "penalty": 1,
  "checks": 10,
  "generated": "2026-12-15",
  "template": "web"
}
```
