# Web Accessibility Audit

An audit of web content, run on 2026-12-04. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-12-04 |
| Scope | 4 items |
| Skills run | alt-text-headings, aria-specialist, contrast-master, forms-specialist, keyboard-navigator, live-region-controller, tables-data-specialist |
| Tooling | node v24.17.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 31 |

Audited:

- `resources/js/components/app-sidebar.tsx`
- `resources/js/pages/conformance-reports/index.tsx`
- `resources/js/pages/conformance-reports/show.tsx`
- `resources/views/conformance-reports/pdf.blade.php`

## Executive summary

Fail. Critical or serious findings must be fixed before this ships.

The headline numbers for this run.

| Measure | Value |
|---|---|
| Score | 82 out of 100 |
| Grade | B |
| Findings | 13 |
| Blocking (critical plus serious) | 2 |
| Verdict | Fail |

## Severity breakdown

Counts by severity, highest impact first.

| Severity | Count | What it means |
|---|---:|---|
| critical | 0 | Blocks a person from completing the task |
| serious | 2 | Major barrier with a difficult workaround |
| moderate | 10 | Real friction, workaround exists |
| minor | 1 | Noticeable but rarely blocking |

## Findings

13 findings, ordered by severity then by rule.

### Serious (2)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `CONTRAST-001` | 1.4.3 AA | resources/js/pages/conformance-reports/index.tsx:138 | Validation error text fails normal-text contrast on the light page background. | Darken the light-theme destructive color to at least 4.5:1 against #F3F3F3 (for example, #d0000a); keep the dark-theme value independently verified. |
| `FOCUS-ROUTE-001` | 2.4.3 A | resources/js/pages/conformance-reports/index.tsx:103; resources/js/pages/conformance-reports/show.tsx:300,315,455 | After Inertia navigation or publishing replaces page content, focus is not moved to a surviving target, so keyboard users can lose their place. | Manage focus after Inertia page updates by focusing the new page h1 with a ref and tabIndex={-1}; after publishing, focus a surviving heading or status target when the publish button is removed. |

### Moderate (10)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `ARIA-DUPLICATE-LANDMARK-NAME` | 2.4.6 AA | resources/js/pages/conformance-reports/index.tsx:131 | The named form and its enclosing section both appear as Create a report landmarks, so users navigating by landmarks encounter duplicate names for different destinations. | Give the form a distinct accessible name, such as New conformance report, or remove its aria-labelledby if it should not be a separate named form landmark. |
| `ARIA-DUPLICATE-LANDMARK-NAME` | 2.4.6 AA | resources/js/pages/conformance-reports/index.tsx:380 | The focusable table scroll region and its enclosing section share the name Saved reports, making their distinct destinations harder to distinguish in landmark navigation. | Keep the focusable scroll region, but give it a distinct name such as Saved reports table; for example, label it from an ID added to the table caption. |
| `ARIA-DUPLICATE-LANDMARK-NAME` | 2.4.6 AA | resources/js/pages/conformance-reports/show.tsx:476 | The focusable criteria-table region and its enclosing section share the name WCAG 2.2 conformance criteria, obscuring their different purposes in landmark navigation. | Keep the focusable scroll region, but give it a distinct name such as WCAG criteria table; for example, label it from an ID added to the table caption. |
| `ARIA-REPEATED-CONTROL-NAME` | 2.4.6 AA | resources/js/pages/conformance-reports/show.tsx:204 | Every criterion-edit textarea is named only Remarks, leaving users navigating among form controls without a distinct criterion-specific name. | Include the criterion number or title in each visible label, such as Remarks for WCAG {criterion.criterion} - {criterion.title}. |
| `FORMS-REQ-01` | 3.3.2 A | resources/js/pages/conformance-reports/index.tsx:146-147 | Required fields in the create form have no visible indication, so sighted users may not know which inputs must be completed. | Add visible Required text to the labels for Property, Product or service name, Evaluation date, and Evaluation methods; retain each control's native required attribute. |
| `FORMS-REQ-01` | 3.3.2 A | resources/js/pages/conformance-reports/show.tsx:156-159 | The required conformance select has no visible indication, so sighted users may not know a response is required. | Add a visible required indicator to the conformance field or its column instruction, while retaining the select's native required attribute. |
| `LANDMARK-MAIN` | 2.4.1 A | resources/views/conformance-reports/pdf.blade.php:98-107 | The export template has no main landmark around the report's primary content. | Keep the page-level header outside and wrap the report details, criteria, and notice in one main element. |
| `LR-LOADING-01` | 4.1.3 AA | resources/js/pages/conformance-reports/index.tsx:346-354; resources/js/pages/conformance-reports/show.tsx:237-247,465-470 | Create, save, and publish progress is conveyed only by changing and disabling the submit button, with no reliable status announcement for longer requests. | Add an always-rendered polite status region for pending actions and announce a concise loading message if a request exceeds two seconds; retain the existing saved confirmation. |
| `LR-PUBLISH-01` | 4.1.3 AA | resources/js/pages/conformance-reports/show.tsx:293-303,455-470 | Publishing has no explicit success or error announcement, so screen-reader users may not learn whether the report was published or why publishing failed. | Keep a polite status region mounted and update it on publish success; render and announce publish errors in an accessible message without moving focus unnecessarily. |
| `LR-VALIDATION-01` | 4.1.3 AA | resources/js/pages/conformance-reports/index.tsx:135-137,183-335; resources/js/pages/conformance-reports/show.tsx:192-228 | Conditionally inserted assertive summary and field alerts can be missed or stack interruptions while focus also moves to the first invalid field. | Keep one concise validation status region mounted before submission and update it when errors arrive. Remove role=alert from field messages; they are already linked with aria-describedby and announced when the invalid field receives focus. |

### Minor (1)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `TABLE-RESPONSIVE-001` | n/a | resources/js/pages/conformance-reports/index.tsx:378-385; resources/js/pages/conformance-reports/show.tsx:476-482 | The horizontally scrollable report tables have no authored visual cue that additional columns extend beyond the viewport. | Add a visible, persistent hint such as Scroll horizontally to view all columns near each table, or another clear visual overflow indicator. |

## Remediation priorities

Then the 2 remaining blocking findings, in this order:

1. `CONTRAST-001` at resources/js/pages/conformance-reports/index.tsx:138. Darken the light-theme destructive color to at least 4.5:1 against #F3F3F3 (for example, #d0000a); keep the dark-theme value independently verified.
2. `FOCUS-ROUTE-001` at resources/js/pages/conformance-reports/index.tsx:103; resources/js/pages/conformance-reports/show.tsx:300,315,455. Manage focus after Inertia page updates by focusing the new page h1 with a ref and tabIndex={-1}; after publishing, focus a surviving heading or status target when the publish button is removed.

The remaining 11 moderate and minor findings can follow in normal work.

## What passed

18 checks ran and found nothing.

- Both forms move focus to the first invalid control after a server validation error.
- Configured light and dark focus-ring colors contrast against their page backgrounds.
- Create-form controls have programmatically associated labels.
- Criterion-edit controls have programmatically associated labels.
- Dark-theme muted and destructive text colors meet 4.5:1 on the dark page background.
- Evaluation-method helper text is programmatically associated with its textarea.
- Export template heading hierarchy: one H1, H2 sections, and a subordinate H3 with no skipped levels.
- Listing and WCAG matrix tables have captions, column headers with scope=col, and data row headers with scope=row.
- Listing and editing page heading hierarchies: one H1 each, followed by descriptive H2 headings with no skipped levels.
- Listing and editing pages inherit a main landmark from the shared application layout.
- Muted foreground text on the light page background: 4.53:1.
- PDF body, subtitle, and table text colors meet 4.5:1 on white.
- Page titles are declared for the listing, editing page, and export template.
- The PDF table has a caption, column and row headers with explicit scope, and full-width table styling.
- The WCAG matrix provides keyboard-focusable horizontal scrolling; its conformance and remarks controls have labels, and validation errors are linked to their controls.
- The listing table's empty state spans all five columns.
- The saved-response confirmation uses an always-rendered role=status region.
- Validation messages are linked to invalid controls, which receive aria-invalid.

## Needs a human

Items a skill could not decide, or could not check automatically.

- **keyboard-navigator**: Static source review only; browser keyboard interaction was not tested.
- **forms-specialist**: Static source review only; keyboard and screen-reader behavior was not runtime-tested.
- **tables-data-specialist**: Responsive browser behavior does not apply to the PDF output.
- **alt-text-headings**: The generated PDF's final tagged structure and browser-rendered document titles were not runtime-verified.
- **contrast-master**: Status and conformance states use visible text labels; no color-only status cue was found.
- **contrast-master**: The export template uses a light print style and defines no dark-mode variant.

## Next steps

1. Fix the 2 blocking findings above, starting with any repeated component.
2. Re-run this audit and check the delta section for regressions.
3. Wire the scan into continuous integration so the next regression is caught before review.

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
    "live-region-controller",
    "tables-data-specialist"
  ],
  "scope": [
    "resources/js/components/app-sidebar.tsx",
    "resources/js/pages/conformance-reports/index.tsx",
    "resources/js/pages/conformance-reports/show.tsx",
    "resources/views/conformance-reports/pdf.blade.php"
  ],
  "findings": [
    {
      "rule": "CONTRAST-001",
      "wcag": "1.4.3 AA",
      "severity": "serious",
      "location": "resources/js/pages/conformance-reports/index.tsx:138",
      "summary": "Validation error text fails normal-text contrast on the light page background.",
      "fix": "Darken the light-theme destructive color to at least 4.5:1 against #F3F3F3 (for example, #d0000a); keep the dark-theme value independently verified.",
      "evidence": "text-destructive resolves to #e7000b against #F3F3F3: 4.30:1, below 4.5:1; the same style appears on validation messages in both pages.",
      "component": "Conformance report validation messages",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "FOCUS-ROUTE-001",
      "wcag": "2.4.3 A",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/js/pages/conformance-reports/index.tsx:103; resources/js/pages/conformance-reports/show.tsx:300,315,455",
      "summary": "After Inertia navigation or publishing replaces page content, focus is not moved to a surviving target, so keyboard users can lose their place.",
      "fix": "Manage focus after Inertia page updates by focusing the new page h1 with a ref and tabIndex={-1}; after publishing, focus a surviving heading or status target when the publish button is removed.",
      "evidence": "Report links and the publish form navigate without focus handling; the show-page h1 has no focus ref or tabIndex, and the publish button is conditional on canPublish.",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "ARIA-DUPLICATE-LANDMARK-NAME",
      "wcag": "2.4.6 AA",
      "severity": "moderate",
      "location": "resources/js/pages/conformance-reports/index.tsx:131",
      "summary": "The named form and its enclosing section both appear as Create a report landmarks, so users navigating by landmarks encounter duplicate names for different destinations.",
      "fix": "Give the form a distinct accessible name, such as New conformance report, or remove its aria-labelledby if it should not be a separate named form landmark.",
      "evidence": "The form and enclosing section both use aria-labelledby=create-report-heading.",
      "foundBy": [
        "aria-specialist"
      ]
    },
    {
      "rule": "ARIA-DUPLICATE-LANDMARK-NAME",
      "wcag": "2.4.6 AA",
      "severity": "moderate",
      "location": "resources/js/pages/conformance-reports/index.tsx:380",
      "summary": "The focusable table scroll region and its enclosing section share the name Saved reports, making their distinct destinations harder to distinguish in landmark navigation.",
      "fix": "Keep the focusable scroll region, but give it a distinct name such as Saved reports table; for example, label it from an ID added to the table caption.",
      "evidence": "Enclosing section and role=region both use aria-labelledby=reports-heading.",
      "foundBy": [
        "aria-specialist"
      ]
    },
    {
      "rule": "ARIA-DUPLICATE-LANDMARK-NAME",
      "wcag": "2.4.6 AA",
      "severity": "moderate",
      "location": "resources/js/pages/conformance-reports/show.tsx:476",
      "summary": "The focusable criteria-table region and its enclosing section share the name WCAG 2.2 conformance criteria, obscuring their different purposes in landmark navigation.",
      "fix": "Keep the focusable scroll region, but give it a distinct name such as WCAG criteria table; for example, label it from an ID added to the table caption.",
      "evidence": "Enclosing section and role=region both use aria-labelledby=criteria-heading.",
      "foundBy": [
        "aria-specialist"
      ]
    },
    {
      "rule": "ARIA-REPEATED-CONTROL-NAME",
      "wcag": "2.4.6 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/js/pages/conformance-reports/show.tsx:204",
      "summary": "Every criterion-edit textarea is named only Remarks, leaving users navigating among form controls without a distinct criterion-specific name.",
      "fix": "Include the criterion number or title in each visible label, such as Remarks for WCAG {criterion.criterion} - {criterion.title}.",
      "evidence": "The repeated Remarks label is rendered for every criterion row.",
      "foundBy": [
        "aria-specialist"
      ]
    },
    {
      "rule": "FORMS-REQ-01",
      "wcag": "3.3.2 A",
      "severity": "moderate",
      "confidence": "high",
      "location": "resources/js/pages/conformance-reports/index.tsx:146-147",
      "summary": "Required fields in the create form have no visible indication, so sighted users may not know which inputs must be completed.",
      "fix": "Add visible Required text to the labels for Property, Product or service name, Evaluation date, and Evaluation methods; retain each control's native required attribute.",
      "evidence": "The four required controls have labels, but none identifies the field as required.",
      "foundBy": [
        "forms-specialist"
      ]
    },
    {
      "rule": "FORMS-REQ-01",
      "wcag": "3.3.2 A",
      "severity": "moderate",
      "confidence": "high",
      "location": "resources/js/pages/conformance-reports/show.tsx:156-159",
      "summary": "The required conformance select has no visible indication, so sighted users may not know a response is required.",
      "fix": "Add a visible required indicator to the conformance field or its column instruction, while retaining the select's native required attribute.",
      "evidence": "The conformance label is screen-reader-only and does not indicate required status.",
      "foundBy": [
        "forms-specialist"
      ]
    },
    {
      "rule": "LANDMARK-MAIN",
      "wcag": "2.4.1 A",
      "severity": "moderate",
      "location": "resources/views/conformance-reports/pdf.blade.php:98-107",
      "summary": "The export template has no main landmark around the report's primary content.",
      "fix": "Keep the page-level header outside and wrap the report details, criteria, and notice in one main element.",
      "evidence": "The body contains a header, then report sections and a notice, with no main element.",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "LR-LOADING-01",
      "wcag": "4.1.3 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/js/pages/conformance-reports/index.tsx:346-354; resources/js/pages/conformance-reports/show.tsx:237-247,465-470",
      "summary": "Create, save, and publish progress is conveyed only by changing and disabling the submit button, with no reliable status announcement for longer requests.",
      "fix": "Add an always-rendered polite status region for pending actions and announce a concise loading message if a request exceeds two seconds; retain the existing saved confirmation.",
      "evidence": "Progress changes the button text to Creating report, Saving, or Publishing; no pending status region is present.",
      "foundBy": [
        "live-region-controller"
      ]
    },
    {
      "rule": "LR-PUBLISH-01",
      "wcag": "4.1.3 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/js/pages/conformance-reports/show.tsx:293-303,455-470",
      "summary": "Publishing has no explicit success or error announcement, so screen-reader users may not learn whether the report was published or why publishing failed.",
      "fix": "Keep a polite status region mounted and update it on publish success; render and announce publish errors in an accessible message without moving focus unnecessarily.",
      "evidence": "publishForm.post has no outcome handlers, and publishForm errors are not rendered.",
      "foundBy": [
        "live-region-controller"
      ]
    },
    {
      "rule": "LR-VALIDATION-01",
      "wcag": "4.1.3 AA",
      "severity": "moderate",
      "location": "resources/js/pages/conformance-reports/index.tsx:135-137,183-335; resources/js/pages/conformance-reports/show.tsx:192-228",
      "summary": "Conditionally inserted assertive summary and field alerts can be missed or stack interruptions while focus also moves to the first invalid field.",
      "fix": "Keep one concise validation status region mounted before submission and update it when errors arrive. Remove role=alert from field messages; they are already linked with aria-describedby and announced when the invalid field receives focus.",
      "evidence": "Conditional role=alert on the summary and each inline error; onError also focuses the first aria-invalid control.",
      "foundBy": [
        "live-region-controller"
      ]
    },
    {
      "rule": "TABLE-RESPONSIVE-001",
      "wcag": "n/a",
      "severity": "minor",
      "confidence": "high",
      "location": "resources/js/pages/conformance-reports/index.tsx:378-385; resources/js/pages/conformance-reports/show.tsx:476-482",
      "summary": "The horizontally scrollable report tables have no authored visual cue that additional columns extend beyond the viewport.",
      "fix": "Add a visible, persistent hint such as Scroll horizontally to view all columns near each table, or another clear visual overflow indicator.",
      "evidence": "Both wrappers use overflow-x-auto and focusable regions around tables with min-width classes, but provide no visible scroll hint.",
      "foundBy": [
        "tables-data-specialist"
      ]
    }
  ],
  "passed": [
    "Both forms move focus to the first invalid control after a server validation error.",
    "Configured light and dark focus-ring colors contrast against their page backgrounds.",
    "Create-form controls have programmatically associated labels.",
    "Criterion-edit controls have programmatically associated labels.",
    "Dark-theme muted and destructive text colors meet 4.5:1 on the dark page background.",
    "Evaluation-method helper text is programmatically associated with its textarea.",
    "Export template heading hierarchy: one H1, H2 sections, and a subordinate H3 with no skipped levels.",
    "Listing and WCAG matrix tables have captions, column headers with scope=col, and data row headers with scope=row.",
    "Listing and editing page heading hierarchies: one H1 each, followed by descriptive H2 headings with no skipped levels.",
    "Listing and editing pages inherit a main landmark from the shared application layout.",
    "Muted foreground text on the light page background: 4.53:1.",
    "PDF body, subtitle, and table text colors meet 4.5:1 on white.",
    "Page titles are declared for the listing, editing page, and export template.",
    "The PDF table has a caption, column and row headers with explicit scope, and full-width table styling.",
    "The WCAG matrix provides keyboard-focusable horizontal scrolling; its conformance and remarks controls have labels, and validation errors are linked to their controls.",
    "The listing table's empty state spans all five columns.",
    "The saved-response confirmation uses an always-rendered role=status region.",
    "Validation messages are linked to invalid controls, which receive aria-invalid."
  ],
  "notes": [
    {
      "skill": "keyboard-navigator",
      "note": "Static source review only; browser keyboard interaction was not tested."
    },
    {
      "skill": "forms-specialist",
      "note": "Static source review only; keyboard and screen-reader behavior was not runtime-tested."
    },
    {
      "skill": "tables-data-specialist",
      "note": "Responsive browser behavior does not apply to the PDF output."
    },
    {
      "skill": "alt-text-headings",
      "note": "The generated PDF's final tagged structure and browser-rendered document titles were not runtime-verified."
    },
    {
      "skill": "contrast-master",
      "note": "Status and conformance states use visible text labels; no color-only status cue was found."
    },
    {
      "skill": "contrast-master",
      "note": "The export template uses a light print style and defines no dark-mode variant."
    }
  ],
  "counts": {
    "critical": 0,
    "serious": 2,
    "moderate": 10,
    "minor": 1
  },
  "components": [],
  "score": 82,
  "grade": "B",
  "penalty": 27.7,
  "checks": 31,
  "generated": "2026-12-04",
  "template": "web"
}
```
