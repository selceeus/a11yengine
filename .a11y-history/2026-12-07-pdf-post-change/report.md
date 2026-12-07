# Web Accessibility Audit

An audit of web content, run on 2026-12-07. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-12-07 |
| Scope | 30 items |
| Skills run | alt-text-headings, contrast-master, keyboard-navigator, tables-data-specialist |
| Tooling | node v24.17.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 53 |

Audited:

- `C:\laragon\www\a11yengine\resources\js\components\report-export-links.tsx`
- `C:\laragon\www\a11yengine\resources\js\pages\audits\show.tsx (header region)`
- `C:\laragon\www\a11yengine\resources\js\pages\content-audit\show.tsx (header region)`
- `C:\laragon\www\a11yengine\resources\js\pages\governance\show.tsx (header region)`
- `C:\laragon\www\a11yengine\resources\js\pages\risk-advisory\show.tsx (header region)`
- `C:\laragon\www\a11yengine\resources\views\audits\pdf.blade.php`
- `C:\laragon\www\a11yengine\resources\views\conformance-reports\pdf.blade.php`
- `C:\laragon\www\a11yengine\resources\views\content-audit\pdf.blade.php`
- `C:\laragon\www\a11yengine\resources\views\governance-reports\pdf.blade.php`
- `C:\laragon\www\a11yengine\resources\views\pdf\layout.blade.php`
- `C:\laragon\www\a11yengine\resources\views\risk-advisory\pdf.blade.php`
- `resources/js/components/report-export-links.tsx`
- `resources/js/pages/audits/show.tsx (header, back link and export controls)`
- `resources/js/pages/audits/show.tsx (header, back link, export controls)`
- `resources/js/pages/audits/show.tsx (header/back link/export controls)`
- `resources/js/pages/content-audit/show.tsx (header, back link and export controls)`
- `resources/js/pages/content-audit/show.tsx (header, back link, export controls)`
- `resources/js/pages/content-audit/show.tsx (header/back link/export controls)`
- `resources/js/pages/governance/show.tsx (header, back link and export controls)`
- `resources/js/pages/governance/show.tsx (header, back link, export controls)`
- `resources/js/pages/governance/show.tsx (header/back link/export controls)`
- `resources/js/pages/risk-advisory/show.tsx (header, back link and export controls)`
- `resources/js/pages/risk-advisory/show.tsx (header, back link, export controls)`
- `resources/js/pages/risk-advisory/show.tsx (header/back link/export controls)`
- `resources/views/audits/pdf.blade.php`
- `resources/views/conformance-reports/pdf.blade.php`
- `resources/views/content-audit/pdf.blade.php`
- `resources/views/governance-reports/pdf.blade.php`
- `resources/views/pdf/layout.blade.php`
- `resources/views/risk-advisory/pdf.blade.php`

## Executive summary

Pass. No critical or serious findings.

The headline numbers for this run.

| Measure | Value |
|---|---|
| Score | 97 out of 100 |
| Grade | A |
| Findings | 8 |
| Blocking (critical plus serious) | 0 |
| Verdict | Pass |

## Severity breakdown

Counts by severity, highest impact first.

| Severity | Count | What it means |
|---|---:|---|
| critical | 0 | Blocks a person from completing the task |
| serious | 0 | Major barrier with a difficult workaround |
| moderate | 2 | Real friction, workaround exists |
| minor | 6 | Noticeable but rarely blocking |

## Findings

8 findings, ordered by severity then by rule.

### Moderate (2)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `HEADING-MISUSE` | 1.3.1 A | resources/js/pages/governance/show.tsx:316 | The on-screen header splits the page title across headings: the h1 is only the scope label, and the document type 'Governance Report' is an h2 subtitle with no section content of its own. | Use a single h1, 'Governance Report — {scopeLabel}', to match the Head title, the print header and the PDF h1. Change the h2 'Governance Report' to plain text or remove it, so the first real h2 is the first content section. |
| `KBD-SCROLL-CONTAINER-UNFOCUSABLE` | 2.1.1 A | resources/views/pdf/layout.blade.php:26 | In the HTML export, .table-wrap is a horizontal scroll container (overflow-x: auto) with no tabindex, so keyboard users in browsers that do not auto-focus scrollers cannot scroll wide tables. | On each .table-wrap div, add tabindex="0", role="region" and aria-labelledby pointing to an id on the table's <caption>. Add a visible focus style to the layout, for example .table-wrap:focus-visible { outline: 2px solid #1d4ed8; outline-offset: 2px; }. PDF output is not affected because the rule sits in @media screen. |

### Minor (6)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `PAGE-TITLE` | 2.4.2 A | resources/js/pages/audits/show.tsx:206 | The page title is the raw audit title alone, unlike the other report pages and the PDF. It omits the report type, can be empty, and duplicates titles across properties. | Use <Head title={`${audit.title \|\| 'Accessibility Audit'} — ${audit.property?.name ?? ''} — Accessibility Audit`} />, matching the PDF title pattern. Apply the same fallback to the h1 at line 220. |
| `STRUCT-LINK-GROUP` | 1.3.1 A | resources/js/components/report-export-links.tsx:25 | The set of four download links is a bare flex div, so screen reader users get no list count or group name for the export options. | Render the links as <ul className="flex flex-wrap items-center gap-2" aria-label="Export report"> with each link in an <li>. Alternatively, wrap them in <div role="group" aria-label="Export report">. The link text itself ('Download tagged PDF report' and so on) is already descriptive. |
| `TABLE-EMPTY-ROWHEADER` | 1.3.1 A | resources/views/audits/pdf.blade.php:112 | Row header cells fall back to an empty string when the title is missing, so a data row can be tagged with an empty TH and announced without an identifier. | Provide a non-empty fallback, as the h3 at line 163 already does, for example {{ $risk['title'] ?? 'Risk '.$loop->iteration }}. Apply the same fallback at audits:144 (issue title), governance-reports:177 (recommendation title) and content-audit:70 (issue). |
| `TABLE-ROWHEADER-002` | 1.3.1 A | resources/views/audits/pdf.blade.php:144 | The Issue Details row header can be an empty TH when an issue has no title. | Fall back to the rule key or a numbered label, for example {{ $issue['title'] ?? $issue['rule_key'] ?? 'Issue '.$loop->iteration }}. |
| `TABLE-ROWHEADER-002` | 1.3.1 A | resources/views/content-audit/pdf.blade.php:70 | The Content Issues row header can be an empty TH when an issue has neither an issue nor a description value. | Add a final fallback, for example ?? 'Issue '.$loop->iteration. |
| `TABLE-ROWHEADER-002` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:177 | The Recommendations row header can be an empty TH when a recommendation has no title. | Use a non-empty fallback, for example {{ $recommendation['title'] ?? 'Recommendation '.$loop->iteration }}. |

## Remediation priorities

Fix these components first. Each one carries the same defect in several places, so one fix clears every instance.

| Component | Instances | Worst severity | Rules |
|---|---:|---|---|
| report show header | 2 | moderate | `HEADING-MISUSE`, `PAGE-TITLE` |

The remaining 8 moderate and minor findings can follow in normal work.

## Delta tracking

Movement since the previous report.

| Change | Count |
|---|---:|
| Fixed | 1 |
| New | 1 |
| Persistent | 7 |
| Regressed | 0 |

Score moved from 97 to 97.

## What passed

45 checks ran and found nothing.

- 1.4.1 use of color: severity, priority, status and score values now render as plain text with no color-coded classes, so no meaning depends on hue.
- 1.4.11 structure in pdf/layout: th/td gridlines, dl.stats boxes, pre, .notice, the h2 rule and the footer rule all use #6b7280. That is 4.83:1 on white and 4.39:1 against the #f3f4f6 header cells. This resolves the earlier failures for the #e5e7eb (1.24:1) and #c5d3ea (1.51:1) table and card borders.
- 1.4.3 text in pdf/layout: body #1f2937 on white is 14.68:1, h1/h2/h3 and dl.stats dd #111827 is 17.74:1, .subtitle/dt #4b5563 is 7.56:1, th text #1f2937 on #f3f4f6 is 13.34:1, and footer #4b5563 at 9pt is 7.56:1. These resolve the earlier failures for the #9ca3af footer (2.54:1) and the .status-pass/.status-partial text (3.30:1 / 3.19:1).
- ACR remarks cell: whitespace is now built in @php and emitted on one line, so pre-wrap no longer leaks template indentation
- All 5 PDF titles and h1s are descriptive and include document type and property/product (2.4.2, 2.4.6)
- All PDF data tables have <caption>, scope="col" headers and a row header
- All five PDF templates now inherit one shared <style> block from pdf/layout.blade.php. They have no inline style attributes, hex colors or color classes of their own.
- Audit remediation h3 now title-first with priority moved to a paragraph; fallback title provided
- Audits '#' header renamed to 'Rank'; the risk advisory header is now 'Risk reduction score', with a scale explanation before the table
- Back links in all 4 show pages have descriptive aria-label with aria-hidden icon
- Back links on the show pages: the ArrowLeft icon in text-muted-foreground is about 4.56:1 on #f3f3f3 and 5.06:1 on white in light mode, and about 7.63:1 in dark mode, so it meets 3:1 for meaningful graphics. Focus uses the global a:focus-visible outline (2px var(--foreground)), which has high contrast in both themes.
- Back links: aria-label values are "Back to audits", "Back to governance reports", "Back to risk advisories" and "Back to content audits".
- Compliance status in audits and governance moved from a div grid to a captioned table with column and row headers
- Compliance status rendered as captioned tables with scope=col and row headers
- Conformance notice now has an 'About this report' h2
- Decorative icons: the Download icons in ReportExportLinks and the ArrowLeft icons in all four back links have aria-hidden="true".
- Every column header in all five templates has scope="col" inside <thead>
- Every data table has a row header with <th scope="row"> on a meaningful identifier column
- Every data table in all five templates now has a <caption> as its first child (audits: 3; governance: 4; risk advisory: 1; content audit: 1; ACR: 1)
- Every h2/h3 block wrapped in <section aria-labelledby>, giving one Sect per bookmark
- Executive summary/narrative headings only rendered when content exists
- Export semantics: ReportExportLinks renders native <a href download> inside Button asChild. No onClick or window.print() is left in the audits, governance, risk-advisory or content-audit headers, and no role override.
- Focus order: the same consistent sequence on every page is back link, heading region, then exports in the fixed order HTML, PDF, CSV, JSON, then Delete (governance). DOM order matches the visual order, and no positive tabindex is used.
- Focus visible: export links inherit the Button focus-visible ring through asChild.
- Heading hierarchy in all 5 PDF templates: h1 → h2 sections → h3 only for audit remediations and conformance evaluation methods; no skipped levels
- Label-in-name 2.5.3: the visible text is the full accessible name and no aria-label overrides it on export links.
- Link purpose 2.4.4: labels are "Download HTML report", "Download tagged PDF report", "Download CSV report" and "Download JSON report", matching the ACR header pattern.
- Lists: <ul> for evaluation methods, <ol> for remediation steps, <pre><code> for code examples
- New-tab behaviour: no target="_blank" on any export link, and no inaccurate "opens in a new tab" text.
- No <img>, <svg> or media in PDF templates; Download and ArrowLeft icons are aria-hidden="true"
- No layout tables; no colspan or rowspan, so headers/id association is not required
- No print button or other interactive controls remain in any PDF template
- PDF/HTML templates: no interactive elements, tabindex, outline suppression, or new-tab links in the layout or any of the five report templates. The <pre> blocks use pre-wrap, so they do not scroll horizontally.
- Shared layout print CSS uses thead { display: table-header-group } and tr { break-inside: avoid }, and no longer sets page-break-inside: avoid on table
- Show-page h1 headings and the print-only headers inherit --foreground and have high contrast in both themes.
- Stat cards and report details use <dl>/<dt>/<dd> with label before value
- Summary statistics in all four migrated templates use <dl class="stats"> with dt (label) before dd (value)
- Tables render only inside @if guards, so no empty tables are tagged
- Target size 2.5.8: export links are size="sm" (h-8, 32px). The back links are about 20px but have no adjacent targets within the 24px spacing circle, so the spacing exception applies.
- The print-only <button> was removed from the PDF templates
- pdf/layout: html lang="en", meta charset, <title> from section, single h1 in <header>, all content inside <main>, <footer> at body level (3.1.1, 2.4.2, 1.3.1)
- report-export-links.tsx and the show.tsx header regions contain no tables, so there are no table findings in that region
- report-export-links.tsx focus: focus-visible:ring-ring/50 at 3px is about 3.35:1 against the background in light mode and about 4.75:1 in dark mode, so it meets 3:1.
- report-export-links.tsx: the outline Button link text inherits --foreground #0f172a on --background #f3f3f3, about 18.9:1. On hover it is --accent-foreground on --accent, about 16.4:1. Each control has a visible text label, so its faint --input border (1.13:1 light, 1.31:1 dark) is not needed to identify it.
- risk-advisory, content-audit show pages: single visible h1 matching Head title; print-only h1 is display:none on screen so only one h1 is exposed at a time

## Needs a human

Items a skill could not decide, or could not check automatically.

- **alt-text-headings**: Confirm that the Chromium PDF call still sets tagged: true and outline: true; bookmarks depend on it, not on the markup alone.
- **alt-text-headings**: Back-link targets are icon-only at h-5 w-5 (20×20 px), which may fall below the 2.5.8 24×24 minimum unless spacing compensates. This is outside this skill's domain; refer to the keyboard/target-size specialist.
- **alt-text-headings**: The show pages keep a hidden print:block h1 next to the screen h1. That is fine while the screen header is print:hidden, but audits/show.tsx's header has no print:hidden, so check browser print output for a duplicate h1 if that page also has a print header outside the reviewed region.
- **alt-text-headings**: The generated PDFs were not validated with veraPDF; only the templates were reviewed.
- **contrast-master**: OKLCH theme tokens were converted to sRGB as achromatic grays (chroma 0 or close to it) to compute ratios. Rendered colors were not measured in a browser.
- **contrast-master**: The ratios assume the show-page header sits on --background or a white card. If it is placed on another surface, recheck the muted back-link icon.
- **contrast-master**: The back-link target size (h-5 w-5 icon, 2.5.8) and the Badge components outside the header region are outside this re-review's contrast scope.
- **keyboard-navigator**: The table-wrap finding depends on the browser. Chromium 130+ and Firefox focus scroll containers without focusable children automatically, but Safari and older browsers do not. Adding an explicit tabindex keeps behaviour the same in all browsers.
- **keyboard-navigator**: governance/show.tsx:347-351: while deleting, the Delete button's only content is <Spinner role="status" aria-label="Loading">, so its name changes to "Loading" and a live region sits inside a button. Consider keeping visible text such as "Deleting…" with an aria-hidden spinner. This is outside the export scope and is recorded only for follow-up.
- **keyboard-navigator**: Only keep the "Download tagged PDF report" label if every report type's PDF endpoint produces tagged output. That needs to be checked separately with veraPDF.
- **tables-data-specialist**: audits/pdf.blade.php line 82 reads $item['status'] without ?? when compliance_status[$key] is an array with no 'status' key. Laravel turns that warning into an ErrorException and the PDF would fail to render. This is a data robustness issue outside the table domain; route it to the backend reviewer.
- **tables-data-specialist**: show.tsx pages still contain on-screen <table> elements (for example audits/show.tsx:466, 669, 738; content-audit/show.tsx:206, 303; risk-advisory/show.tsx:166) whose <th> elements have no scope and whose tables have no caption. They were outside the requested region and were not reviewed as findings.
- **tables-data-specialist**: Whether Chromium's generateTaggedPDF emits /Scope from scope attributes and a Caption tag from <caption> should be confirmed with veraPDF (PDF/UA-1) on a generated sample.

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
    "contrast-master",
    "keyboard-navigator",
    "tables-data-specialist"
  ],
  "scope": [
    "C:\\laragon\\www\\a11yengine\\resources\\js\\components\\report-export-links.tsx",
    "C:\\laragon\\www\\a11yengine\\resources\\js\\pages\\audits\\show.tsx (header region)",
    "C:\\laragon\\www\\a11yengine\\resources\\js\\pages\\content-audit\\show.tsx (header region)",
    "C:\\laragon\\www\\a11yengine\\resources\\js\\pages\\governance\\show.tsx (header region)",
    "C:\\laragon\\www\\a11yengine\\resources\\js\\pages\\risk-advisory\\show.tsx (header region)",
    "C:\\laragon\\www\\a11yengine\\resources\\views\\audits\\pdf.blade.php",
    "C:\\laragon\\www\\a11yengine\\resources\\views\\conformance-reports\\pdf.blade.php",
    "C:\\laragon\\www\\a11yengine\\resources\\views\\content-audit\\pdf.blade.php",
    "C:\\laragon\\www\\a11yengine\\resources\\views\\governance-reports\\pdf.blade.php",
    "C:\\laragon\\www\\a11yengine\\resources\\views\\pdf\\layout.blade.php",
    "C:\\laragon\\www\\a11yengine\\resources\\views\\risk-advisory\\pdf.blade.php",
    "resources/js/components/report-export-links.tsx",
    "resources/js/pages/audits/show.tsx (header, back link and export controls)",
    "resources/js/pages/audits/show.tsx (header, back link, export controls)",
    "resources/js/pages/audits/show.tsx (header/back link/export controls)",
    "resources/js/pages/content-audit/show.tsx (header, back link and export controls)",
    "resources/js/pages/content-audit/show.tsx (header, back link, export controls)",
    "resources/js/pages/content-audit/show.tsx (header/back link/export controls)",
    "resources/js/pages/governance/show.tsx (header, back link and export controls)",
    "resources/js/pages/governance/show.tsx (header, back link, export controls)",
    "resources/js/pages/governance/show.tsx (header/back link/export controls)",
    "resources/js/pages/risk-advisory/show.tsx (header, back link and export controls)",
    "resources/js/pages/risk-advisory/show.tsx (header, back link, export controls)",
    "resources/js/pages/risk-advisory/show.tsx (header/back link/export controls)",
    "resources/views/audits/pdf.blade.php",
    "resources/views/conformance-reports/pdf.blade.php",
    "resources/views/content-audit/pdf.blade.php",
    "resources/views/governance-reports/pdf.blade.php",
    "resources/views/pdf/layout.blade.php",
    "resources/views/risk-advisory/pdf.blade.php"
  ],
  "findings": [
    {
      "rule": "HEADING-MISUSE",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/js/pages/governance/show.tsx:316",
      "summary": "The on-screen header splits the page title across headings: the h1 is only the scope label, and the document type 'Governance Report' is an h2 subtitle with no section content of its own.",
      "fix": "Use a single h1, 'Governance Report — {scopeLabel}', to match the Head title, the print header and the PDF h1. Change the h2 'Governance Report' to plain text or remove it, so the first real h2 is the first content section.",
      "evidence": "<h1 className=\"mb-4 font-bold\">{scopeLabel}</h1>\n<h2 className=\"mb-4\">Governance Report</h2>",
      "component": "report show header",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "KBD-SCROLL-CONTAINER-UNFOCUSABLE",
      "wcag": "2.1.1 A",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/views/pdf/layout.blade.php:26",
      "summary": "In the HTML export, .table-wrap is a horizontal scroll container (overflow-x: auto) with no tabindex, so keyboard users in browsers that do not auto-focus scrollers cannot scroll wide tables.",
      "fix": "On each .table-wrap div, add tabindex=\"0\", role=\"region\" and aria-labelledby pointing to an id on the table's <caption>. Add a visible focus style to the layout, for example .table-wrap:focus-visible { outline: 2px solid #1d4ed8; outline-offset: 2px; }. PDF output is not affected because the rule sits in @media screen.",
      "evidence": "@media screen { .table-wrap { overflow-x: auto; } } — used at conformance-reports/pdf.blade.php:45, audits/pdf.blade.php:64,95,128, governance-reports/pdf.blade.php:64,96,126,161, risk-advisory/pdf.blade.php:50, content-audit/pdf.blade.php:53",
      "component": "pdf.layout .table-wrap",
      "foundBy": [
        "keyboard-navigator",
        "tables-data-specialist"
      ],
      "alsoReportedAs": [
        "TABLE-SCROLL-001"
      ]
    },
    {
      "rule": "PAGE-TITLE",
      "wcag": "2.4.2 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/js/pages/audits/show.tsx:206",
      "summary": "The page title is the raw audit title alone, unlike the other report pages and the PDF. It omits the report type, can be empty, and duplicates titles across properties.",
      "fix": "Use <Head title={`${audit.title || 'Accessibility Audit'} — ${audit.property?.name ?? ''} — Accessibility Audit`} />, matching the PDF title pattern. Apply the same fallback to the h1 at line 220.",
      "evidence": "<Head title={audit.title} />",
      "component": "report show header",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "STRUCT-LINK-GROUP",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/js/components/report-export-links.tsx:25",
      "summary": "The set of four download links is a bare flex div, so screen reader users get no list count or group name for the export options.",
      "fix": "Render the links as <ul className=\"flex flex-wrap items-center gap-2\" aria-label=\"Export report\"> with each link in an <li>. Alternatively, wrap them in <div role=\"group\" aria-label=\"Export report\">. The link text itself ('Download tagged PDF report' and so on) is already descriptive.",
      "evidence": "<div className=\"flex flex-wrap items-center gap-2\">{…<a href={urlFor(format)} download>…</a>}</div>",
      "component": "ReportExportLinks",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "TABLE-EMPTY-ROWHEADER",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/audits/pdf.blade.php:112",
      "summary": "Row header cells fall back to an empty string when the title is missing, so a data row can be tagged with an empty TH and announced without an identifier.",
      "fix": "Provide a non-empty fallback, as the h3 at line 163 already does, for example {{ $risk['title'] ?? 'Risk '.$loop->iteration }}. Apply the same fallback at audits:144 (issue title), governance-reports:177 (recommendation title) and content-audit:70 (issue).",
      "evidence": "<th scope=\"row\">{{ $risk['title'] ?? '' }}</th>",
      "component": "pdf tables",
      "foundBy": [
        "alt-text-headings",
        "tables-data-specialist"
      ],
      "alsoReportedAs": [
        "TABLE-ROWHEADER-002"
      ]
    },
    {
      "rule": "TABLE-ROWHEADER-002",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/audits/pdf.blade.php:144",
      "summary": "The Issue Details row header can be an empty TH when an issue has no title.",
      "fix": "Fall back to the rule key or a numbered label, for example {{ $issue['title'] ?? $issue['rule_key'] ?? 'Issue '.$loop->iteration }}.",
      "evidence": "<th scope=\"row\">{{ $issue['title'] ?? '' }}</th>",
      "component": "audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-ROWHEADER-002",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/content-audit/pdf.blade.php:70",
      "summary": "The Content Issues row header can be an empty TH when an issue has neither an issue nor a description value.",
      "fix": "Add a final fallback, for example ?? 'Issue '.$loop->iteration.",
      "evidence": "<th scope=\"row\">{{ $issue['issue'] ?? $issue['description'] ?? '' }}</th>",
      "component": "content-audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-ROWHEADER-002",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/governance-reports/pdf.blade.php:177",
      "summary": "The Recommendations row header can be an empty TH when a recommendation has no title.",
      "fix": "Use a non-empty fallback, for example {{ $recommendation['title'] ?? 'Recommendation '.$loop->iteration }}.",
      "evidence": "<th scope=\"row\">{{ $recommendation['title'] ?? '' }}</th>",
      "component": "governance-report-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    }
  ],
  "passed": [
    "1.4.1 use of color: severity, priority, status and score values now render as plain text with no color-coded classes, so no meaning depends on hue.",
    "1.4.11 structure in pdf/layout: th/td gridlines, dl.stats boxes, pre, .notice, the h2 rule and the footer rule all use #6b7280. That is 4.83:1 on white and 4.39:1 against the #f3f4f6 header cells. This resolves the earlier failures for the #e5e7eb (1.24:1) and #c5d3ea (1.51:1) table and card borders.",
    "1.4.3 text in pdf/layout: body #1f2937 on white is 14.68:1, h1/h2/h3 and dl.stats dd #111827 is 17.74:1, .subtitle/dt #4b5563 is 7.56:1, th text #1f2937 on #f3f4f6 is 13.34:1, and footer #4b5563 at 9pt is 7.56:1. These resolve the earlier failures for the #9ca3af footer (2.54:1) and the .status-pass/.status-partial text (3.30:1 / 3.19:1).",
    "ACR remarks cell: whitespace is now built in @php and emitted on one line, so pre-wrap no longer leaks template indentation",
    "All 5 PDF titles and h1s are descriptive and include document type and property/product (2.4.2, 2.4.6)",
    "All PDF data tables have <caption>, scope=\"col\" headers and a row header",
    "All five PDF templates now inherit one shared <style> block from pdf/layout.blade.php. They have no inline style attributes, hex colors or color classes of their own.",
    "Audit remediation h3 now title-first with priority moved to a paragraph; fallback title provided",
    "Audits '#' header renamed to 'Rank'; the risk advisory header is now 'Risk reduction score', with a scale explanation before the table",
    "Back links in all 4 show pages have descriptive aria-label with aria-hidden icon",
    "Back links on the show pages: the ArrowLeft icon in text-muted-foreground is about 4.56:1 on #f3f3f3 and 5.06:1 on white in light mode, and about 7.63:1 in dark mode, so it meets 3:1 for meaningful graphics. Focus uses the global a:focus-visible outline (2px var(--foreground)), which has high contrast in both themes.",
    "Back links: aria-label values are \"Back to audits\", \"Back to governance reports\", \"Back to risk advisories\" and \"Back to content audits\".",
    "Compliance status in audits and governance moved from a div grid to a captioned table with column and row headers",
    "Compliance status rendered as captioned tables with scope=col and row headers",
    "Conformance notice now has an 'About this report' h2",
    "Decorative icons: the Download icons in ReportExportLinks and the ArrowLeft icons in all four back links have aria-hidden=\"true\".",
    "Every column header in all five templates has scope=\"col\" inside <thead>",
    "Every data table has a row header with <th scope=\"row\"> on a meaningful identifier column",
    "Every data table in all five templates now has a <caption> as its first child (audits: 3; governance: 4; risk advisory: 1; content audit: 1; ACR: 1)",
    "Every h2/h3 block wrapped in <section aria-labelledby>, giving one Sect per bookmark",
    "Executive summary/narrative headings only rendered when content exists",
    "Export semantics: ReportExportLinks renders native <a href download> inside Button asChild. No onClick or window.print() is left in the audits, governance, risk-advisory or content-audit headers, and no role override.",
    "Focus order: the same consistent sequence on every page is back link, heading region, then exports in the fixed order HTML, PDF, CSV, JSON, then Delete (governance). DOM order matches the visual order, and no positive tabindex is used.",
    "Focus visible: export links inherit the Button focus-visible ring through asChild.",
    "Heading hierarchy in all 5 PDF templates: h1 → h2 sections → h3 only for audit remediations and conformance evaluation methods; no skipped levels",
    "Label-in-name 2.5.3: the visible text is the full accessible name and no aria-label overrides it on export links.",
    "Link purpose 2.4.4: labels are \"Download HTML report\", \"Download tagged PDF report\", \"Download CSV report\" and \"Download JSON report\", matching the ACR header pattern.",
    "Lists: <ul> for evaluation methods, <ol> for remediation steps, <pre><code> for code examples",
    "New-tab behaviour: no target=\"_blank\" on any export link, and no inaccurate \"opens in a new tab\" text.",
    "No <img>, <svg> or media in PDF templates; Download and ArrowLeft icons are aria-hidden=\"true\"",
    "No layout tables; no colspan or rowspan, so headers/id association is not required",
    "No print button or other interactive controls remain in any PDF template",
    "PDF/HTML templates: no interactive elements, tabindex, outline suppression, or new-tab links in the layout or any of the five report templates. The <pre> blocks use pre-wrap, so they do not scroll horizontally.",
    "Shared layout print CSS uses thead { display: table-header-group } and tr { break-inside: avoid }, and no longer sets page-break-inside: avoid on table",
    "Show-page h1 headings and the print-only headers inherit --foreground and have high contrast in both themes.",
    "Stat cards and report details use <dl>/<dt>/<dd> with label before value",
    "Summary statistics in all four migrated templates use <dl class=\"stats\"> with dt (label) before dd (value)",
    "Tables render only inside @if guards, so no empty tables are tagged",
    "Target size 2.5.8: export links are size=\"sm\" (h-8, 32px). The back links are about 20px but have no adjacent targets within the 24px spacing circle, so the spacing exception applies.",
    "The print-only <button> was removed from the PDF templates",
    "pdf/layout: html lang=\"en\", meta charset, <title> from section, single h1 in <header>, all content inside <main>, <footer> at body level (3.1.1, 2.4.2, 1.3.1)",
    "report-export-links.tsx and the show.tsx header regions contain no tables, so there are no table findings in that region",
    "report-export-links.tsx focus: focus-visible:ring-ring/50 at 3px is about 3.35:1 against the background in light mode and about 4.75:1 in dark mode, so it meets 3:1.",
    "report-export-links.tsx: the outline Button link text inherits --foreground #0f172a on --background #f3f3f3, about 18.9:1. On hover it is --accent-foreground on --accent, about 16.4:1. Each control has a visible text label, so its faint --input border (1.13:1 light, 1.31:1 dark) is not needed to identify it.",
    "risk-advisory, content-audit show pages: single visible h1 matching Head title; print-only h1 is display:none on screen so only one h1 is exposed at a time"
  ],
  "notes": [
    {
      "skill": "alt-text-headings",
      "note": "Confirm that the Chromium PDF call still sets tagged: true and outline: true; bookmarks depend on it, not on the markup alone."
    },
    {
      "skill": "alt-text-headings",
      "note": "Back-link targets are icon-only at h-5 w-5 (20×20 px), which may fall below the 2.5.8 24×24 minimum unless spacing compensates. This is outside this skill's domain; refer to the keyboard/target-size specialist."
    },
    {
      "skill": "alt-text-headings",
      "note": "The show pages keep a hidden print:block h1 next to the screen h1. That is fine while the screen header is print:hidden, but audits/show.tsx's header has no print:hidden, so check browser print output for a duplicate h1 if that page also has a print header outside the reviewed region."
    },
    {
      "skill": "alt-text-headings",
      "note": "The generated PDFs were not validated with veraPDF; only the templates were reviewed."
    },
    {
      "skill": "contrast-master",
      "note": "OKLCH theme tokens were converted to sRGB as achromatic grays (chroma 0 or close to it) to compute ratios. Rendered colors were not measured in a browser."
    },
    {
      "skill": "contrast-master",
      "note": "The ratios assume the show-page header sits on --background or a white card. If it is placed on another surface, recheck the muted back-link icon."
    },
    {
      "skill": "contrast-master",
      "note": "The back-link target size (h-5 w-5 icon, 2.5.8) and the Badge components outside the header region are outside this re-review's contrast scope."
    },
    {
      "skill": "keyboard-navigator",
      "note": "The table-wrap finding depends on the browser. Chromium 130+ and Firefox focus scroll containers without focusable children automatically, but Safari and older browsers do not. Adding an explicit tabindex keeps behaviour the same in all browsers."
    },
    {
      "skill": "keyboard-navigator",
      "note": "governance/show.tsx:347-351: while deleting, the Delete button's only content is <Spinner role=\"status\" aria-label=\"Loading\">, so its name changes to \"Loading\" and a live region sits inside a button. Consider keeping visible text such as \"Deleting…\" with an aria-hidden spinner. This is outside the export scope and is recorded only for follow-up."
    },
    {
      "skill": "keyboard-navigator",
      "note": "Only keep the \"Download tagged PDF report\" label if every report type's PDF endpoint produces tagged output. That needs to be checked separately with veraPDF."
    },
    {
      "skill": "tables-data-specialist",
      "note": "audits/pdf.blade.php line 82 reads $item['status'] without ?? when compliance_status[$key] is an array with no 'status' key. Laravel turns that warning into an ErrorException and the PDF would fail to render. This is a data robustness issue outside the table domain; route it to the backend reviewer."
    },
    {
      "skill": "tables-data-specialist",
      "note": "show.tsx pages still contain on-screen <table> elements (for example audits/show.tsx:466, 669, 738; content-audit/show.tsx:206, 303; risk-advisory/show.tsx:166) whose <th> elements have no scope and whose tables have no caption. They were outside the requested region and were not reviewed as findings."
    },
    {
      "skill": "tables-data-specialist",
      "note": "Whether Chromium's generateTaggedPDF emits /Scope from scope attributes and a Caption tag from <caption> should be confirmed with veraPDF (PDF/UA-1) on a generated sample."
    }
  ],
  "counts": {
    "critical": 0,
    "serious": 0,
    "moderate": 2,
    "minor": 6
  },
  "components": [
    {
      "component": "report show header",
      "count": 2,
      "worst": "moderate",
      "rules": [
        "HEADING-MISUSE",
        "PAGE-TITLE"
      ]
    }
  ],
  "score": 97,
  "grade": "A",
  "penalty": 7.6,
  "checks": 53,
  "generated": "2026-12-07",
  "template": "web"
}
```
