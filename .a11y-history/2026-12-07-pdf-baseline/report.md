# Web Accessibility Audit

An audit of web content, run on 2026-12-07. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-12-07 |
| Scope | 10 items |
| Skills run | alt-text-headings, contrast-master, keyboard-navigator, tables-data-specialist |
| Tooling | node v24.17.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 117 |

Audited:

- `C:\laragon\www\a11yengine\resources\js\pages\audits\show.tsx`
- `C:\laragon\www\a11yengine\resources\js\pages\conformance-reports\show.tsx`
- `C:\laragon\www\a11yengine\resources\js\pages\content-audit\show.tsx`
- `C:\laragon\www\a11yengine\resources\js\pages\governance\show.tsx`
- `C:\laragon\www\a11yengine\resources\js\pages\risk-advisory\show.tsx`
- `resources/views/audits/pdf.blade.php`
- `resources/views/conformance-reports/pdf.blade.php`
- `resources/views/content-audit/pdf.blade.php`
- `resources/views/governance-reports/pdf.blade.php`
- `resources/views/risk-advisory/pdf.blade.php`

## Executive summary

Fail. Critical or serious findings must be fixed before this ships.

The headline numbers for this run.

| Measure | Value |
|---|---|
| Score | 70 out of 100 |
| Grade | C |
| Findings | 85 |
| Blocking (critical plus serious) | 19 |
| Verdict | Fail |

## Severity breakdown

Counts by severity, highest impact first.

| Severity | Count | What it means |
|---|---:|---|
| critical | 0 | Blocks a person from completing the task |
| serious | 19 | Major barrier with a difficult workaround |
| moderate | 31 | Real friction, workaround exists |
| minor | 35 | Noticeable but rarely blocking |

## Findings

85 findings, ordered by severity then by rule.

### Serious (19)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `CONTRAST-TEXT-001` | 1.4.3 AA | resources/views/audits/pdf.blade.php:120 | The .status-pass text (#16a34a on white) has a contrast ratio of 3.30:1. It is 10pt at weight 600, which is normal-size text, so it needs 4.5:1. | Change .status-pass to color #15803d (5.02:1) or #166534 (7.13:1). |
| `CONTRAST-TEXT-001` | 1.4.3 AA | resources/views/governance-reports/pdf.blade.php:39 | The .status-pass text (#16a34a on white) has a contrast ratio of 3.30:1. It inherits the 11pt body size, which is normal-size text, so it needs 4.5:1. | Change .status-pass to color #15803d (5.02:1) or #166534. |
| `CONTRAST-TEXT-002` | 1.4.3 AA | resources/views/audits/pdf.blade.php:121 | The .status-partial text (#d97706 on white) has a contrast ratio of 3.19:1. It is 10pt at weight 600, which is normal-size text, so it needs 4.5:1. | Change .status-partial to color #b45309 (5.02:1) or #92400e (7.09:1). |
| `CONTRAST-TEXT-002` | 1.4.3 AA | resources/views/governance-reports/pdf.blade.php:40 | The .status-partial text (#d97706 on white) has a contrast ratio of 3.19:1. It is normal-size text, so it needs 4.5:1. | Change .status-partial to color #b45309 (5.02:1) or #92400e. |
| `CONTRAST-TEXT-003` | 1.4.3 AA | resources/views/audits/pdf.blade.php:165 | The 9pt footer text (#9ca3af on white) has a contrast ratio of 2.54:1, which fails the 4.5:1 minimum. | Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1). |
| `CONTRAST-TEXT-003` | 1.4.3 AA | resources/views/content-audit/pdf.blade.php:35 | The 9pt footer text (#9ca3af on white) has a contrast ratio of 2.54:1, which fails the 4.5:1 minimum. | Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1). |
| `CONTRAST-TEXT-003` | 1.4.3 AA | resources/views/governance-reports/pdf.blade.php:42 | The 9pt footer text (#9ca3af on white) has a contrast ratio of 2.54:1, which fails the 4.5:1 minimum. | Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1). |
| `CONTRAST-TEXT-003` | 1.4.3 AA | resources/views/risk-advisory/pdf.blade.php:38 | The 9pt footer text (#9ca3af on white) has a contrast ratio of 2.54:1, which fails the 4.5:1 minimum. | Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1). |
| `LINK-NO-NAME` | 2.4.4 A | resources/js/pages/audits/show.tsx:212-217 | The back link just before the export group in tab order contains only an ArrowLeft icon and has no accessible name, so a screen reader announces a link with no text. | Add aria-label="Back to audits" to the Link and aria-hidden="true" to the icon. Give it a target size of at least 24×24 px, for example with inline-flex size-6 items-center justify-center. |
| `LINK-NO-NAME` | 2.4.4 A | resources/js/pages/content-audit/show.tsx:85-90 | The back link in the header containing the export controls is icon-only and has no accessible name. | Add aria-label="Back to content audits" and aria-hidden="true" on the ArrowLeft icon. |
| `LINK-NO-NAME` | 2.4.4 A | resources/js/pages/governance/show.tsx:307-312 | The back link in the header containing the export control is icon-only and has no accessible name. | Add aria-label="Back to governance reports" and aria-hidden="true" on the ArrowLeft icon. |
| `LINK-NO-NAME` | 2.4.4 A | resources/js/pages/risk-advisory/show.tsx:64-69 | The back link in the header containing the export controls is icon-only and has no accessible name. | Add aria-label="Back to risk advisories" and aria-hidden="true" on the ArrowLeft icon. |
| `TABLE-SCOPE-001` | 1.3.1 A | resources/views/audits/pdf.blade.php:235-240 | Column headers in Top Risks have no scope="col", so the PDF TH tags may have no Scope attribute (PDF/UA Matterhorn 15-003). | Add scope="col" to every <th> in <thead>. Use the ACR pattern: <th scope="col">. |
| `TABLE-SCOPE-001` | 1.3.1 A | resources/views/audits/pdf.blade.php:265-270 | Column headers in Issue Details have no scope="col". | Add scope="col" to all six <th> elements in <thead>. |
| `TABLE-SCOPE-001` | 1.3.1 A | resources/views/content-audit/pdf.blade.php:79-84 | Column headers in Content Issues have no scope="col". | Add scope="col" to all six <th> elements in <thead>. |
| `TABLE-SCOPE-001` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:121 | Column headers in Remediation Progress have no scope="col". | Add scope="col" to the Category, Resolved, Total and Progress <th> elements. |
| `TABLE-SCOPE-001` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:142-146 | Column headers in Recommendations have no scope="col". | Add scope="col" to all five <th> elements in <thead>. |
| `TABLE-SCOPE-001` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:90 | Column headers in Severity Breakdown have no scope="col". | Change to <th scope="col">Severity</th><th scope="col">Count</th><th scope="col">Percentage</th>. |
| `TABLE-SCOPE-001` | 1.3.1 A | resources/views/risk-advisory/pdf.blade.php:80-85 | Column headers in Prioritized Recommendations have no scope="col". | Add scope="col" to all six <th> elements in <thead>. |

### Moderate (31)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `CONTRAST-NONTEXT-001` | 1.4.11 AA | resources/views/audits/pdf.blade.php:83 | Data-table gridlines are too faint to show cell boundaries in dense multi-column tables: td #e5e7eb is 1.24:1 on white (1.18:1 on #f9fafb zebra rows), and th #c5d3ea is 1.51:1. | Use a gridline color of at least 3:1, for example #6b7280 (4.83:1) as the conformance report does, or #949494 (3.03:1) as the minimum. Apply it to th and td. |
| `CONTRAST-NONTEXT-001` | 1.4.11 AA | resources/views/content-audit/pdf.blade.php:23 | Data-table gridlines are too faint: th #c5d3ea is 1.51:1 and td #e5e7eb is 1.24:1 on white. Long URL and element cells that wrap become hard to separate. | Set the th and td borders to #6b7280 (4.83:1), or to a color of at least 3:1. |
| `CONTRAST-NONTEXT-001` | 1.4.11 AA | resources/views/governance-reports/pdf.blade.php:24 | Data-table gridlines are too faint: th #c5d3ea is 1.51:1 and td #e5e7eb is 1.24:1 on white (1.18:1 on zebra rows). | Set the th and td borders to #6b7280 (4.83:1), or to a color of at least 3:1. |
| `CONTRAST-NONTEXT-001` | 1.4.11 AA | resources/views/risk-advisory/pdf.blade.php:23 | Data-table gridlines are too faint: th #c5d3ea is 1.51:1 and td #e5e7eb is 1.24:1 on white (1.18:1 on zebra rows). | Set the th and td borders to #6b7280 (4.83:1), or to a color of at least 3:1. |
| `KBD-NEWTAB-ATTACHMENT` | 3.2.5 AAA | resources/js/pages/audits/show.tsx:249-259 | The PDF export link uses target="_blank" for a file served as an attachment, so it opens an empty tab or one that closes at once, and the "(opens in a new tab)" text in the accessible name is not true. | Remove target="_blank", rel and the sr-only "(opens in a new tab)" span. Add the download attribute to match the JSON and CSV links, or rely on Content-Disposition: attachment. Use the ACR pattern: <a href={pdfUrl}>Download tagged PDF report</a>. |
| `LANDMARK-MAIN` | 1.3.1 A | resources/views/audits/pdf.blade.php:187 | The report body has no <main> element; the h2 sections sit directly in <body> between <header> and <footer>. | Wrap lines 187-311, from Overall Score through Remediations, in <main>…</main>. Wrap each h2 and its content in a <section aria-labelledby> so the PDF tag tree has a matching section (Sect) element for each bookmark. |
| `LANDMARK-MAIN` | 1.3.1 A | resources/views/content-audit/pdf.blade.php:56 | The report body has no <main> element; all h2 sections sit directly in <body>. | Wrap lines 56-100 in <main>. Wrap each h2 block in a <section aria-labelledby="…">. |
| `LANDMARK-MAIN` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:65 | The report body has no <main> element; all h2 sections sit directly in <body>. | Wrap lines 65-161 in <main>. Wrap each h2 block in a <section aria-labelledby="…">. |
| `LANDMARK-MAIN` | 1.3.1 A | resources/views/risk-advisory/pdf.blade.php:57 | The report body has no <main> element; all h2 sections sit directly in <body>. | Wrap lines 57-101 in <main>. Wrap each h2 block in a <section aria-labelledby="…">. |
| `PAGE-TITLE` | 2.4.2 A | resources/views/content-audit/pdf.blade.php:6 | The document title uses only an internal numeric ID and does not identify the property or date. | Use a title such as: Content Audit — {{ property name }} — {{ generated date }}. |
| `PAGE-TITLE` | 2.4.2 A | resources/views/governance-reports/pdf.blade.php:6 | The document title uses only an internal numeric ID, so the PDF Title and the window title do not identify the property or period. | Use a descriptive title, for example: Governance Report — {{ $report->property?->name }} — {{ period_from }} to {{ period_to }}. Make sure the generator sets DisplayDocTitle so the viewer shows this title. |
| `PAGE-TITLE` | 2.4.2 A | resources/views/risk-advisory/pdf.blade.php:6 | The document title uses only an internal numeric ID and does not identify the property or date. | Use a title such as: Risk Advisory — {{ property name }} — {{ generated date }}. |
| `STRUCT-KEYVALUE` | 1.3.1 A | resources/views/audits/pdf.blade.php:204 | The summary statistic pairs are generic divs, so each number is not programmatically tied to its label. In the PDF they are tagged as loose text in value-then-label order. | Use a description list: <dl class="stat-grid"><div class="stat-box"><dt class="lbl">Critical</dt><dd class="num">3</dd></div>…</dl>. Put the label first, and use CSS order or flex-direction:column-reverse if the number must still appear on top. |
| `STRUCT-KEYVALUE` | 1.3.1 A | resources/views/audits/pdf.blade.php:217 | The WCAG compliance cards (level, status, notes) are nested divs with no structure linking each status to its level. | Render them as a small table with a caption, <th scope="col"> for Level, Status and Notes, and <th scope="row"> for each level. Alternatively, use a <dl> where <dt> holds the level and <dd> holds the status and notes. |
| `STRUCT-KEYVALUE` | 1.3.1 A | resources/views/content-audit/pdf.blade.php:58 | The summary stat value/label pairs are generic divs, with the value placed before its label. | Convert to <dl> with <dt> for the label and <dd> for the value. |
| `STRUCT-KEYVALUE` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:106 | The compliance status cards are nested divs with no structure linking each status to its level or criterion. | Render them as a table with Level, Status and Notes headers and row headers, or as a <dl>. |
| `STRUCT-KEYVALUE` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:68 | The summary card value/label pairs are generic divs, with the value placed before its label. | Convert to <dl> with <dt> for the label and <dd> for the value, as in the conformance report's Report details list. |
| `STRUCT-KEYVALUE` | 1.3.1 A | resources/views/risk-advisory/pdf.blade.php:59 | The summary stat value/label pairs are generic divs, with the value placed before its label. | Convert to <dl> with <dt> for the label and <dd> for the value. |
| `TABLE-CAPTION-001` | 1.3.1 A | resources/views/audits/pdf.blade.php:232 | The Top Risks data table has no <caption>, so the tagged PDF Table has no Caption child and no programmatic name. | Add <caption>Top accessibility risks ranked by severity and impact</caption> as the first child of <table>. Then wrap the h2 and table in <section aria-labelledby> as the ACR template does. |
| `TABLE-CAPTION-001` | 1.3.1 A | resources/views/audits/pdf.blade.php:262 | The Issue Details data table has no <caption>. | Add <caption>Issue details by rule, with severity, WCAG criteria, affected pages and quick fix</caption> as the first child of <table>. |
| `TABLE-CAPTION-001` | 1.3.1 A | resources/views/content-audit/pdf.blade.php:76 | The Content Issues data table has no <caption>. | Add <caption>Content issues by type and severity, with page, element and recommendation</caption> as the first child of <table>. |
| `TABLE-CAPTION-001` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:120 | The Remediation Progress data table has no <caption>. | Add <caption>Resolved and total issues by category, with percent complete</caption> as the first child of <table>. |
| `TABLE-CAPTION-001` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:139 | The Recommendations data table has no <caption>. | Add <caption>Recommendations by priority, with category, action and due quarter</caption> as the first child of <table>. |
| `TABLE-CAPTION-001` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:89 | The Severity Breakdown data table has no <caption>. | Add <caption>Issue count and percentage by severity</caption> as the first child of <table>. |
| `TABLE-CAPTION-001` | 1.3.1 A | resources/views/risk-advisory/pdf.blade.php:77 | The Prioritized Recommendations data table has no <caption>. | Add <caption>Recommendations ranked by risk reduction, with rationale and recommended action</caption> as the first child of <table>. |
| `TABLE-ROWHEADER-001` | 1.3.1 A | resources/views/audits/pdf.blade.php:247 | The risk title identifies each Top Risks row but is a <td>, so cells such as Impact and Occurrences are not tied to the risk they describe. | Change the title cell to <th scope="row">{{ $risk['title'] ?? '' }}</th>, as the ACR template does for each criterion. Keep the rank cell as <td>. |
| `TABLE-ROWHEADER-001` | 1.3.1 A | resources/views/audits/pdf.blade.php:276 | The rule key identifies each Issue Details row but is a <td>, so the row has no header. | Use <th scope="row"> for the rule key cell, or for the Title cell if the title is the more meaningful identifier. Move the inline monospace style to a class. |
| `TABLE-ROWHEADER-001` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:125 | The Category cell labels each Remediation Progress row but is a <td>. | Change it to <th scope="row">{{ $item['category'] ?? '' }}</th>. |
| `TABLE-ROWHEADER-001` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:153 | The recommendation title identifies each Recommendations row but is a <td>. | Change it to <th scope="row">{{ $rec['title'] ?? '' }}</th>. |
| `TABLE-ROWHEADER-001` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:94 | The Severity cell labels each Severity Breakdown row but is a <td>. | Change it to <th scope="row"> and keep the badge span inside. |
| `TABLE-ROWHEADER-001` | 1.3.1 A | resources/views/risk-advisory/pdf.blade.php:92 | The rule key identifies each Prioritized Recommendations row but is a <td>. | Change it to <th scope="row"> and move the inline monospace style to a class. |

### Minor (35)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `CONTRAST-NONTEXT-002` | 1.4.11 AA | resources/views/audits/pdf.blade.php:114 | The borders around compliance cards, stat boxes and code blocks (#e5e7eb, 1.24:1) are the only thing grouping each value with its label, and they are barely visible in print. | If the box boundary is meant to group content, raise the border to at least 3:1 (#949494 or darker). Otherwise rely on spacing and headings, and treat the border as decorative. |
| `CONTRAST-NONTEXT-002` | 1.4.11 AA | resources/views/content-audit/pdf.blade.php:32 | The .stat-box borders (#e5e7eb) are 1.24:1 on white, so the stat card boundaries are barely visible. | Raise the border to at least 3:1 (#949494 or darker) if the boundary groups content. |
| `CONTRAST-NONTEXT-002` | 1.4.11 AA | resources/views/governance-reports/pdf.blade.php:33 | The .stat-box and .compliance-card borders (#e5e7eb) are 1.24:1 on white, so the card boundaries are barely visible. | Raise these borders to at least 3:1 (#949494 or darker) if the boundary groups content. |
| `CONTRAST-NONTEXT-002` | 1.4.11 AA | resources/views/risk-advisory/pdf.blade.php:35 | The .stat-box borders (#e5e7eb) are 1.24:1 on white, so the stat card boundaries are barely visible. | Raise the border to at least 3:1 (#949494 or darker) if the boundary groups content. |
| `HEADING-BOOKMARK-TEXT` | 2.4.6 AA | resources/views/audits/pdf.blade.php:294 | Each remediation h3 starts with the priority badge, so the bookmarks read 'High  Fix contrast…' with &nbsp; padding, and same-priority items group by badge instead of by title. | Put the title first and the priority after it inside the heading, for example: <h3>{{ title }} <span class="badge">(Priority: High)</span></h3>. Alternatively, move the priority into a paragraph below the heading. Remove the &nbsp;. The h2→h3 nesting is correct. |
| `HEADING-DESCRIPTIVE` | 2.4.6 AA | resources/views/conformance-reports/pdf.blade.php:100 | The h1 is only the product name, and the document type sits in a paragraph before the h1, so the top bookmark reads as a bare product name. | Make the h1 'Accessibility Conformance Report: {{ product_name }}', or move the type into the h1 as a span. Place the subtitle paragraph after the h1 so the reading order starts with the heading. |
| `HEADING-DESCRIPTIVE` | 2.4.6 AA | resources/views/content-audit/pdf.blade.php:43 | The h1 and top-level bookmark is the generic text 'Content Audit', with no property identifier. | Use <h1>Content Audit: {{ property name }}</h1>. |
| `HEADING-DESCRIPTIVE` | 2.4.6 AA | resources/views/governance-reports/pdf.blade.php:50 | The h1, and therefore the top-level PDF bookmark, is the generic text 'Governance Report', so separate exported reports cannot be told apart. | Include the property name and/or period in the h1, for example: <h1>Governance Report: {{ property name }}</h1>. Keep the metadata line below it. |
| `HEADING-DESCRIPTIVE` | 2.4.6 AA | resources/views/risk-advisory/pdf.blade.php:46 | The h1 and top-level bookmark is the generic text 'Risk Advisory', with no property identifier. | Use <h1>Risk Advisory: {{ property name }}</h1>. |
| `HEADING-EMPTY-SECTION` | 1.3.1 A | resources/views/audits/pdf.blade.php:196 | The 'Executive Summary' h2 is always rendered. When executive_summary is null, it is followed by an empty <p>, which creates a bookmark to an empty section and an empty P tag. | Wrap the heading and paragraphs in @if(filled($audit->executive_summary)) … @endif, or render a 'No executive summary available.' paragraph. |
| `HEADING-MISSING` | 1.3.1 A | resources/views/conformance-reports/pdf.blade.php:173 | The legal disclaimer at the end of <main> has no heading, so it is missing from the PDF bookmarks and the outline. | Wrap it in <section aria-labelledby="notice-heading"><h2 id="notice-heading">About this report</h2><p>…</p></section>. |
| `ICON-DECORATIVE-NOT-HIDDEN` | 1.1.1 A | resources/js/pages/audits/show.tsx:235,244,254 | The Download icons inside text links do not have aria-hidden. lucide-react 0.475 does not add it automatically, so a bare <svg> stays in the accessibility tree. | Add aria-hidden="true" to each <Download> icon, or drop the icons to match the ACR header, which uses text only. |
| `ICON-DECORATIVE-NOT-HIDDEN` | 1.1.1 A | resources/js/pages/content-audit/show.tsx:116,121,127 | The Printer and Download icons in the export group do not have aria-hidden. | Add aria-hidden="true" to every icon. Replace the Printer icon with Download (or no icon) when the Print button becomes a download link. |
| `ICON-DECORATIVE-NOT-HIDDEN` | 1.1.1 A | resources/js/pages/governance/show.tsx:335 | The Printer icon in the Print / PDF control does not have aria-hidden. When the control becomes a download link, a Printer icon will also suggest the wrong action. | When converting to <Button variant="outline" size="sm" asChild><a href={pdfUrl}>Download tagged PDF report</a></Button>, either remove the icon or replace it with <Download aria-hidden="true" />. Remove the Printer import if it is no longer used. |
| `ICON-DECORATIVE-NOT-HIDDEN` | 1.1.1 A | resources/js/pages/risk-advisory/show.tsx:95,102,110 | The Printer and Download icons in the export group do not have aria-hidden. | Add aria-hidden="true" to every icon. Replace the Printer icon with Download (or no icon) when the Print button becomes a download link. |
| `LINK-PURPOSE-TERSE` | 2.4.4 A | resources/js/pages/audits/show.tsx:230-258 | The export link names are only the file format ("JSON", "CSV", "PDF"), so in a links list they do not say what gets downloaded. The ACR page uses full labels such as "Download HTML report". | Change the visible text to match the ACR header: "Download JSON report", "Download CSV report", "Download tagged PDF report" (or "Download PDF report" if the file is not tagged). Keep the visible text as the whole accessible name so 2.5.3 still passes. |
| `LINK-PURPOSE-TERSE` | 2.4.4 A | resources/js/pages/content-audit/show.tsx:119-130 | The CSV and JSON export links are named only by format, and that will not match the planned "Download … report" labels in the same group. | Rename them "Download CSV report" and "Download JSON report". |
| `LINK-PURPOSE-TERSE` | 2.4.4 A | resources/js/pages/risk-advisory/show.tsx:99-113 | The CSV and JSON export links are named only by format. When the Print button becomes "Download tagged PDF report" / "Download HTML report", the labels in this one group will no longer match each other. | Rename them "Download CSV report" and "Download JSON report" so they match the new Download HTML/PDF links and the ACR header. |
| `PAGE-TITLE` | 2.4.2 A | resources/views/audits/pdf.blade.php:6 | The title is the user- or AI-supplied audit title alone, without the document type or property, and it may be empty. | Use: {{ $audit->title ?: 'Accessibility Audit' }} — {{ $audit->property?->name }} — Accessibility Audit Report. |
| `PDF-INTERACTIVE-001` | 1.3.1 A | resources/views/audits/pdf.blade.php:172 | A print button with an inline onclick handler is part of a document that is only meant to become a PDF. | Remove the button from the PDF template. If the HTML preview still needs a print button, render it only in a separate preview view, or wrap it in @unless($forPdf). Do not rely on @media print display:none, because a PDF render that uses screen media would tag the button as a dead control. |
| `PDF-INTERACTIVE-001` | 1.3.1 A | resources/views/content-audit/pdf.blade.php:40 | A print button with an inline onclick handler is part of a document that is only meant to become a PDF. | Remove the button from the PDF template, or render it only in a non-PDF preview. |
| `PDF-INTERACTIVE-001` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:47 | A print button with an inline onclick handler is part of a document that is only meant to become a PDF. | Remove the button from the PDF template, or render it only in a non-PDF preview. |
| `PDF-INTERACTIVE-001` | 1.3.1 A | resources/views/risk-advisory/pdf.blade.php:43 | A print button with an inline onclick handler is part of a document that is only meant to become a PDF. | Remove the button from the PDF template, or render it only in a non-PDF preview. |
| `TABLE-CAPTION` | 1.3.1 A | resources/views/audits/pdf.blade.php:232 | The data tables (Top Risks, Issue Details) have no <caption>, and their <th> elements lack scope. The rank and rule columns are not marked as row headers. | Add a <caption> to each table, add scope="col" to the header cells, and make the identifying cell in each row a <th scope="row"> (Risk title or Rule), matching conformance-reports/pdf.blade.php. |
| `TABLE-CAPTION` | 1.3.1 A | resources/views/content-audit/pdf.blade.php:76 | The Content Issues table has no caption, no scope attributes and no row header. | Add a <caption>, add scope="col" to the header cells, and make the Description cell (or Type) a <th scope="row">. |
| `TABLE-CAPTION` | 1.3.1 A | resources/views/governance-reports/pdf.blade.php:89 | The Severity Breakdown, Remediation Progress and Recommendations tables have no caption, no scope attributes and no row headers. | Add a <caption>, add scope="col" to the header cells, and use <th scope="row"> for Severity, Category and Title respectively. |
| `TABLE-CAPTION` | 1.3.1 A | resources/views/risk-advisory/pdf.blade.php:77 | The Prioritized Recommendations table has no caption, no scope attributes and no row header. | Add a <caption>, add scope="col" to the header cells, and make the Rule Key cell a <th scope="row">. |
| `TABLE-HEADER-LABEL-001` | 2.4.6 AA | resources/views/audits/pdf.blade.php:235 | The column header "#" is a bare symbol, so it is read as "number sign" and does not say the column holds a rank. | Change the header text to "Rank" to match the Risk Advisory template, or use <th scope="col"><abbr title="Rank">#</abbr></th>. |
| `TABLE-HEADER-LABEL-002` | 2.4.6 AA | resources/views/risk-advisory/pdf.blade.php:83 | The column header "Risk Score" labels risk_reduction_score data, which suggests the opposite meaning: higher can look worse when it is actually better. | Rename the header to "Risk Reduction Score", or add a caption or note that explains the scale. |
| `TABLE-PRINT-001` | n/a | resources/views/audits/pdf.blade.php:20 | table { page-break-inside: avoid } pushes the whole table to the next page, leaving large blank gaps and splitting long tables unpredictably anyway. | Remove page-break-inside: avoid from table. Use the ACR rules instead: tr { break-inside: avoid } and thead { display: table-header-group }, so header rows repeat on each page. |
| `TABLE-PRINT-001` | n/a | resources/views/content-audit/pdf.blade.php:13 | The print rule page-break-inside: avoid applies to whole tables. The content issues table is likely to be long. | Replace it with tr { break-inside: avoid } and thead { display: table-header-group }. |
| `TABLE-PRINT-001` | n/a | resources/views/governance-reports/pdf.blade.php:13 | The print rule page-break-inside: avoid applies to whole tables. This is the same pattern as the audits template. | Replace it with tr { break-inside: avoid } and thead { display: table-header-group }, as in the ACR template. |
| `TABLE-PRINT-001` | n/a | resources/views/risk-advisory/pdf.blade.php:13 | The print rule page-break-inside: avoid applies to whole tables. | Replace it with tr { break-inside: avoid } and thead { display: table-header-group }. |
| `TABLE-PRINT-002` | n/a | resources/views/conformance-reports/pdf.blade.php:161 | The Remarks cell uses white-space: pre-wrap, so the Blade indentation and newlines around the content appear in the PDF and in the TD tag's text. | Remove the indentation whitespace inside the <td>, for example by building the string in @php and emitting <td class="remarks">{{ $remarksText }}</td> on one line. Or use pre-line, which collapses spaces but keeps the intended \n\n. |
| `TABLE-ROWHEADER-001` | 1.3.1 A | resources/views/content-audit/pdf.blade.php:90-93 | Content Issues rows have no row header, and no single column clearly identifies each issue. | Make the Description cell <th scope="row">, or add an issue number column marked as <th scope="row">. Column scope alone is acceptable if no identifier is meaningful. |

4 of these are low confidence and need a human to confirm: `CONTRAST-NONTEXT-002` at resources/views/audits/pdf.blade.php:114, `CONTRAST-NONTEXT-002` at resources/views/content-audit/pdf.blade.php:32, `CONTRAST-NONTEXT-002` at resources/views/governance-reports/pdf.blade.php:33, `CONTRAST-NONTEXT-002` at resources/views/risk-advisory/pdf.blade.php:35.

## Remediation priorities

Fix these components first. Each one carries the same defect in several places, so one fix clears every instance.

| Component | Instances | Worst severity | Rules |
|---|---:|---|---|
| governance-report-pdf | 9 | serious | `TABLE-CAPTION-001`, `TABLE-ROWHEADER-001`, `TABLE-SCOPE-001` |
| audit-pdf | 7 | serious | `TABLE-CAPTION-001`, `TABLE-HEADER-LABEL-001`, `TABLE-ROWHEADER-001`, `TABLE-SCOPE-001` |
| Export link group | 7 | minor | `ICON-DECORATIVE-NOT-HIDDEN`, `LINK-PURPOSE-TERSE` |
| compliance-card status | 4 | serious | `CONTRAST-TEXT-001`, `CONTRAST-TEXT-002` |
| report footer | 4 | serious | `CONTRAST-TEXT-003` |
| Report show header back link | 4 | serious | `LINK-NO-NAME` |
| risk-advisory-pdf | 4 | serious | `TABLE-CAPTION-001`, `TABLE-HEADER-LABEL-002`, `TABLE-ROWHEADER-001`, `TABLE-SCOPE-001` |
| data tables | 4 | moderate | `CONTRAST-NONTEXT-001` |
| pdf layout | 4 | moderate | `LANDMARK-MAIN` |
| pdf title | 4 | moderate | `PAGE-TITLE` |
| stat-grid | 4 | moderate | `STRUCT-KEYVALUE` |
| pdf h1 | 4 | minor | `HEADING-DESCRIPTIVE` |
| print-btn | 4 | minor | `PDF-INTERACTIVE-001` |
| pdf tables | 4 | minor | `TABLE-CAPTION` |
| shared-print-css | 4 | minor | `TABLE-PRINT-001` |
| content-audit-pdf | 3 | serious | `TABLE-CAPTION-001`, `TABLE-ROWHEADER-001`, `TABLE-SCOPE-001` |
| compliance-grid | 2 | moderate | `STRUCT-KEYVALUE` |
| stat-box / compliance-card | 2 | minor | `CONTRAST-NONTEXT-002` |
| stat-box | 2 | minor | `CONTRAST-NONTEXT-002` |

Then the 19 remaining blocking findings, in this order:

1. `CONTRAST-TEXT-001` at resources/views/audits/pdf.blade.php:120. Change .status-pass to color #15803d (5.02:1) or #166534 (7.13:1).
2. `CONTRAST-TEXT-001` at resources/views/governance-reports/pdf.blade.php:39. Change .status-pass to color #15803d (5.02:1) or #166534.
3. `CONTRAST-TEXT-002` at resources/views/audits/pdf.blade.php:121. Change .status-partial to color #b45309 (5.02:1) or #92400e (7.09:1).
4. `CONTRAST-TEXT-002` at resources/views/governance-reports/pdf.blade.php:40. Change .status-partial to color #b45309 (5.02:1) or #92400e.
5. `CONTRAST-TEXT-003` at resources/views/audits/pdf.blade.php:165. Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1).
6. `CONTRAST-TEXT-003` at resources/views/content-audit/pdf.blade.php:35. Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1).
7. `CONTRAST-TEXT-003` at resources/views/governance-reports/pdf.blade.php:42. Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1).
8. `CONTRAST-TEXT-003` at resources/views/risk-advisory/pdf.blade.php:38. Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1).
9. `LINK-NO-NAME` at resources/js/pages/audits/show.tsx:212-217. Add aria-label="Back to audits" to the Link and aria-hidden="true" to the icon. Give it a target size of at least 24×24 px, for example with inline-flex size-6 items-center justify-center.
10. `LINK-NO-NAME` at resources/js/pages/content-audit/show.tsx:85-90. Add aria-label="Back to content audits" and aria-hidden="true" on the ArrowLeft icon.
11. `LINK-NO-NAME` at resources/js/pages/governance/show.tsx:307-312. Add aria-label="Back to governance reports" and aria-hidden="true" on the ArrowLeft icon.
12. `LINK-NO-NAME` at resources/js/pages/risk-advisory/show.tsx:64-69. Add aria-label="Back to risk advisories" and aria-hidden="true" on the ArrowLeft icon.
13. `TABLE-SCOPE-001` at resources/views/audits/pdf.blade.php:235-240. Add scope="col" to every <th> in <thead>. Use the ACR pattern: <th scope="col">.
14. `TABLE-SCOPE-001` at resources/views/audits/pdf.blade.php:265-270. Add scope="col" to all six <th> elements in <thead>.
15. `TABLE-SCOPE-001` at resources/views/content-audit/pdf.blade.php:79-84. Add scope="col" to all six <th> elements in <thead>.
16. `TABLE-SCOPE-001` at resources/views/governance-reports/pdf.blade.php:121. Add scope="col" to the Category, Resolved, Total and Progress <th> elements.
17. `TABLE-SCOPE-001` at resources/views/governance-reports/pdf.blade.php:142-146. Add scope="col" to all five <th> elements in <thead>.
18. `TABLE-SCOPE-001` at resources/views/governance-reports/pdf.blade.php:90. Change to <th scope="col">Severity</th><th scope="col">Count</th><th scope="col">Percentage</th>.
19. `TABLE-SCOPE-001` at resources/views/risk-advisory/pdf.blade.php:80-85. Add scope="col" to all six <th> elements in <thead>.

The remaining 66 moderate and minor findings can follow in normal work.

## What passed

32 checks ran and found nothing.

- .print-btn white on #2563eb is 5.17:1, and the button is hidden in print by .no-print.
- .status-fail #dc2626 is 4.83:1 on white.
- 1.4.1 use of color: severity/priority badges, compliance status and score badges all render a visible text value (severity name, Pass/Partial/Fail, 'NN / 100'), so color is not the only cue.
- <header> and <footer> are at body level in all templates
- All five templates: every data table uses <th> for headers and separates <thead> from <tbody>
- All five templates: no colspan or rowspan, so no complex header association with headers/id is needed
- All five templates: no layout tables (<table> is used only for tabular data; layout uses CSS grid)
- All five templates: tables render only inside @if guards, so no empty table is tagged
- Audits .score-badge is 18pt bold (large text). White text is 3.30:1 on #16a34a, 3.19:1 on #d97706 and 4.83:1 on #dc2626, all at or above 3:1.
- Body text #1a1a1a is 17.40:1 on white, 16.65:1 on #f9fafb and 15.81:1 on the #f3f4f6 code background.
- Button-vs-link semantics today: window.print() is correctly a <button>. Existing CSV/JSON exports are correctly <a href>. No div/span click handlers in any export area.
- Exactly one h1 per template
- Focus order: in every header, the export links come after the back link and heading in DOM order and before Delete (governance), and this matches the visual left-to-right layout. No positive tabindex.
- Focus visible: the shared Button component applies focus-visible ring styles through asChild to the <a> elements.
- Headings and labels pass: h1/h2/.num/.level #1e3a5f is 11.50:1, th #1e3a5f on #e8f0fe is 10.04:1, h3 #374151 is 10.31:1, header p #555 is 7.46:1, .stat-box .lbl #6b7280 is 4.83:1, and the inline notes color #4b5563 is 7.56:1.
- Label-in-name 2.5.3: no export control has an aria-label that overrides its visible text. The audits PDF sr-only suffix comes after the visible text, so the visible label still starts the name.
- No <img>, <svg>, icon fonts or media present; no alt-text issues
- No skipped heading levels: h1→h2 throughout; audits h2 Remediations→h3 per .remediation and conformance h2 Report details→h3 Evaluation methods are valid nesting
- Reference pattern (conformance-reports/show.tsx:412-419): native <a href> inside Button asChild, visible text is the full accessible name (2.5.3), descriptive link purpose (2.4.4), no new tab, no icons, h-9 target (36px) meets 2.5.8.
- Severity and priority badges at 9pt bold pass 4.5:1: critical 5.30, serious 4.52, moderate/medium 6.60, minor 5.49, high 6.71, low 4.57.
- Severity and priority badges carry text, not color alone
- Target size 2.5.8: Button size="sm" is h-8 (32px) with px-2.5/px-3 padding, above 24×24 on all export controls.
- The header rule (3px #2563eb, 5.17:1) passes.
- audits: remediation steps use <ol>/<li>; code example uses <pre>
- conformance-reports/pdf.blade.php: label/value data uses <dl>, not a grid or layout table
- conformance-reports/pdf.blade.php: the criteria table has a <caption>, <thead> and <tbody>, <th scope="col"> on every column header, and <th scope="row"> on each criterion row
- conformance-reports/pdf.blade.php: thead { display: table-header-group } and tr { break-inside: avoid } suit paginated tagged PDF
- conformance-reports/pdf: every text pair passes 1.4.3. Body #1f2937/#fff is 14.68:1, h1/h2 #111827 is 17.74:1, .subtitle/dt #4b5563 is 7.56:1, and th text #1f2937/#f3f4f6 is 13.34:1.
- conformance-reports/pdf: the table and .notice borders (#6b7280) are 4.83:1 on white and 4.39:1 on the #f3f4f6 header cells, so they pass 1.4.11.
- conformance-reports: <main>, labelled <section>s, <dl> for details, <ul> for methods, table with caption, scope=col and row headers
- html lang="en" present in all 5 templates (3.1.1)
- meta charset present in all 5 templates

## Needs a human

Items a skill could not decide, or could not check automatically.

- **alt-text-headings**: PDF bookmarks and tags depend on the generator, not only the markup: confirm that the Chromium/Browsershot/Puppeteer call passes tagged: true and outline: true (generateDocumentOutline), and sets displayHeaderFooter only with tagged artifacts. Without outline: true, no bookmarks are produced whatever the heading structure.
- **alt-text-headings**: The print button is hidden by @media print { .no-print { display:none } }, and page.pdf() uses print media by default, so it is probably not tagged today. The finding is minor and medium-confidence; verify with emulateMediaType or by inspecting the tag tree.
- **alt-text-headings**: Badges (severity, priority, score-green/orange/red) carry text labels, so color is not the only cue. Contrast was not checked here; that belongs to the contrast specialist.
- **alt-text-headings**: Footers are emitted once at the end of the flow, not as repeating page footers. If they become running footers, they should be marked as artifacts in the PDF.
- **alt-text-headings**: Final PDF/UA validation (veraPDF) of the generated files was not run; only the templates were reviewed.
- **contrast-master**: .status-pass and .status-partial are only 1.03:1 apart from each other and 1.52:1 from .status-fail. This is acceptable only because the status word is always printed. Keep the text label if the colors change.
- **contrast-master**: The h2 bottom rule #d1d5db (1.47:1) was treated as decorative, because the heading text carries the structure. It is not reported as a 1.4.11 failure.
- **contrast-master**: Whether table gridlines are 'required to understand' the content is a judgment call. Confidence is medium because cell alignment alone may be enough in short tables.
- **contrast-master**: Not checked: the score-badge band thresholds (green ≥80, orange ≥50, red otherwise) are not explained on the page. A null score renders 'N/A' with the red class. The text still conveys the value.
- **contrast-master**: Ratios were computed from the declared hex values with the WCAG 2.x relative-luminance formula. The rendered PDFs were not checked.
- **keyboard-navigator**: When converting Print buttons to links, use <Button variant="outline" size="sm" asChild><a href={url}>Download tagged PDF report</a></Button>. Do not keep onClick handlers, and do not add role="button" to the <a>, because a download is navigation and link semantics are correct.
- **keyboard-navigator**: Do not add aria-label to the new links. The visible text "Download tagged PDF report" / "Download HTML report" should be the complete accessible name (2.5.3).
- **keyboard-navigator**: Only say "tagged PDF" if the governance, risk-advisory and content-audit PDF endpoints really produce tagged PDF/UA output. Otherwise use "Download PDF report" so the label is accurate.
- **keyboard-navigator**: Removing window.print() removes the in-app print action. Browser Ctrl+P still works because the print:hidden/print:block styles remain. Decide whether a print action is still needed.
- **keyboard-navigator**: governance/show.tsx:339-350: the Delete button shows only a Spinner while deleting, so it loses its accessible name. This is outside the export scope but in the same control group; give the Spinner a name such as 'Deleting…' or keep the text visible.
- **keyboard-navigator**: Optionally add the download attribute to the new links, matching audits/show.tsx, so browsers treat them as file downloads. Content-Disposition: attachment already does this.
- **tables-data-specialist**: Not verified at runtime: whether Chromium's generateTaggedPDF writes /Scope on TH when the scope attribute is missing. Chromium usually infers column headers from <thead>, which is why TABLE-SCOPE findings have medium confidence. Explicit scope is still required for PDF/UA-safe output and to match the ACR reference. Confirm with veraPDF (PDF/UA-1) on a generated sample.
- **tables-data-specialist**: The ACR template wraps each table in <section aria-labelledby> under <main>. The four migrating templates have no <main> or sections. This is a landmark and structure issue outside table scope, but the shared layout should adopt that wrapper.
- **tables-data-specialist**: The 'Print / Save as PDF' <button> uses .no-print inside @media print. Check that generateTaggedPDF emulates print media, or the button is tagged into the PDF.
- **tables-data-specialist**: Choosing the row-header column (Title or Rule key; Description in Content Issues) is a content decision. Pick one identifier per table and apply it consistently in the shared layout.

## Next steps

1. Fix the 19 blocking findings above, starting with any repeated component.
2. Re-run this audit and check the delta section for regressions.
3. Wire the scan into continuous integration so the next regression is caught before review.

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
    "C:\\laragon\\www\\a11yengine\\resources\\js\\pages\\audits\\show.tsx",
    "C:\\laragon\\www\\a11yengine\\resources\\js\\pages\\conformance-reports\\show.tsx",
    "C:\\laragon\\www\\a11yengine\\resources\\js\\pages\\content-audit\\show.tsx",
    "C:\\laragon\\www\\a11yengine\\resources\\js\\pages\\governance\\show.tsx",
    "C:\\laragon\\www\\a11yengine\\resources\\js\\pages\\risk-advisory\\show.tsx",
    "resources/views/audits/pdf.blade.php",
    "resources/views/conformance-reports/pdf.blade.php",
    "resources/views/content-audit/pdf.blade.php",
    "resources/views/governance-reports/pdf.blade.php",
    "resources/views/risk-advisory/pdf.blade.php"
  ],
  "findings": [
    {
      "rule": "CONTRAST-TEXT-001",
      "wcag": "1.4.3 AA",
      "severity": "serious",
      "location": "resources/views/audits/pdf.blade.php:120",
      "summary": "The .status-pass text (#16a34a on white) has a contrast ratio of 3.30:1. It is 10pt at weight 600, which is normal-size text, so it needs 4.5:1.",
      "fix": "Change .status-pass to color #15803d (5.02:1) or #166534 (7.13:1).",
      "evidence": ".status-pass { color: #16a34a; font-weight: 600; } inside .compliance-card .status { font-size: 10pt } — 3.30:1",
      "component": "compliance-card status",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-TEXT-001",
      "wcag": "1.4.3 AA",
      "severity": "serious",
      "location": "resources/views/governance-reports/pdf.blade.php:39",
      "summary": "The .status-pass text (#16a34a on white) has a contrast ratio of 3.30:1. It inherits the 11pt body size, which is normal-size text, so it needs 4.5:1.",
      "fix": "Change .status-pass to color #15803d (5.02:1) or #166534.",
      "evidence": ".status-pass { color: #16a34a; font-weight: 600; } used at line 110 — 3.30:1",
      "component": "compliance-card status",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-TEXT-002",
      "wcag": "1.4.3 AA",
      "severity": "serious",
      "location": "resources/views/audits/pdf.blade.php:121",
      "summary": "The .status-partial text (#d97706 on white) has a contrast ratio of 3.19:1. It is 10pt at weight 600, which is normal-size text, so it needs 4.5:1.",
      "fix": "Change .status-partial to color #b45309 (5.02:1) or #92400e (7.09:1).",
      "evidence": ".status-partial { color: #d97706; font-weight: 600; } — 3.19:1",
      "component": "compliance-card status",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-TEXT-002",
      "wcag": "1.4.3 AA",
      "severity": "serious",
      "location": "resources/views/governance-reports/pdf.blade.php:40",
      "summary": "The .status-partial text (#d97706 on white) has a contrast ratio of 3.19:1. It is normal-size text, so it needs 4.5:1.",
      "fix": "Change .status-partial to color #b45309 (5.02:1) or #92400e.",
      "evidence": ".status-partial { color: #d97706; font-weight: 600; } used at line 110 — 3.19:1",
      "component": "compliance-card status",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-TEXT-003",
      "wcag": "1.4.3 AA",
      "severity": "serious",
      "location": "resources/views/audits/pdf.blade.php:165",
      "summary": "The 9pt footer text (#9ca3af on white) has a contrast ratio of 2.54:1, which fails the 4.5:1 minimum.",
      "fix": "Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1).",
      "evidence": "footer { font-size: 9pt; color: #9ca3af; } — 2.54:1",
      "component": "report footer",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-TEXT-003",
      "wcag": "1.4.3 AA",
      "severity": "serious",
      "location": "resources/views/content-audit/pdf.blade.php:35",
      "summary": "The 9pt footer text (#9ca3af on white) has a contrast ratio of 2.54:1, which fails the 4.5:1 minimum.",
      "fix": "Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1).",
      "evidence": "footer { font-size: 9pt; color: #9ca3af; } — 2.54:1",
      "component": "report footer",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-TEXT-003",
      "wcag": "1.4.3 AA",
      "severity": "serious",
      "location": "resources/views/governance-reports/pdf.blade.php:42",
      "summary": "The 9pt footer text (#9ca3af on white) has a contrast ratio of 2.54:1, which fails the 4.5:1 minimum.",
      "fix": "Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1).",
      "evidence": "footer { font-size: 9pt; color: #9ca3af; } — 2.54:1",
      "component": "report footer",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-TEXT-003",
      "wcag": "1.4.3 AA",
      "severity": "serious",
      "location": "resources/views/risk-advisory/pdf.blade.php:38",
      "summary": "The 9pt footer text (#9ca3af on white) has a contrast ratio of 2.54:1, which fails the 4.5:1 minimum.",
      "fix": "Change the footer color to #6b7280 (4.83:1) or #4b5563 (7.56:1).",
      "evidence": "footer { font-size: 9pt; color: #9ca3af; } — 2.54:1",
      "component": "report footer",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "LINK-NO-NAME",
      "wcag": "2.4.4 A",
      "severity": "serious",
      "location": "resources/js/pages/audits/show.tsx:212-217",
      "summary": "The back link just before the export group in tab order contains only an ArrowLeft icon and has no accessible name, so a screen reader announces a link with no text.",
      "fix": "Add aria-label=\"Back to audits\" to the Link and aria-hidden=\"true\" to the icon. Give it a target size of at least 24×24 px, for example with inline-flex size-6 items-center justify-center.",
      "evidence": "<Link href=\"/audits\" …><ArrowLeft className=\"h-5 w-5\" /></Link>",
      "component": "Report show header back link",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "LINK-NO-NAME",
      "wcag": "2.4.4 A",
      "severity": "serious",
      "location": "resources/js/pages/content-audit/show.tsx:85-90",
      "summary": "The back link in the header containing the export controls is icon-only and has no accessible name.",
      "fix": "Add aria-label=\"Back to content audits\" and aria-hidden=\"true\" on the ArrowLeft icon.",
      "evidence": "<Link href=\"/content-audit\" …><ArrowLeft className=\"h-5 w-5\" /></Link>",
      "component": "Report show header back link",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "LINK-NO-NAME",
      "wcag": "2.4.4 A",
      "severity": "serious",
      "location": "resources/js/pages/governance/show.tsx:307-312",
      "summary": "The back link in the header containing the export control is icon-only and has no accessible name.",
      "fix": "Add aria-label=\"Back to governance reports\" and aria-hidden=\"true\" on the ArrowLeft icon.",
      "evidence": "<Link href=\"/governance\" …><ArrowLeft className=\"h-5 w-5\" /></Link>",
      "component": "Report show header back link",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "LINK-NO-NAME",
      "wcag": "2.4.4 A",
      "severity": "serious",
      "location": "resources/js/pages/risk-advisory/show.tsx:64-69",
      "summary": "The back link in the header containing the export controls is icon-only and has no accessible name.",
      "fix": "Add aria-label=\"Back to risk advisories\" and aria-hidden=\"true\" on the ArrowLeft icon.",
      "evidence": "<Link href=\"/risk-advisory\" …><ArrowLeft className=\"h-5 w-5\" /></Link>",
      "component": "Report show header back link",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "TABLE-SCOPE-001",
      "wcag": "1.3.1 A",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/views/audits/pdf.blade.php:235-240",
      "summary": "Column headers in Top Risks have no scope=\"col\", so the PDF TH tags may have no Scope attribute (PDF/UA Matterhorn 15-003).",
      "fix": "Add scope=\"col\" to every <th> in <thead>. Use the ACR pattern: <th scope=\"col\">.",
      "evidence": "<th style=\"width:40px\">#</th> <th>Risk</th> <th style=\"width:90px\">Severity</th> ...",
      "component": "audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-SCOPE-001",
      "wcag": "1.3.1 A",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/views/audits/pdf.blade.php:265-270",
      "summary": "Column headers in Issue Details have no scope=\"col\".",
      "fix": "Add scope=\"col\" to all six <th> elements in <thead>.",
      "evidence": "<th>Rule</th> <th>Title</th> <th style=\"width:90px\">Severity</th> ...",
      "component": "audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-SCOPE-001",
      "wcag": "1.3.1 A",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/views/content-audit/pdf.blade.php:79-84",
      "summary": "Column headers in Content Issues have no scope=\"col\".",
      "fix": "Add scope=\"col\" to all six <th> elements in <thead>.",
      "evidence": "<th style=\"width:90px\">Type</th> <th style=\"width:80px\">Severity</th> <th>Page URL</th> ...",
      "component": "content-audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-SCOPE-001",
      "wcag": "1.3.1 A",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/views/governance-reports/pdf.blade.php:121",
      "summary": "Column headers in Remediation Progress have no scope=\"col\".",
      "fix": "Add scope=\"col\" to the Category, Resolved, Total and Progress <th> elements.",
      "evidence": "<thead><tr><th>Category</th><th>Resolved</th><th>Total</th><th>Progress</th></tr></thead>",
      "component": "governance-report-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-SCOPE-001",
      "wcag": "1.3.1 A",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/views/governance-reports/pdf.blade.php:142-146",
      "summary": "Column headers in Recommendations have no scope=\"col\".",
      "fix": "Add scope=\"col\" to all five <th> elements in <thead>.",
      "evidence": "<th style=\"width:80px\">Priority</th> <th>Title</th> <th>Category</th> ...",
      "component": "governance-report-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-SCOPE-001",
      "wcag": "1.3.1 A",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/views/governance-reports/pdf.blade.php:90",
      "summary": "Column headers in Severity Breakdown have no scope=\"col\".",
      "fix": "Change to <th scope=\"col\">Severity</th><th scope=\"col\">Count</th><th scope=\"col\">Percentage</th>.",
      "evidence": "<thead><tr><th>Severity</th><th>Count</th><th>Percentage</th></tr></thead>",
      "component": "governance-report-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-SCOPE-001",
      "wcag": "1.3.1 A",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/views/risk-advisory/pdf.blade.php:80-85",
      "summary": "Column headers in Prioritized Recommendations have no scope=\"col\".",
      "fix": "Add scope=\"col\" to all six <th> elements in <thead>.",
      "evidence": "<th style=\"width:50px\">Rank</th> <th>Rule Key</th> ...",
      "component": "risk-advisory-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "CONTRAST-NONTEXT-001",
      "wcag": "1.4.11 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/views/audits/pdf.blade.php:83",
      "summary": "Data-table gridlines are too faint to show cell boundaries in dense multi-column tables: td #e5e7eb is 1.24:1 on white (1.18:1 on #f9fafb zebra rows), and th #c5d3ea is 1.51:1.",
      "fix": "Use a gridline color of at least 3:1, for example #6b7280 (4.83:1) as the conformance report does, or #949494 (3.03:1) as the minimum. Apply it to th and td.",
      "evidence": "th { border: 1px solid #c5d3ea } (line 83); td { border: 1px solid #e5e7eb } (line 87); tr:nth-child(even) td { background: #f9fafb } (1.05:1)",
      "component": "data tables",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-NONTEXT-001",
      "wcag": "1.4.11 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/views/content-audit/pdf.blade.php:23",
      "summary": "Data-table gridlines are too faint: th #c5d3ea is 1.51:1 and td #e5e7eb is 1.24:1 on white. Long URL and element cells that wrap become hard to separate.",
      "fix": "Set the th and td borders to #6b7280 (4.83:1), or to a color of at least 3:1.",
      "evidence": "th { border: 1px solid #c5d3ea } ; td { border: 1px solid #e5e7eb } (line 24)",
      "component": "data tables",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-NONTEXT-001",
      "wcag": "1.4.11 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/views/governance-reports/pdf.blade.php:24",
      "summary": "Data-table gridlines are too faint: th #c5d3ea is 1.51:1 and td #e5e7eb is 1.24:1 on white (1.18:1 on zebra rows).",
      "fix": "Set the th and td borders to #6b7280 (4.83:1), or to a color of at least 3:1.",
      "evidence": "th { border: 1px solid #c5d3ea } ; td { border: 1px solid #e5e7eb } (line 25)",
      "component": "data tables",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-NONTEXT-001",
      "wcag": "1.4.11 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/views/risk-advisory/pdf.blade.php:23",
      "summary": "Data-table gridlines are too faint: th #c5d3ea is 1.51:1 and td #e5e7eb is 1.24:1 on white (1.18:1 on zebra rows).",
      "fix": "Set the th and td borders to #6b7280 (4.83:1), or to a color of at least 3:1.",
      "evidence": "th { border: 1px solid #c5d3ea } ; td { border: 1px solid #e5e7eb } (line 24)",
      "component": "data tables",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "KBD-NEWTAB-ATTACHMENT",
      "wcag": "3.2.5 AAA",
      "severity": "moderate",
      "location": "resources/js/pages/audits/show.tsx:249-259",
      "summary": "The PDF export link uses target=\"_blank\" for a file served as an attachment, so it opens an empty tab or one that closes at once, and the \"(opens in a new tab)\" text in the accessible name is not true.",
      "fix": "Remove target=\"_blank\", rel and the sr-only \"(opens in a new tab)\" span. Add the download attribute to match the JSON and CSV links, or rely on Content-Disposition: attachment. Use the ACR pattern: <a href={pdfUrl}>Download tagged PDF report</a>.",
      "evidence": "<a href={`/audits/${audit.id}/export/pdf`} target=\"_blank\" rel=\"noopener noreferrer\">… PDF <span className=\"sr-only\">(opens in a new tab)</span></a>",
      "component": "Audit show header export group",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "LANDMARK-MAIN",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/audits/pdf.blade.php:187",
      "summary": "The report body has no <main> element; the h2 sections sit directly in <body> between <header> and <footer>.",
      "fix": "Wrap lines 187-311, from Overall Score through Remediations, in <main>…</main>. Wrap each h2 and its content in a <section aria-labelledby> so the PDF tag tree has a matching section (Sect) element for each bookmark.",
      "evidence": "</header>\n<h2>Overall Score</h2> … <footer>",
      "component": "pdf layout",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "LANDMARK-MAIN",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/content-audit/pdf.blade.php:56",
      "summary": "The report body has no <main> element; all h2 sections sit directly in <body>.",
      "fix": "Wrap lines 56-100 in <main>. Wrap each h2 block in a <section aria-labelledby=\"…\">.",
      "evidence": "</header>\n<h2>Summary</h2> … <footer>",
      "component": "pdf layout",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "LANDMARK-MAIN",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/governance-reports/pdf.blade.php:65",
      "summary": "The report body has no <main> element; all h2 sections sit directly in <body>.",
      "fix": "Wrap lines 65-161 in <main>. Wrap each h2 block in a <section aria-labelledby=\"…\">.",
      "evidence": "</header>\n@if($report->summary_cards)<h2>Summary</h2> … <footer>",
      "component": "pdf layout",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "LANDMARK-MAIN",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/risk-advisory/pdf.blade.php:57",
      "summary": "The report body has no <main> element; all h2 sections sit directly in <body>.",
      "fix": "Wrap lines 57-101 in <main>. Wrap each h2 block in a <section aria-labelledby=\"…\">.",
      "evidence": "</header>\n<h2>Summary</h2> … <footer>",
      "component": "pdf layout",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "PAGE-TITLE",
      "wcag": "2.4.2 A",
      "severity": "moderate",
      "location": "resources/views/content-audit/pdf.blade.php:6",
      "summary": "The document title uses only an internal numeric ID and does not identify the property or date.",
      "fix": "Use a title such as: Content Audit — {{ property name }} — {{ generated date }}.",
      "evidence": "<title>Content Audit #{{ $audit->id }}</title>",
      "component": "pdf title",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "PAGE-TITLE",
      "wcag": "2.4.2 A",
      "severity": "moderate",
      "location": "resources/views/governance-reports/pdf.blade.php:6",
      "summary": "The document title uses only an internal numeric ID, so the PDF Title and the window title do not identify the property or period.",
      "fix": "Use a descriptive title, for example: Governance Report — {{ $report->property?->name }} — {{ period_from }} to {{ period_to }}. Make sure the generator sets DisplayDocTitle so the viewer shows this title.",
      "evidence": "<title>Governance Report #{{ $report->id }}</title>",
      "component": "pdf title",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "PAGE-TITLE",
      "wcag": "2.4.2 A",
      "severity": "moderate",
      "location": "resources/views/risk-advisory/pdf.blade.php:6",
      "summary": "The document title uses only an internal numeric ID and does not identify the property or date.",
      "fix": "Use a title such as: Risk Advisory — {{ property name }} — {{ generated date }}.",
      "evidence": "<title>Risk Advisory #{{ $advisory->id }}</title>",
      "component": "pdf title",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "STRUCT-KEYVALUE",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/audits/pdf.blade.php:204",
      "summary": "The summary statistic pairs are generic divs, so each number is not programmatically tied to its label. In the PDF they are tagged as loose text in value-then-label order.",
      "fix": "Use a description list: <dl class=\"stat-grid\"><div class=\"stat-box\"><dt class=\"lbl\">Critical</dt><dd class=\"num\">3</dd></div>…</dl>. Put the label first, and use CSS order or flex-direction:column-reverse if the number must still appear on top.",
      "evidence": "<div class=\"stat-box\"><div class=\"num\">…</div><div class=\"lbl\">{{ $label }}</div></div>",
      "component": "stat-grid",
      "foundBy": [
        "alt-text-headings",
        "tables-data-specialist"
      ],
      "alsoReportedAs": [
        "GRID-NOSEMANTICS-002"
      ]
    },
    {
      "rule": "STRUCT-KEYVALUE",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/audits/pdf.blade.php:217",
      "summary": "The WCAG compliance cards (level, status, notes) are nested divs with no structure linking each status to its level.",
      "fix": "Render them as a small table with a caption, <th scope=\"col\"> for Level, Status and Notes, and <th scope=\"row\"> for each level. Alternatively, use a <dl> where <dt> holds the level and <dd> holds the status and notes.",
      "evidence": "<div class=\"compliance-card\"><div class=\"level\">WCAG AA</div><div class=\"status status-…\">Pass</div><div>notes</div></div>",
      "component": "compliance-grid",
      "foundBy": [
        "alt-text-headings",
        "tables-data-specialist"
      ],
      "alsoReportedAs": [
        "GRID-NOSEMANTICS-001"
      ]
    },
    {
      "rule": "STRUCT-KEYVALUE",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/content-audit/pdf.blade.php:58",
      "summary": "The summary stat value/label pairs are generic divs, with the value placed before its label.",
      "fix": "Convert to <dl> with <dt> for the label and <dd> for the value.",
      "evidence": "<div class=\"num\">{{ $audit->total_issues ?? 0 }}</div><div class=\"lbl\">Total Issues</div>",
      "component": "stat-grid",
      "foundBy": [
        "alt-text-headings",
        "tables-data-specialist"
      ],
      "alsoReportedAs": [
        "GRID-NOSEMANTICS-002"
      ]
    },
    {
      "rule": "STRUCT-KEYVALUE",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/governance-reports/pdf.blade.php:106",
      "summary": "The compliance status cards are nested divs with no structure linking each status to its level or criterion.",
      "fix": "Render them as a table with Level, Status and Notes headers and row headers, or as a <dl>.",
      "evidence": "<div class=\"compliance-card\"><div class=\"level\">…</div><div class=\"status-…\">…</div>",
      "component": "compliance-grid",
      "foundBy": [
        "alt-text-headings",
        "tables-data-specialist"
      ],
      "alsoReportedAs": [
        "GRID-NOSEMANTICS-001"
      ]
    },
    {
      "rule": "STRUCT-KEYVALUE",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/governance-reports/pdf.blade.php:68",
      "summary": "The summary card value/label pairs are generic divs, with the value placed before its label.",
      "fix": "Convert to <dl> with <dt> for the label and <dd> for the value, as in the conformance report's Report details list.",
      "evidence": "<div class=\"stat-box\"><div class=\"num\">{{ $card['value'] }}</div><div class=\"lbl\">{{ $card['label'] }}</div></div>",
      "component": "stat-grid",
      "foundBy": [
        "alt-text-headings",
        "tables-data-specialist"
      ],
      "alsoReportedAs": [
        "GRID-NOSEMANTICS-002"
      ]
    },
    {
      "rule": "STRUCT-KEYVALUE",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/risk-advisory/pdf.blade.php:59",
      "summary": "The summary stat value/label pairs are generic divs, with the value placed before its label.",
      "fix": "Convert to <dl> with <dt> for the label and <dd> for the value.",
      "evidence": "<div class=\"num\">{{ $advisory->total_recommendations ?? 0 }}</div><div class=\"lbl\">Recommendations</div>",
      "component": "stat-grid",
      "foundBy": [
        "alt-text-headings",
        "tables-data-specialist"
      ],
      "alsoReportedAs": [
        "GRID-NOSEMANTICS-002"
      ]
    },
    {
      "rule": "TABLE-CAPTION-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/audits/pdf.blade.php:232",
      "summary": "The Top Risks data table has no <caption>, so the tagged PDF Table has no Caption child and no programmatic name.",
      "fix": "Add <caption>Top accessibility risks ranked by severity and impact</caption> as the first child of <table>. Then wrap the h2 and table in <section aria-labelledby> as the ACR template does.",
      "evidence": "<h2>Top Risks</h2>\n<table>\n    <thead>",
      "component": "audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-CAPTION-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/audits/pdf.blade.php:262",
      "summary": "The Issue Details data table has no <caption>.",
      "fix": "Add <caption>Issue details by rule, with severity, WCAG criteria, affected pages and quick fix</caption> as the first child of <table>.",
      "evidence": "<h2>Issue Details</h2>\n<table>",
      "component": "audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-CAPTION-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/content-audit/pdf.blade.php:76",
      "summary": "The Content Issues data table has no <caption>.",
      "fix": "Add <caption>Content issues by type and severity, with page, element and recommendation</caption> as the first child of <table>.",
      "evidence": "<h2>Content Issues</h2>\n<table>",
      "component": "content-audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-CAPTION-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/governance-reports/pdf.blade.php:120",
      "summary": "The Remediation Progress data table has no <caption>.",
      "fix": "Add <caption>Resolved and total issues by category, with percent complete</caption> as the first child of <table>.",
      "evidence": "<h2>Remediation Progress</h2>\n<table>",
      "component": "governance-report-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-CAPTION-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/governance-reports/pdf.blade.php:139",
      "summary": "The Recommendations data table has no <caption>.",
      "fix": "Add <caption>Recommendations by priority, with category, action and due quarter</caption> as the first child of <table>.",
      "evidence": "<h2>Recommendations</h2>\n<table>",
      "component": "governance-report-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-CAPTION-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/governance-reports/pdf.blade.php:89",
      "summary": "The Severity Breakdown data table has no <caption>.",
      "fix": "Add <caption>Issue count and percentage by severity</caption> as the first child of <table>.",
      "evidence": "<h2>Severity Breakdown</h2>\n<table>",
      "component": "governance-report-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-CAPTION-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/risk-advisory/pdf.blade.php:77",
      "summary": "The Prioritized Recommendations data table has no <caption>.",
      "fix": "Add <caption>Recommendations ranked by risk reduction, with rationale and recommended action</caption> as the first child of <table>.",
      "evidence": "<h2>Prioritized Recommendations</h2>\n<table>",
      "component": "risk-advisory-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-ROWHEADER-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/audits/pdf.blade.php:247",
      "summary": "The risk title identifies each Top Risks row but is a <td>, so cells such as Impact and Occurrences are not tied to the risk they describe.",
      "fix": "Change the title cell to <th scope=\"row\">{{ $risk['title'] ?? '' }}</th>, as the ACR template does for each criterion. Keep the rank cell as <td>.",
      "evidence": "<td>{{ $risk['title'] ?? '' }}</td>",
      "component": "audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-ROWHEADER-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/audits/pdf.blade.php:276",
      "summary": "The rule key identifies each Issue Details row but is a <td>, so the row has no header.",
      "fix": "Use <th scope=\"row\"> for the rule key cell, or for the Title cell if the title is the more meaningful identifier. Move the inline monospace style to a class.",
      "evidence": "<td style=\"font-size:9pt; font-family:monospace;\">{{ $issue['rule_key'] ?? '' }}</td>",
      "component": "audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-ROWHEADER-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/governance-reports/pdf.blade.php:125",
      "summary": "The Category cell labels each Remediation Progress row but is a <td>.",
      "fix": "Change it to <th scope=\"row\">{{ $item['category'] ?? '' }}</th>.",
      "evidence": "<td>{{ $item['category'] ?? '' }}</td>",
      "component": "governance-report-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-ROWHEADER-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/governance-reports/pdf.blade.php:153",
      "summary": "The recommendation title identifies each Recommendations row but is a <td>.",
      "fix": "Change it to <th scope=\"row\">{{ $rec['title'] ?? '' }}</th>.",
      "evidence": "<td>{{ $rec['title'] ?? '' }}</td>",
      "component": "governance-report-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-ROWHEADER-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/governance-reports/pdf.blade.php:94",
      "summary": "The Severity cell labels each Severity Breakdown row but is a <td>.",
      "fix": "Change it to <th scope=\"row\"> and keep the badge span inside.",
      "evidence": "<td><span class=\"badge badge-{{ strtolower($item['severity'] ?? 'low') }}\">{{ $item['severity'] ?? '' }}</span></td>",
      "component": "governance-report-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-ROWHEADER-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/views/risk-advisory/pdf.blade.php:92",
      "summary": "The rule key identifies each Prioritized Recommendations row but is a <td>.",
      "fix": "Change it to <th scope=\"row\"> and move the inline monospace style to a class.",
      "evidence": "<td style=\"font-family: monospace; font-size: 9pt;\">{{ $priority['rule_key'] ?? '' }}</td>",
      "component": "risk-advisory-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "CONTRAST-NONTEXT-002",
      "wcag": "1.4.11 AA",
      "severity": "minor",
      "confidence": "low",
      "location": "resources/views/audits/pdf.blade.php:114",
      "summary": "The borders around compliance cards, stat boxes and code blocks (#e5e7eb, 1.24:1) are the only thing grouping each value with its label, and they are barely visible in print.",
      "fix": "If the box boundary is meant to group content, raise the border to at least 3:1 (#949494 or darker). Otherwise rely on spacing and headings, and treat the border as decorative.",
      "evidence": ".compliance-card / .stat-box / code block { border: 1px solid #e5e7eb } (lines 114, 131, 140, 151)",
      "component": "stat-box / compliance-card",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-NONTEXT-002",
      "wcag": "1.4.11 AA",
      "severity": "minor",
      "confidence": "low",
      "location": "resources/views/content-audit/pdf.blade.php:32",
      "summary": "The .stat-box borders (#e5e7eb) are 1.24:1 on white, so the stat card boundaries are barely visible.",
      "fix": "Raise the border to at least 3:1 (#949494 or darker) if the boundary groups content.",
      "evidence": ".stat-box { border: 1px solid #e5e7eb }",
      "component": "stat-box",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-NONTEXT-002",
      "wcag": "1.4.11 AA",
      "severity": "minor",
      "confidence": "low",
      "location": "resources/views/governance-reports/pdf.blade.php:33",
      "summary": "The .stat-box and .compliance-card borders (#e5e7eb) are 1.24:1 on white, so the card boundaries are barely visible.",
      "fix": "Raise these borders to at least 3:1 (#949494 or darker) if the boundary groups content.",
      "evidence": ".stat-box { border: 1px solid #e5e7eb } ; .compliance-card { border: 1px solid #e5e7eb } (line 37)",
      "component": "stat-box / compliance-card",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "CONTRAST-NONTEXT-002",
      "wcag": "1.4.11 AA",
      "severity": "minor",
      "confidence": "low",
      "location": "resources/views/risk-advisory/pdf.blade.php:35",
      "summary": "The .stat-box borders (#e5e7eb) are 1.24:1 on white, so the stat card boundaries are barely visible.",
      "fix": "Raise the border to at least 3:1 (#949494 or darker) if the boundary groups content.",
      "evidence": ".stat-box { border: 1px solid #e5e7eb }",
      "component": "stat-box",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "HEADING-BOOKMARK-TEXT",
      "wcag": "2.4.6 AA",
      "severity": "minor",
      "location": "resources/views/audits/pdf.blade.php:294",
      "summary": "Each remediation h3 starts with the priority badge, so the bookmarks read 'High  Fix contrast…' with &nbsp; padding, and same-priority items group by badge instead of by title.",
      "fix": "Put the title first and the priority after it inside the heading, for example: <h3>{{ title }} <span class=\"badge\">(Priority: High)</span></h3>. Alternatively, move the priority into a paragraph below the heading. Remove the &nbsp;. The h2→h3 nesting is correct.",
      "evidence": "<h3><span class=\"badge …\">High</span>&nbsp;{{ $rem['title'] }}</h3>",
      "component": "remediation",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "HEADING-DESCRIPTIVE",
      "wcag": "2.4.6 AA",
      "severity": "minor",
      "location": "resources/views/conformance-reports/pdf.blade.php:100",
      "summary": "The h1 is only the product name, and the document type sits in a paragraph before the h1, so the top bookmark reads as a bare product name.",
      "fix": "Make the h1 'Accessibility Conformance Report: {{ product_name }}', or move the type into the h1 as a span. Place the subtitle paragraph after the h1 so the reading order starts with the heading.",
      "evidence": "<p class=\"subtitle\">Accessibility Conformance Report · WCAG 2.2</p>\n<h1>{{ $report->product_name }}</h1>",
      "component": "pdf h1",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "HEADING-DESCRIPTIVE",
      "wcag": "2.4.6 AA",
      "severity": "minor",
      "location": "resources/views/content-audit/pdf.blade.php:43",
      "summary": "The h1 and top-level bookmark is the generic text 'Content Audit', with no property identifier.",
      "fix": "Use <h1>Content Audit: {{ property name }}</h1>.",
      "evidence": "<h1>Content Audit</h1>",
      "component": "pdf h1",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "HEADING-DESCRIPTIVE",
      "wcag": "2.4.6 AA",
      "severity": "minor",
      "location": "resources/views/governance-reports/pdf.blade.php:50",
      "summary": "The h1, and therefore the top-level PDF bookmark, is the generic text 'Governance Report', so separate exported reports cannot be told apart.",
      "fix": "Include the property name and/or period in the h1, for example: <h1>Governance Report: {{ property name }}</h1>. Keep the metadata line below it.",
      "evidence": "<h1>Governance Report</h1>",
      "component": "pdf h1",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "HEADING-DESCRIPTIVE",
      "wcag": "2.4.6 AA",
      "severity": "minor",
      "location": "resources/views/risk-advisory/pdf.blade.php:46",
      "summary": "The h1 and top-level bookmark is the generic text 'Risk Advisory', with no property identifier.",
      "fix": "Use <h1>Risk Advisory: {{ property name }}</h1>.",
      "evidence": "<h1>Risk Advisory</h1>",
      "component": "pdf h1",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "HEADING-EMPTY-SECTION",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "location": "resources/views/audits/pdf.blade.php:196",
      "summary": "The 'Executive Summary' h2 is always rendered. When executive_summary is null, it is followed by an empty <p>, which creates a bookmark to an empty section and an empty P tag.",
      "fix": "Wrap the heading and paragraphs in @if(filled($audit->executive_summary)) … @endif, or render a 'No executive summary available.' paragraph.",
      "evidence": "@foreach(preg_split('/\\n{2,}/', $audit->executive_summary ?? '') as $paragraph)<p>{{ $paragraph }}</p>",
      "component": "executive summary",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "HEADING-MISSING",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/conformance-reports/pdf.blade.php:173",
      "summary": "The legal disclaimer at the end of <main> has no heading, so it is missing from the PDF bookmarks and the outline.",
      "fix": "Wrap it in <section aria-labelledby=\"notice-heading\"><h2 id=\"notice-heading\">About this report</h2><p>…</p></section>.",
      "evidence": "<p class=\"notice\">Automated findings are evidence, not proof of conformance…</p>",
      "component": "notice",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "ICON-DECORATIVE-NOT-HIDDEN",
      "wcag": "1.1.1 A",
      "severity": "minor",
      "location": "resources/js/pages/audits/show.tsx:235,244,254",
      "summary": "The Download icons inside text links do not have aria-hidden. lucide-react 0.475 does not add it automatically, so a bare <svg> stays in the accessibility tree.",
      "fix": "Add aria-hidden=\"true\" to each <Download> icon, or drop the icons to match the ACR header, which uses text only.",
      "evidence": "<Download className=\"mr-1.5 h-3.5 w-3.5\" />",
      "component": "Export link group",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "ICON-DECORATIVE-NOT-HIDDEN",
      "wcag": "1.1.1 A",
      "severity": "minor",
      "location": "resources/js/pages/content-audit/show.tsx:116,121,127",
      "summary": "The Printer and Download icons in the export group do not have aria-hidden.",
      "fix": "Add aria-hidden=\"true\" to every icon. Replace the Printer icon with Download (or no icon) when the Print button becomes a download link.",
      "evidence": "<Printer className=\"mr-1.5 h-4 w-4\" /> / <Download className=\"mr-1.5 h-4 w-4\" />",
      "component": "Export link group",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "ICON-DECORATIVE-NOT-HIDDEN",
      "wcag": "1.1.1 A",
      "severity": "minor",
      "location": "resources/js/pages/governance/show.tsx:335",
      "summary": "The Printer icon in the Print / PDF control does not have aria-hidden. When the control becomes a download link, a Printer icon will also suggest the wrong action.",
      "fix": "When converting to <Button variant=\"outline\" size=\"sm\" asChild><a href={pdfUrl}>Download tagged PDF report</a></Button>, either remove the icon or replace it with <Download aria-hidden=\"true\" />. Remove the Printer import if it is no longer used.",
      "evidence": "<Printer className=\"mr-1.5 h-4 w-4\" />",
      "component": "Export link group",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "ICON-DECORATIVE-NOT-HIDDEN",
      "wcag": "1.1.1 A",
      "severity": "minor",
      "location": "resources/js/pages/risk-advisory/show.tsx:95,102,110",
      "summary": "The Printer and Download icons in the export group do not have aria-hidden.",
      "fix": "Add aria-hidden=\"true\" to every icon. Replace the Printer icon with Download (or no icon) when the Print button becomes a download link.",
      "evidence": "<Printer className=\"mr-1.5 h-4 w-4\" /> / <Download className=\"mr-1.5 h-4 w-4\" />",
      "component": "Export link group",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "LINK-PURPOSE-TERSE",
      "wcag": "2.4.4 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/js/pages/audits/show.tsx:230-258",
      "summary": "The export link names are only the file format (\"JSON\", \"CSV\", \"PDF\"), so in a links list they do not say what gets downloaded. The ACR page uses full labels such as \"Download HTML report\".",
      "fix": "Change the visible text to match the ACR header: \"Download JSON report\", \"Download CSV report\", \"Download tagged PDF report\" (or \"Download PDF report\" if the file is not tagged). Keep the visible text as the whole accessible name so 2.5.3 still passes.",
      "evidence": "<Download …/>JSON / <Download …/>CSV / <Download …/>PDF",
      "component": "Export link group",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "LINK-PURPOSE-TERSE",
      "wcag": "2.4.4 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/js/pages/content-audit/show.tsx:119-130",
      "summary": "The CSV and JSON export links are named only by format, and that will not match the planned \"Download … report\" labels in the same group.",
      "fix": "Rename them \"Download CSV report\" and \"Download JSON report\".",
      "evidence": "<a href={`/content-audit/${audit.id}/export/csv`}><Download …/>CSV</a>",
      "component": "Export link group",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "LINK-PURPOSE-TERSE",
      "wcag": "2.4.4 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/js/pages/risk-advisory/show.tsx:99-113",
      "summary": "The CSV and JSON export links are named only by format. When the Print button becomes \"Download tagged PDF report\" / \"Download HTML report\", the labels in this one group will no longer match each other.",
      "fix": "Rename them \"Download CSV report\" and \"Download JSON report\" so they match the new Download HTML/PDF links and the ACR header.",
      "evidence": "<a href={`/risk-advisory/${advisory.id}/export/csv`}><Download …/>CSV</a>",
      "component": "Export link group",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "PAGE-TITLE",
      "wcag": "2.4.2 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/audits/pdf.blade.php:6",
      "summary": "The title is the user- or AI-supplied audit title alone, without the document type or property, and it may be empty.",
      "fix": "Use: {{ $audit->title ?: 'Accessibility Audit' }} — {{ $audit->property?->name }} — Accessibility Audit Report.",
      "evidence": "<title>{{ $audit->title }}</title>",
      "component": "pdf title",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "PDF-INTERACTIVE-001",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/audits/pdf.blade.php:172",
      "summary": "A print button with an inline onclick handler is part of a document that is only meant to become a PDF.",
      "fix": "Remove the button from the PDF template. If the HTML preview still needs a print button, render it only in a separate preview view, or wrap it in @unless($forPdf). Do not rely on @media print display:none, because a PDF render that uses screen media would tag the button as a dead control.",
      "evidence": "<button class=\"print-btn no-print\" onclick=\"window.print()\">Print / Save as PDF</button>",
      "component": "print-btn",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "PDF-INTERACTIVE-001",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/content-audit/pdf.blade.php:40",
      "summary": "A print button with an inline onclick handler is part of a document that is only meant to become a PDF.",
      "fix": "Remove the button from the PDF template, or render it only in a non-PDF preview.",
      "evidence": "<button class=\"print-btn no-print\" onclick=\"window.print()\">",
      "component": "print-btn",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "PDF-INTERACTIVE-001",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/governance-reports/pdf.blade.php:47",
      "summary": "A print button with an inline onclick handler is part of a document that is only meant to become a PDF.",
      "fix": "Remove the button from the PDF template, or render it only in a non-PDF preview.",
      "evidence": "<button class=\"print-btn no-print\" onclick=\"window.print()\">",
      "component": "print-btn",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "PDF-INTERACTIVE-001",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/risk-advisory/pdf.blade.php:43",
      "summary": "A print button with an inline onclick handler is part of a document that is only meant to become a PDF.",
      "fix": "Remove the button from the PDF template, or render it only in a non-PDF preview.",
      "evidence": "<button class=\"print-btn no-print\" onclick=\"window.print()\">",
      "component": "print-btn",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "TABLE-CAPTION",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "location": "resources/views/audits/pdf.blade.php:232",
      "summary": "The data tables (Top Risks, Issue Details) have no <caption>, and their <th> elements lack scope. The rank and rule columns are not marked as row headers.",
      "fix": "Add a <caption> to each table, add scope=\"col\" to the header cells, and make the identifying cell in each row a <th scope=\"row\"> (Risk title or Rule), matching conformance-reports/pdf.blade.php.",
      "evidence": "<table><thead><tr><th style=\"width:40px\">#</th><th>Risk</th>…",
      "component": "pdf tables",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "TABLE-CAPTION",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "location": "resources/views/content-audit/pdf.blade.php:76",
      "summary": "The Content Issues table has no caption, no scope attributes and no row header.",
      "fix": "Add a <caption>, add scope=\"col\" to the header cells, and make the Description cell (or Type) a <th scope=\"row\">.",
      "evidence": "<table><thead><tr><th style=\"width:90px\">Type</th>…",
      "component": "pdf tables",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "TABLE-CAPTION",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "location": "resources/views/governance-reports/pdf.blade.php:89",
      "summary": "The Severity Breakdown, Remediation Progress and Recommendations tables have no caption, no scope attributes and no row headers.",
      "fix": "Add a <caption>, add scope=\"col\" to the header cells, and use <th scope=\"row\"> for Severity, Category and Title respectively.",
      "evidence": "<thead><tr><th>Severity</th><th>Count</th><th>Percentage</th></tr></thead>",
      "component": "pdf tables",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "TABLE-CAPTION",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "location": "resources/views/risk-advisory/pdf.blade.php:77",
      "summary": "The Prioritized Recommendations table has no caption, no scope attributes and no row header.",
      "fix": "Add a <caption>, add scope=\"col\" to the header cells, and make the Rule Key cell a <th scope=\"row\">.",
      "evidence": "<table><thead><tr><th style=\"width:50px\">Rank</th><th>Rule Key</th>…",
      "component": "pdf tables",
      "foundBy": [
        "alt-text-headings"
      ]
    },
    {
      "rule": "TABLE-HEADER-LABEL-001",
      "wcag": "2.4.6 AA",
      "severity": "minor",
      "location": "resources/views/audits/pdf.blade.php:235",
      "summary": "The column header \"#\" is a bare symbol, so it is read as \"number sign\" and does not say the column holds a rank.",
      "fix": "Change the header text to \"Rank\" to match the Risk Advisory template, or use <th scope=\"col\"><abbr title=\"Rank\">#</abbr></th>.",
      "evidence": "<th style=\"width:40px\">#</th>",
      "component": "audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-HEADER-LABEL-002",
      "wcag": "2.4.6 AA",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/risk-advisory/pdf.blade.php:83",
      "summary": "The column header \"Risk Score\" labels risk_reduction_score data, which suggests the opposite meaning: higher can look worse when it is actually better.",
      "fix": "Rename the header to \"Risk Reduction Score\", or add a caption or note that explains the scale.",
      "evidence": "<th style=\"width:80px\">Risk Score</th> ... {{ $priority['risk_reduction_score'] ?? '' }}",
      "component": "risk-advisory-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-PRINT-001",
      "wcag": "n/a",
      "severity": "minor",
      "location": "resources/views/audits/pdf.blade.php:20",
      "summary": "table { page-break-inside: avoid } pushes the whole table to the next page, leaving large blank gaps and splitting long tables unpredictably anyway.",
      "fix": "Remove page-break-inside: avoid from table. Use the ACR rules instead: tr { break-inside: avoid } and thead { display: table-header-group }, so header rows repeat on each page.",
      "evidence": "@media print { ... table { page-break-inside: avoid; } }",
      "component": "shared-print-css",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-PRINT-001",
      "wcag": "n/a",
      "severity": "minor",
      "location": "resources/views/content-audit/pdf.blade.php:13",
      "summary": "The print rule page-break-inside: avoid applies to whole tables. The content issues table is likely to be long.",
      "fix": "Replace it with tr { break-inside: avoid } and thead { display: table-header-group }.",
      "evidence": "table { page-break-inside: avoid; }",
      "component": "shared-print-css",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-PRINT-001",
      "wcag": "n/a",
      "severity": "minor",
      "location": "resources/views/governance-reports/pdf.blade.php:13",
      "summary": "The print rule page-break-inside: avoid applies to whole tables. This is the same pattern as the audits template.",
      "fix": "Replace it with tr { break-inside: avoid } and thead { display: table-header-group }, as in the ACR template.",
      "evidence": "table { page-break-inside: avoid; }",
      "component": "shared-print-css",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-PRINT-001",
      "wcag": "n/a",
      "severity": "minor",
      "location": "resources/views/risk-advisory/pdf.blade.php:13",
      "summary": "The print rule page-break-inside: avoid applies to whole tables.",
      "fix": "Replace it with tr { break-inside: avoid } and thead { display: table-header-group }.",
      "evidence": "table { page-break-inside: avoid; }",
      "component": "shared-print-css",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-PRINT-002",
      "wcag": "n/a",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/conformance-reports/pdf.blade.php:161",
      "summary": "The Remarks cell uses white-space: pre-wrap, so the Blade indentation and newlines around the content appear in the PDF and in the TD tag's text.",
      "fix": "Remove the indentation whitespace inside the <td>, for example by building the string in @php and emitting <td class=\"remarks\">{{ $remarksText }}</td> on one line. Or use pre-line, which collapses spaces but keeps the intended \\n\\n.",
      "evidence": "<td class=\"remarks\">\n                                {{ $criterion->remarks }}\n                                @if (...)",
      "component": "acr-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    },
    {
      "rule": "TABLE-ROWHEADER-001",
      "wcag": "1.3.1 A",
      "severity": "minor",
      "confidence": "medium",
      "location": "resources/views/content-audit/pdf.blade.php:90-93",
      "summary": "Content Issues rows have no row header, and no single column clearly identifies each issue.",
      "fix": "Make the Description cell <th scope=\"row\">, or add an issue number column marked as <th scope=\"row\">. Column scope alone is acceptable if no identifier is meaningful.",
      "evidence": "<td>{{ $issue['type'] ?? '' }}</td> ... <td>{{ $issue['description'] ?? '' }}</td>",
      "component": "content-audit-pdf",
      "foundBy": [
        "tables-data-specialist"
      ]
    }
  ],
  "passed": [
    ".print-btn white on #2563eb is 5.17:1, and the button is hidden in print by .no-print.",
    ".status-fail #dc2626 is 4.83:1 on white.",
    "1.4.1 use of color: severity/priority badges, compliance status and score badges all render a visible text value (severity name, Pass/Partial/Fail, 'NN / 100'), so color is not the only cue.",
    "<header> and <footer> are at body level in all templates",
    "All five templates: every data table uses <th> for headers and separates <thead> from <tbody>",
    "All five templates: no colspan or rowspan, so no complex header association with headers/id is needed",
    "All five templates: no layout tables (<table> is used only for tabular data; layout uses CSS grid)",
    "All five templates: tables render only inside @if guards, so no empty table is tagged",
    "Audits .score-badge is 18pt bold (large text). White text is 3.30:1 on #16a34a, 3.19:1 on #d97706 and 4.83:1 on #dc2626, all at or above 3:1.",
    "Body text #1a1a1a is 17.40:1 on white, 16.65:1 on #f9fafb and 15.81:1 on the #f3f4f6 code background.",
    "Button-vs-link semantics today: window.print() is correctly a <button>. Existing CSV/JSON exports are correctly <a href>. No div/span click handlers in any export area.",
    "Exactly one h1 per template",
    "Focus order: in every header, the export links come after the back link and heading in DOM order and before Delete (governance), and this matches the visual left-to-right layout. No positive tabindex.",
    "Focus visible: the shared Button component applies focus-visible ring styles through asChild to the <a> elements.",
    "Headings and labels pass: h1/h2/.num/.level #1e3a5f is 11.50:1, th #1e3a5f on #e8f0fe is 10.04:1, h3 #374151 is 10.31:1, header p #555 is 7.46:1, .stat-box .lbl #6b7280 is 4.83:1, and the inline notes color #4b5563 is 7.56:1.",
    "Label-in-name 2.5.3: no export control has an aria-label that overrides its visible text. The audits PDF sr-only suffix comes after the visible text, so the visible label still starts the name.",
    "No <img>, <svg>, icon fonts or media present; no alt-text issues",
    "No skipped heading levels: h1→h2 throughout; audits h2 Remediations→h3 per .remediation and conformance h2 Report details→h3 Evaluation methods are valid nesting",
    "Reference pattern (conformance-reports/show.tsx:412-419): native <a href> inside Button asChild, visible text is the full accessible name (2.5.3), descriptive link purpose (2.4.4), no new tab, no icons, h-9 target (36px) meets 2.5.8.",
    "Severity and priority badges at 9pt bold pass 4.5:1: critical 5.30, serious 4.52, moderate/medium 6.60, minor 5.49, high 6.71, low 4.57.",
    "Severity and priority badges carry text, not color alone",
    "Target size 2.5.8: Button size=\"sm\" is h-8 (32px) with px-2.5/px-3 padding, above 24×24 on all export controls.",
    "The header rule (3px #2563eb, 5.17:1) passes.",
    "audits: remediation steps use <ol>/<li>; code example uses <pre>",
    "conformance-reports/pdf.blade.php: label/value data uses <dl>, not a grid or layout table",
    "conformance-reports/pdf.blade.php: the criteria table has a <caption>, <thead> and <tbody>, <th scope=\"col\"> on every column header, and <th scope=\"row\"> on each criterion row",
    "conformance-reports/pdf.blade.php: thead { display: table-header-group } and tr { break-inside: avoid } suit paginated tagged PDF",
    "conformance-reports/pdf: every text pair passes 1.4.3. Body #1f2937/#fff is 14.68:1, h1/h2 #111827 is 17.74:1, .subtitle/dt #4b5563 is 7.56:1, and th text #1f2937/#f3f4f6 is 13.34:1.",
    "conformance-reports/pdf: the table and .notice borders (#6b7280) are 4.83:1 on white and 4.39:1 on the #f3f4f6 header cells, so they pass 1.4.11.",
    "conformance-reports: <main>, labelled <section>s, <dl> for details, <ul> for methods, table with caption, scope=col and row headers",
    "html lang=\"en\" present in all 5 templates (3.1.1)",
    "meta charset present in all 5 templates"
  ],
  "notes": [
    {
      "skill": "alt-text-headings",
      "note": "PDF bookmarks and tags depend on the generator, not only the markup: confirm that the Chromium/Browsershot/Puppeteer call passes tagged: true and outline: true (generateDocumentOutline), and sets displayHeaderFooter only with tagged artifacts. Without outline: true, no bookmarks are produced whatever the heading structure."
    },
    {
      "skill": "alt-text-headings",
      "note": "The print button is hidden by @media print { .no-print { display:none } }, and page.pdf() uses print media by default, so it is probably not tagged today. The finding is minor and medium-confidence; verify with emulateMediaType or by inspecting the tag tree."
    },
    {
      "skill": "alt-text-headings",
      "note": "Badges (severity, priority, score-green/orange/red) carry text labels, so color is not the only cue. Contrast was not checked here; that belongs to the contrast specialist."
    },
    {
      "skill": "alt-text-headings",
      "note": "Footers are emitted once at the end of the flow, not as repeating page footers. If they become running footers, they should be marked as artifacts in the PDF."
    },
    {
      "skill": "alt-text-headings",
      "note": "Final PDF/UA validation (veraPDF) of the generated files was not run; only the templates were reviewed."
    },
    {
      "skill": "contrast-master",
      "note": ".status-pass and .status-partial are only 1.03:1 apart from each other and 1.52:1 from .status-fail. This is acceptable only because the status word is always printed. Keep the text label if the colors change."
    },
    {
      "skill": "contrast-master",
      "note": "The h2 bottom rule #d1d5db (1.47:1) was treated as decorative, because the heading text carries the structure. It is not reported as a 1.4.11 failure."
    },
    {
      "skill": "contrast-master",
      "note": "Whether table gridlines are 'required to understand' the content is a judgment call. Confidence is medium because cell alignment alone may be enough in short tables."
    },
    {
      "skill": "contrast-master",
      "note": "Not checked: the score-badge band thresholds (green ≥80, orange ≥50, red otherwise) are not explained on the page. A null score renders 'N/A' with the red class. The text still conveys the value."
    },
    {
      "skill": "contrast-master",
      "note": "Ratios were computed from the declared hex values with the WCAG 2.x relative-luminance formula. The rendered PDFs were not checked."
    },
    {
      "skill": "keyboard-navigator",
      "note": "When converting Print buttons to links, use <Button variant=\"outline\" size=\"sm\" asChild><a href={url}>Download tagged PDF report</a></Button>. Do not keep onClick handlers, and do not add role=\"button\" to the <a>, because a download is navigation and link semantics are correct."
    },
    {
      "skill": "keyboard-navigator",
      "note": "Do not add aria-label to the new links. The visible text \"Download tagged PDF report\" / \"Download HTML report\" should be the complete accessible name (2.5.3)."
    },
    {
      "skill": "keyboard-navigator",
      "note": "Only say \"tagged PDF\" if the governance, risk-advisory and content-audit PDF endpoints really produce tagged PDF/UA output. Otherwise use \"Download PDF report\" so the label is accurate."
    },
    {
      "skill": "keyboard-navigator",
      "note": "Removing window.print() removes the in-app print action. Browser Ctrl+P still works because the print:hidden/print:block styles remain. Decide whether a print action is still needed."
    },
    {
      "skill": "keyboard-navigator",
      "note": "governance/show.tsx:339-350: the Delete button shows only a Spinner while deleting, so it loses its accessible name. This is outside the export scope but in the same control group; give the Spinner a name such as 'Deleting…' or keep the text visible."
    },
    {
      "skill": "keyboard-navigator",
      "note": "Optionally add the download attribute to the new links, matching audits/show.tsx, so browsers treat them as file downloads. Content-Disposition: attachment already does this."
    },
    {
      "skill": "tables-data-specialist",
      "note": "Not verified at runtime: whether Chromium's generateTaggedPDF writes /Scope on TH when the scope attribute is missing. Chromium usually infers column headers from <thead>, which is why TABLE-SCOPE findings have medium confidence. Explicit scope is still required for PDF/UA-safe output and to match the ACR reference. Confirm with veraPDF (PDF/UA-1) on a generated sample."
    },
    {
      "skill": "tables-data-specialist",
      "note": "The ACR template wraps each table in <section aria-labelledby> under <main>. The four migrating templates have no <main> or sections. This is a landmark and structure issue outside table scope, but the shared layout should adopt that wrapper."
    },
    {
      "skill": "tables-data-specialist",
      "note": "The 'Print / Save as PDF' <button> uses .no-print inside @media print. Check that generateTaggedPDF emulates print media, or the button is tagged into the PDF."
    },
    {
      "skill": "tables-data-specialist",
      "note": "Choosing the row-header column (Title or Rule key; Description in Content Issues) is a content decision. Pick one identifier per table and apply it consistently in the shared layout."
    }
  ],
  "counts": {
    "critical": 0,
    "serious": 19,
    "moderate": 31,
    "minor": 35
  },
  "components": [
    {
      "component": "governance-report-pdf",
      "count": 9,
      "worst": "serious",
      "rules": [
        "TABLE-CAPTION-001",
        "TABLE-ROWHEADER-001",
        "TABLE-SCOPE-001"
      ]
    },
    {
      "component": "audit-pdf",
      "count": 7,
      "worst": "serious",
      "rules": [
        "TABLE-CAPTION-001",
        "TABLE-HEADER-LABEL-001",
        "TABLE-ROWHEADER-001",
        "TABLE-SCOPE-001"
      ]
    },
    {
      "component": "Export link group",
      "count": 7,
      "worst": "minor",
      "rules": [
        "ICON-DECORATIVE-NOT-HIDDEN",
        "LINK-PURPOSE-TERSE"
      ]
    },
    {
      "component": "compliance-card status",
      "count": 4,
      "worst": "serious",
      "rules": [
        "CONTRAST-TEXT-001",
        "CONTRAST-TEXT-002"
      ]
    },
    {
      "component": "report footer",
      "count": 4,
      "worst": "serious",
      "rules": [
        "CONTRAST-TEXT-003"
      ]
    },
    {
      "component": "Report show header back link",
      "count": 4,
      "worst": "serious",
      "rules": [
        "LINK-NO-NAME"
      ]
    },
    {
      "component": "risk-advisory-pdf",
      "count": 4,
      "worst": "serious",
      "rules": [
        "TABLE-CAPTION-001",
        "TABLE-HEADER-LABEL-002",
        "TABLE-ROWHEADER-001",
        "TABLE-SCOPE-001"
      ]
    },
    {
      "component": "data tables",
      "count": 4,
      "worst": "moderate",
      "rules": [
        "CONTRAST-NONTEXT-001"
      ]
    },
    {
      "component": "pdf layout",
      "count": 4,
      "worst": "moderate",
      "rules": [
        "LANDMARK-MAIN"
      ]
    },
    {
      "component": "pdf title",
      "count": 4,
      "worst": "moderate",
      "rules": [
        "PAGE-TITLE"
      ]
    },
    {
      "component": "stat-grid",
      "count": 4,
      "worst": "moderate",
      "rules": [
        "STRUCT-KEYVALUE"
      ]
    },
    {
      "component": "pdf h1",
      "count": 4,
      "worst": "minor",
      "rules": [
        "HEADING-DESCRIPTIVE"
      ]
    },
    {
      "component": "print-btn",
      "count": 4,
      "worst": "minor",
      "rules": [
        "PDF-INTERACTIVE-001"
      ]
    },
    {
      "component": "pdf tables",
      "count": 4,
      "worst": "minor",
      "rules": [
        "TABLE-CAPTION"
      ]
    },
    {
      "component": "shared-print-css",
      "count": 4,
      "worst": "minor",
      "rules": [
        "TABLE-PRINT-001"
      ]
    },
    {
      "component": "content-audit-pdf",
      "count": 3,
      "worst": "serious",
      "rules": [
        "TABLE-CAPTION-001",
        "TABLE-ROWHEADER-001",
        "TABLE-SCOPE-001"
      ]
    },
    {
      "component": "compliance-grid",
      "count": 2,
      "worst": "moderate",
      "rules": [
        "STRUCT-KEYVALUE"
      ]
    },
    {
      "component": "stat-box / compliance-card",
      "count": 2,
      "worst": "minor",
      "rules": [
        "CONTRAST-NONTEXT-002"
      ]
    },
    {
      "component": "stat-box",
      "count": 2,
      "worst": "minor",
      "rules": [
        "CONTRAST-NONTEXT-002"
      ]
    }
  ],
  "score": 70,
  "grade": "C",
  "penalty": 173.1,
  "checks": 117,
  "generated": "2026-12-07",
  "template": "web"
}
```
