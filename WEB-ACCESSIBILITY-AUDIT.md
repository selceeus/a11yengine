# Web Accessibility Audit

An audit of web content, run on 2026-11-22. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-11-22 |
| Scope | 5 items |
| Skills run | runtime-browser-checks, source-review |
| Tooling | node v24.17.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 50 |

Audited:

- `29 table-bearing files enumerated; selected tables reviewed in detail`
- `320 CSS pixel viewport and login keyboard traversal`
- `57 React page files surveyed for headings and form patterns; targeted component and interaction review`
- `Rendered login and forgot-password pages`
- `Shared layouts, UI components, chart components, Blade document template and CSS themes`

## Executive summary

Fail. Critical or serious findings must be fixed before this ships.

The headline numbers for this run.

| Measure | Value |
|---|---|
| Score | 51 out of 100 |
| Grade | F |
| Findings | 40 |
| Blocking (critical plus serious) | 17 |
| Verdict | Fail |

## Severity breakdown

Counts by severity, highest impact first.

| Severity | Count | What it means |
|---|---:|---|
| critical | 0 | Blocks a person from completing the task |
| serious | 17 | Major barrier with a difficult workaround |
| moderate | 21 | Real friction, workaround exists |
| minor | 2 | Noticeable but rarely blocking |

## Findings

40 findings, ordered by severity then by rule.

### Serious (17)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `ARIA-001` | 4.1.2 A | resources/js/components/MentionTextarea.tsx:78 | The mention popup and active selection are not programmatically connected to the textarea. | Expose popup state and the active suggestion using an appropriate accessible autocomplete pattern. |
| `AUTH-OTP-001` | 4.1.2 A | resources/js/pages/auth/two-factor-challenge.tsx:80 | Authentication-code inputs have no explicit accessible name. | Provide a persistent label for the OTP controls and associate instructions and errors; also review the setup dialog. |
| `CHART-001` | 1.1.1 A | resources/js/components/charts/AuditScoreTrendChart.tsx:142 | Chart labels identify the chart but do not provide equivalent plotted values and relationships. | Provide an accessible table or equivalent text summary of actual values for each affected chart, including trend and risk charts. |
| `CHART-002` | 1.1.1 A; 2.1.1 A | resources/js/components/charts/DashboardRiskMap.tsx:170 | 3D risk visualizations lack equivalent text data and use pointer-based inspection. | Expose the underlying risk and cluster data in an accessible list or table and provide keyboard-operable alternatives to scene interactions. |
| `CONTRAST-002` | 1.4.3 AA | resources/js/components/notification-bell.tsx:141 | Light-theme notification-count text and background use identical destructive colors. | Use a contrasting destructive foreground and verify all uses in both themes. |
| `FOCUS-001` | 2.4.3 A | resources/js/pages/audits/index.tsx:159 | Controlled dialogs without a registered trigger may fail to return focus to their opener. | Use DialogTrigger or explicitly restore focus to the opener or a logical fallback; verify audit, scan, integration, search and avatar dialogs. |
| `FOCUS-002` | 2.4.7 AA | resources/js/components/ui/command.tsx:27 | The command input removes its outline without its own focus-visible styling. | Provide and verify a clearly visible focus indicator on the input or wrapper in both themes and forced-colors mode. |
| `FORM-ERROR-001` | 1.3.1 A; 3.3.1 A | resources/js/components/input-error.tsx:10 | Validation errors are not programmatically associated with invalid controls. | Assign stable error IDs; expose invalid state and reference each error from its field, including selects and inline errors. |
| `FORM-ERROR-002` | 4.1.3 AA | resources/js/components/input-error.tsx:10 | Dynamically inserted validation errors lack an announcement mechanism. | Announce returned validation errors or focus an appropriate error summary, without relying on visual insertion alone. |
| `KEYBOARD-001` | 2.1.1 A | resources/js/components/MentionTextarea.tsx:99 | Mention suggestion buttons insert a mention on mouse down but cannot be activated equivalently by keyboard. | Implement an accessible autocomplete with arrow-key selection and Enter activation for every suggestion, retaining pointer support. |
| `KEYBOARD-002` | 2.1.1 A | resources/js/pages/content-audit/index.tsx:118 | Content-audit row details are opened only by clicking the table row. | Add a named disclosure button for each row with aria-expanded and an associated details region. |
| `KEYBOARD-003` | 2.1.1 A | resources/js/pages/risk-advisory/index.tsx:126 | Risk-advisory row details are opened only by clicking the table row. | Add a keyboard-operable disclosure button with an exposed expanded state. |
| `KEYBOARD-004` | 2.1.1 A | resources/js/components/RiskPriorityPanel.tsx:286 | Risk-priority sorting and rationale expansion are attached to non-focusable table headers and rows. | Put buttons in sortable headers and rows; expose the active sort and expanded rationale. |
| `KEYBOARD-005` | 2.1.1 A | resources/js/components/notification-bell.tsx:152 | Mark all read is a plain button outside the menu's roving-focus items. | Use a menu item or an appropriate non-menu popup, and verify keyboard access. |
| `NAME-001` | 4.1.2 A | resources/js/components/app-sidebar.tsx:150 | The sidebar dashboard link contains only an SVG logo without an accessible name. | Give the link an accessible name such as Dashboard and mark the logo decorative. |
| `NESTED-001` | 4.1.2 A | resources/js/pages/scans/index.tsx:382 | A property link is nested inside an accordion button trigger. | Move the link outside the accordion trigger while retaining its association with the heading. |
| `NESTED-002` | 4.1.2 A | resources/js/pages/audits/show.tsx:138 | Audit export anchors contain nested native buttons. | Render each export as one styled anchor using the existing Button asChild pattern. |

### Moderate (21)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `ARIA-002` | 4.1.2 A | resources/js/components/appearance-tabs.tsx:29 | The selected appearance is conveyed visually but not programmatically. | Use an existing single-selection control and expose its selected value. |
| `ARIA-003` | 4.1.2 A | resources/js/pages/audits/show.tsx:162 | View-selection controls do not expose which view is selected. | Use the existing Tabs primitive or otherwise expose selection state; apply to governance and scan view selectors. |
| `ARIA-004` | 4.1.2 A | resources/js/components/avatar-uploader.tsx:124 | The keyboard-focusable crop area lacks an exposed name and usage instructions. | Provide a named, described crop control with movement instructions and a programmatic representation of position. |
| `AUTH-REQUIRED-001` | 3.3.2 A | resources/js/pages/auth/forgot-password.tsx:33 | Some authentication forms omit a required cue and native required state on required fields. | Mark required email and password fields and communicate required status in labels or instructions; review forgot, confirm and reset password forms. |
| `CONTRAST-001` | 1.4.3 AA | resources/css/theme.css:81 | Light-theme table-header text has approximately 4.34:1 contrast against its muted background. | Adjust the muted text or background token to reach at least 4.5:1 and verify other uses of the pair. |
| `FOCUS-003` | 2.4.3 A | resources/js/pages/auth/login.tsx:59 | Positive tabindex values disrupt focus order on authentication pages. | Remove positive tabindex values, follow meaningful DOM order and review autofocus; test Tab and Shift+Tab. |
| `FORM-GROUP-001` | 1.3.1 A | resources/js/pages/scans/index.tsx:311 | The Scan mode heading is not programmatically associated with its radio group. | Use a fieldset and legend or an equivalent named group; apply to scheduled scan choices. |
| `FORM-LABEL-001` | 1.3.1 A | resources/js/pages/audits/index.tsx:168 | The Generate Audit property label does not identify its Select trigger. | Set the trigger id to property_id to match the label and move cursor-pointer to className. |
| `FORM-LABEL-002` | 1.3.1 A | resources/js/pages/issues/show.tsx:252 | Several inputs rely on placeholder or nearby text rather than an associated label. | Provide persistent associated labels for the due-date, mention, recovery-code and journey step controls. |
| `FORM-REQUIRED-001` | 3.3.2 A | resources/js/pages/audits/index.tsx:167 | The required Property select has an asterisk but no programmatic required state. | Expose the required state and include a readable required cue in the label or instructions. |
| `HEADING-001` | 1.3.1 A | resources/js/components/ui/card.tsx:23 | CardTitle renders a generic div, leaving dashboard panel titles outside the heading structure. | Allow contextual semantic heading levels for card titles; review dashboard, organization and property cards. |
| `HEADING-002` | 1.3.1 A | resources/js/components/heading.tsx:12 | The shared Heading hard-codes h2 for both team page titles and their subsections. | Support an explicit level; use a page heading for team page titles and subordinate headings for sections. |
| `HEADING-003` | 1.3.1 A | resources/js/pages/issues/show.tsx:165 | The issue detail page jumps from its h1 directly to an h5 for Tags. | Use a field label or the appropriate section heading level according to the intended structure. |
| `LABEL-001` | 3.3.2 A | resources/js/pages/issues/show.tsx:196 | The issue status and assignee selectors lack purpose labels. | Associate visible labels with both selectors or provide clear accessible labels. |
| `NAV-002` | 2.4.6 AA | resources/js/components/global-search.tsx:89 | The global-search button has no visible content below the small-screen breakpoint. | Keep a visible search icon or label at every breakpoint while retaining its accessible name. |
| `POINTER-001` | 2.5.7 AA | resources/js/components/avatar-uploader.tsx:124 | Crop positioning lacks a single-pointer alternative to dragging. | Provide clickable directional controls or equivalent non-drag pointer controls for crop position. |
| `REFLOW-001` | 1.4.10 AA | resources/js/pages/settings/activity-log.tsx:172 | The activity table may cause page-level overflow at narrow widths. | Test at 320 CSS pixels and, if needed, use the existing scrollable Table container or a keyboard-accessible scroll region. |
| `STATUS-001` | 4.1.3 AA | resources/js/pages/settings/profile.tsx:132 | Save confirmations appear dynamically without being exposed as status messages. | Announce success in a persistent polite status region; apply to profile, password and notification preferences. |
| `STATUS-002` | 4.1.3 AA | resources/js/pages/settings/integrations.tsx:160 | Connection-test results appear without a status announcement. | Announce the result in a persistent polite status region and expose failures clearly. |
| `TABLE-001` | 1.3.1 A | resources/js/pages/settings/notification-email-routes.tsx:141 | The email-route table has data rows without column-header cells. | Add descriptive email, label and action column headings, visually hidden if appropriate. |
| `VISUAL-FOCUS-001` | 1.4.11 AA | resources/js/components/ui/input.tsx:10 | The light-theme login focus indicator has insufficient contrast against white surroundings. | Use a darker focus token and verify the rendered indicator against adjacent colors in both themes. |

### Minor (2)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `LANDMARK-001` | n/a | resources/js/components/app-sidebar.tsx:147 | The primary sidebar navigation is not exposed as a navigation landmark. | Wrap the primary navigation groups in a named nav landmark. |
| `NAV-001` | n/a | resources/js/layouts/settings/layout.tsx:69 | The current settings page is indicated by styling alone. | Set aria-current="page" on the active settings link. |

## Remediation priorities

Fix these components first. Each one carries the same defect in several places, so one fix clears every instance.

| Component | Instances | Worst severity | Rules |
|---|---:|---|---|
| MentionTextarea | 2 | serious | `ARIA-001`, `KEYBOARD-001` |
| Form validation | 2 | serious | `FORM-ERROR-001`, `FORM-ERROR-002` |
| Application sidebar | 2 | serious | `LANDMARK-001`, `NAME-001` |
| Avatar cropper | 2 | moderate | `ARIA-004`, `POINTER-001` |
| Authentication forms | 2 | moderate | `AUTH-REQUIRED-001`, `FOCUS-003` |
| Generate Audit dialog | 2 | moderate | `FORM-LABEL-001`, `FORM-REQUIRED-001` |

Then the 17 remaining blocking findings, in this order:

1. `ARIA-001` at resources/js/components/MentionTextarea.tsx:78. Expose popup state and the active suggestion using an appropriate accessible autocomplete pattern.
2. `AUTH-OTP-001` at resources/js/pages/auth/two-factor-challenge.tsx:80. Provide a persistent label for the OTP controls and associate instructions and errors; also review the setup dialog.
3. `CHART-001` at resources/js/components/charts/AuditScoreTrendChart.tsx:142. Provide an accessible table or equivalent text summary of actual values for each affected chart, including trend and risk charts.
4. `CHART-002` at resources/js/components/charts/DashboardRiskMap.tsx:170. Expose the underlying risk and cluster data in an accessible list or table and provide keyboard-operable alternatives to scene interactions.
5. `CONTRAST-002` at resources/js/components/notification-bell.tsx:141. Use a contrasting destructive foreground and verify all uses in both themes.
6. `FOCUS-001` at resources/js/pages/audits/index.tsx:159. Use DialogTrigger or explicitly restore focus to the opener or a logical fallback; verify audit, scan, integration, search and avatar dialogs.
7. `FOCUS-002` at resources/js/components/ui/command.tsx:27. Provide and verify a clearly visible focus indicator on the input or wrapper in both themes and forced-colors mode.
8. `FORM-ERROR-001` at resources/js/components/input-error.tsx:10. Assign stable error IDs; expose invalid state and reference each error from its field, including selects and inline errors.
9. `FORM-ERROR-002` at resources/js/components/input-error.tsx:10. Announce returned validation errors or focus an appropriate error summary, without relying on visual insertion alone.
10. `KEYBOARD-001` at resources/js/components/MentionTextarea.tsx:99. Implement an accessible autocomplete with arrow-key selection and Enter activation for every suggestion, retaining pointer support.
11. `KEYBOARD-002` at resources/js/pages/content-audit/index.tsx:118. Add a named disclosure button for each row with aria-expanded and an associated details region.
12. `KEYBOARD-003` at resources/js/pages/risk-advisory/index.tsx:126. Add a keyboard-operable disclosure button with an exposed expanded state.
13. `KEYBOARD-004` at resources/js/components/RiskPriorityPanel.tsx:286. Put buttons in sortable headers and rows; expose the active sort and expanded rationale.
14. `KEYBOARD-005` at resources/js/components/notification-bell.tsx:152. Use a menu item or an appropriate non-menu popup, and verify keyboard access.
15. `NAME-001` at resources/js/components/app-sidebar.tsx:150. Give the link an accessible name such as Dashboard and mark the logo decorative.
16. `NESTED-001` at resources/js/pages/scans/index.tsx:382. Move the link outside the accordion trigger while retaining its association with the heading.
17. `NESTED-002` at resources/js/pages/audits/show.tsx:138. Render each export as one styled anchor using the existing Button asChild pattern.

The remaining 23 moderate and minor findings can follow in normal work.

## What passed

10 checks ran and found nothing.

- ActivityTimeline suppresses its insertion slide animation when reduced motion is requested.
- Forgot password: axe-core WCAG 2.2 A and AA tagged scan reported 0 violations and 17 passing rules.
- Login and forgot-password each rendered one descriptive H1.
- Login and forgot-password rendered at 320 CSS pixels without document-level horizontal overflow.
- Login: axe-core WCAG 2.2 A and AA tagged scan reported 0 violations and 25 passing rules.
- Radix Dialog supplies focus containment, cmdk supplies arrow-key selection, and the cropper supports keyboard arrows.
- The dark-theme muted text and muted background token pair measures approximately 5.83:1.
- The document template sets a locale-derived html lang and an Inertia-managed title.
- The existing Table primitive provides an overflow-x-auto container.
- The sidebar layout provides a skip link targeting its main landmark.

## Needs a human

Items a skill could not decide, or could not check automatically.

- **runtime-browser-checks**: The HTTPS local URL failed in the browser with ERR_SSL_KEY_USAGE_INCOMPATIBLE. Tests used the same local host over HTTP instead.
- **runtime-browser-checks**: The isolated test browser had no authenticated session; dashboard, properties, issues and settings redirected to login. Authenticated pages and their dynamic states were not runtime tested.
- **runtime-browser-checks**: Automated results are limited to the rules, pages and states tested and are not a WCAG conformance determination.
- **runtime-browser-checks**: The dedicated accessibility scanner lacked Playwright, so runtime tests used the existing crawler Playwright installation and local axe-core package.
- **runtime-browser-checks**: Manual screen-reader, 200 percent zoom, altered text-spacing, forced-colors, mobile touch, all dynamic states and authenticated page checks remain outstanding.
- **runtime-browser-checks**: Remediation plan, phase 1: fix shared keyboard blockers, accessible names, form errors and missing chart data alternatives; verify each affected workflow by keyboard and screen reader.
- **runtime-browser-checks**: Remediation plan, phase 2: define a context-aware page and section heading hierarchy, repair shared landmark and table semantics, and validate complete rendered outlines.
- **runtime-browser-checks**: Remediation plan, phase 3: correct contrast and focus tokens in light and dark themes, then verify 320 CSS pixel reflow, 200 percent zoom, text spacing and reduced motion.
- **runtime-browser-checks**: Remediation plan, phase 4: add automated axe and interaction regression tests for representative authenticated and unauthenticated states, followed by NVDA and VoiceOver testing and a full authenticated re-audit.
- **runtime-browser-checks**: The generated score is a heuristic based on findings and sampled checks, not a WCAG conformance score or a substitute for complete coverage.
- **source-review**: Source findings are from a pattern survey and targeted reviews, not exhaustive manual inspection of every component, state and dependency.
- **source-review**: All 57 page files were surveyed for headings and form patterns; all 13 chart files were surveyed. Heading structure must be confirmed in rendered page and state combinations.
- **source-review**: Table review sampled the cited pages after identifying 29 table-bearing files; remaining tables need semantic and viewport checks.
- **source-review**: Source-based color ratios require confirmation against actual computed styles in each theme and state; the login focus token was observed at runtime.
- **source-review**: The authentication code, dialog focus, dynamic updates, cropper, visualizations and other authenticated interactions require browser and assistive-technology confirmation.
- **source-review**: The welcome page and remaining motion effects require reduced-motion review; source inspection alone does not establish a WCAG 2.2 AA failure.

## Next steps

1. Fix the 17 blocking findings above, starting with any repeated component.
2. Re-run this audit and check the delta section for regressions.
3. Wire the scan into continuous integration so the next regression is caught before review.

Automated checks find a minority of accessibility barriers. A passing score is a floor, not a guarantee.

## Findings data

The merged findings, embedded so the next run can compute a delta without parsing this document.

```json a11y-findings
{
  "skills": [
    "runtime-browser-checks",
    "source-review"
  ],
  "scope": [
    "29 table-bearing files enumerated; selected tables reviewed in detail",
    "320 CSS pixel viewport and login keyboard traversal",
    "57 React page files surveyed for headings and form patterns; targeted component and interaction review",
    "Rendered login and forgot-password pages",
    "Shared layouts, UI components, chart components, Blade document template and CSS themes"
  ],
  "findings": [
    {
      "rule": "ARIA-001",
      "wcag": "4.1.2 A",
      "severity": "serious",
      "location": "resources/js/components/MentionTextarea.tsx:78",
      "summary": "The mention popup and active selection are not programmatically connected to the textarea.",
      "fix": "Expose popup state and the active suggestion using an appropriate accessible autocomplete pattern.",
      "component": "MentionTextarea",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "AUTH-OTP-001",
      "wcag": "4.1.2 A",
      "severity": "serious",
      "location": "resources/js/pages/auth/two-factor-challenge.tsx:80",
      "summary": "Authentication-code inputs have no explicit accessible name.",
      "fix": "Provide a persistent label for the OTP controls and associate instructions and errors; also review the setup dialog.",
      "component": "Authentication code input",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "CHART-001",
      "wcag": "1.1.1 A",
      "severity": "serious",
      "location": "resources/js/components/charts/AuditScoreTrendChart.tsx:142",
      "summary": "Chart labels identify the chart but do not provide equivalent plotted values and relationships.",
      "fix": "Provide an accessible table or equivalent text summary of actual values for each affected chart, including trend and risk charts.",
      "evidence": "AuditScoreTrendChart and TopAtRiskPropertiesBarChart expose chart names but no equivalent list of plotted values.",
      "component": "Chart visualizations",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "CHART-002",
      "wcag": "1.1.1 A; 2.1.1 A",
      "severity": "serious",
      "location": "resources/js/components/charts/DashboardRiskMap.tsx:170",
      "summary": "3D risk visualizations lack equivalent text data and use pointer-based inspection.",
      "fix": "Expose the underlying risk and cluster data in an accessible list or table and provide keyboard-operable alternatives to scene interactions.",
      "evidence": "Canvas scenes in DashboardRiskMap, DashboardRiskGlobe, IssueClusterMap, PriorityRiskMap and TopAtRiskProperties use pointer handlers.",
      "component": "3D risk visualizations",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "CONTRAST-002",
      "wcag": "1.4.3 AA",
      "severity": "serious",
      "location": "resources/js/components/notification-bell.tsx:141",
      "summary": "Light-theme notification-count text and background use identical destructive colors.",
      "fix": "Use a contrasting destructive foreground and verify all uses in both themes.",
      "evidence": "The light destructive and destructive-foreground tokens both use oklch(0.577 0.245 27.325), yielding 1:1.",
      "component": "Notification badge",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "FOCUS-001",
      "wcag": "2.4.3 A",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/js/pages/audits/index.tsx:159",
      "summary": "Controlled dialogs without a registered trigger may fail to return focus to their opener.",
      "fix": "Use DialogTrigger or explicitly restore focus to the opener or a logical fallback; verify audit, scan, integration, search and avatar dialogs.",
      "component": "Controlled dialogs",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "FOCUS-002",
      "wcag": "2.4.7 AA",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/js/components/ui/command.tsx:27",
      "summary": "The command input removes its outline without its own focus-visible styling.",
      "fix": "Provide and verify a clearly visible focus indicator on the input or wrapper in both themes and forced-colors mode.",
      "component": "Command input",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "FORM-ERROR-001",
      "wcag": "1.3.1 A; 3.3.1 A",
      "severity": "serious",
      "location": "resources/js/components/input-error.tsx:10",
      "summary": "Validation errors are not programmatically associated with invalid controls.",
      "fix": "Assign stable error IDs; expose invalid state and reference each error from its field, including selects and inline errors.",
      "evidence": "InputError renders a paragraph without an id; login and property form inputs do not reference the corresponding errors.",
      "component": "Form validation",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "FORM-ERROR-002",
      "wcag": "4.1.3 AA",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/js/components/input-error.tsx:10",
      "summary": "Dynamically inserted validation errors lack an announcement mechanism.",
      "fix": "Announce returned validation errors or focus an appropriate error summary, without relying on visual insertion alone.",
      "component": "Form validation",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "KEYBOARD-001",
      "wcag": "2.1.1 A",
      "severity": "serious",
      "location": "resources/js/components/MentionTextarea.tsx:99",
      "summary": "Mention suggestion buttons insert a mention on mouse down but cannot be activated equivalently by keyboard.",
      "fix": "Implement an accessible autocomplete with arrow-key selection and Enter activation for every suggestion, retaining pointer support.",
      "component": "MentionTextarea",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "KEYBOARD-002",
      "wcag": "2.1.1 A",
      "severity": "serious",
      "location": "resources/js/pages/content-audit/index.tsx:118",
      "summary": "Content-audit row details are opened only by clicking the table row.",
      "fix": "Add a named disclosure button for each row with aria-expanded and an associated details region.",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "KEYBOARD-003",
      "wcag": "2.1.1 A",
      "severity": "serious",
      "location": "resources/js/pages/risk-advisory/index.tsx:126",
      "summary": "Risk-advisory row details are opened only by clicking the table row.",
      "fix": "Add a keyboard-operable disclosure button with an exposed expanded state.",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "KEYBOARD-004",
      "wcag": "2.1.1 A",
      "severity": "serious",
      "location": "resources/js/components/RiskPriorityPanel.tsx:286",
      "summary": "Risk-priority sorting and rationale expansion are attached to non-focusable table headers and rows.",
      "fix": "Put buttons in sortable headers and rows; expose the active sort and expanded rationale.",
      "component": "RiskPriorityPanel",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "KEYBOARD-005",
      "wcag": "2.1.1 A",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/js/components/notification-bell.tsx:152",
      "summary": "Mark all read is a plain button outside the menu's roving-focus items.",
      "fix": "Use a menu item or an appropriate non-menu popup, and verify keyboard access.",
      "evidence": "The reviewed Radix menu implementation prevents Tab inside the menu and arrow navigation traverses registered items.",
      "component": "Notification menu",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "NAME-001",
      "wcag": "4.1.2 A",
      "severity": "serious",
      "location": "resources/js/components/app-sidebar.tsx:150",
      "summary": "The sidebar dashboard link contains only an SVG logo without an accessible name.",
      "fix": "Give the link an accessible name such as Dashboard and mark the logo decorative.",
      "evidence": "The link wraps AppLogo, whose SVG has no accessible title or text.",
      "component": "Application sidebar",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "NESTED-001",
      "wcag": "4.1.2 A",
      "severity": "serious",
      "location": "resources/js/pages/scans/index.tsx:382",
      "summary": "A property link is nested inside an accordion button trigger.",
      "fix": "Move the link outside the accordion trigger while retaining its association with the heading.",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "NESTED-002",
      "wcag": "4.1.2 A",
      "severity": "serious",
      "location": "resources/js/pages/audits/show.tsx:138",
      "summary": "Audit export anchors contain nested native buttons.",
      "fix": "Render each export as one styled anchor using the existing Button asChild pattern.",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "ARIA-002",
      "wcag": "4.1.2 A",
      "severity": "moderate",
      "location": "resources/js/components/appearance-tabs.tsx:29",
      "summary": "The selected appearance is conveyed visually but not programmatically.",
      "fix": "Use an existing single-selection control and expose its selected value.",
      "component": "Appearance selector",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "ARIA-003",
      "wcag": "4.1.2 A",
      "severity": "moderate",
      "location": "resources/js/pages/audits/show.tsx:162",
      "summary": "View-selection controls do not expose which view is selected.",
      "fix": "Use the existing Tabs primitive or otherwise expose selection state; apply to governance and scan view selectors.",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "ARIA-004",
      "wcag": "4.1.2 A",
      "severity": "moderate",
      "location": "resources/js/components/avatar-uploader.tsx:124",
      "summary": "The keyboard-focusable crop area lacks an exposed name and usage instructions.",
      "fix": "Provide a named, described crop control with movement instructions and a programmatic representation of position.",
      "component": "Avatar cropper",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "AUTH-REQUIRED-001",
      "wcag": "3.3.2 A",
      "severity": "moderate",
      "location": "resources/js/pages/auth/forgot-password.tsx:33",
      "summary": "Some authentication forms omit a required cue and native required state on required fields.",
      "fix": "Mark required email and password fields and communicate required status in labels or instructions; review forgot, confirm and reset password forms.",
      "component": "Authentication forms",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "CONTRAST-001",
      "wcag": "1.4.3 AA",
      "severity": "moderate",
      "location": "resources/css/theme.css:81",
      "summary": "Light-theme table-header text has approximately 4.34:1 contrast against its muted background.",
      "fix": "Adjust the muted text or background token to reach at least 4.5:1 and verify other uses of the pair.",
      "evidence": "Authored neutral OKLCH tokens 0.556 and 0.97 yield approximately 4.34:1.",
      "component": "Data table headers",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "FOCUS-003",
      "wcag": "2.4.3 A",
      "severity": "moderate",
      "location": "resources/js/pages/auth/login.tsx:59",
      "summary": "Positive tabindex values disrupt focus order on authentication pages.",
      "fix": "Remove positive tabindex values, follow meaningful DOM order and review autofocus; test Tab and Shift+Tab.",
      "evidence": "On login the Forgot password link follows submit in keyboard order despite appearing before it in the DOM; registration and invitation forms use the same pattern.",
      "component": "Authentication forms",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "FORM-GROUP-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/js/pages/scans/index.tsx:311",
      "summary": "The Scan mode heading is not programmatically associated with its radio group.",
      "fix": "Use a fieldset and legend or an equivalent named group; apply to scheduled scan choices.",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "FORM-LABEL-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/js/pages/audits/index.tsx:168",
      "summary": "The Generate Audit property label does not identify its Select trigger.",
      "fix": "Set the trigger id to property_id to match the label and move cursor-pointer to className.",
      "evidence": "The label targets property_id but the trigger id is property_id cursor-pointer.",
      "component": "Generate Audit dialog",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "FORM-LABEL-002",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/js/pages/issues/show.tsx:252",
      "summary": "Several inputs rely on placeholder or nearby text rather than an associated label.",
      "fix": "Provide persistent associated labels for the due-date, mention, recovery-code and journey step controls.",
      "component": "Standalone input controls",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "FORM-REQUIRED-001",
      "wcag": "3.3.2 A",
      "severity": "moderate",
      "location": "resources/js/pages/audits/index.tsx:167",
      "summary": "The required Property select has an asterisk but no programmatic required state.",
      "fix": "Expose the required state and include a readable required cue in the label or instructions.",
      "component": "Generate Audit dialog",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "HEADING-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/js/components/ui/card.tsx:23",
      "summary": "CardTitle renders a generic div, leaving dashboard panel titles outside the heading structure.",
      "fix": "Allow contextual semantic heading levels for card titles; review dashboard, organization and property cards.",
      "evidence": "Dashboard cards use CardTitle for Issues by Severity and Scan Activity.",
      "component": "CardTitle",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "HEADING-002",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/js/components/heading.tsx:12",
      "summary": "The shared Heading hard-codes h2 for both team page titles and their subsections.",
      "fix": "Support an explicit level; use a page heading for team page titles and subordinate headings for sections.",
      "evidence": "Team create has no other page heading; team edit uses Heading for the page title and section titles.",
      "component": "Heading",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "HEADING-003",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/js/pages/issues/show.tsx:165",
      "summary": "The issue detail page jumps from its h1 directly to an h5 for Tags.",
      "fix": "Use a field label or the appropriate section heading level according to the intended structure.",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "LABEL-001",
      "wcag": "3.3.2 A",
      "severity": "moderate",
      "location": "resources/js/pages/issues/show.tsx:196",
      "summary": "The issue status and assignee selectors lack purpose labels.",
      "fix": "Associate visible labels with both selectors or provide clear accessible labels.",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "NAV-002",
      "wcag": "2.4.6 AA",
      "severity": "moderate",
      "location": "resources/js/components/global-search.tsx:89",
      "summary": "The global-search button has no visible content below the small-screen breakpoint.",
      "fix": "Keep a visible search icon or label at every breakpoint while retaining its accessible name.",
      "component": "Global search",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "POINTER-001",
      "wcag": "2.5.7 AA",
      "severity": "moderate",
      "location": "resources/js/components/avatar-uploader.tsx:124",
      "summary": "Crop positioning lacks a single-pointer alternative to dragging.",
      "fix": "Provide clickable directional controls or equivalent non-drag pointer controls for crop position.",
      "component": "Avatar cropper",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "REFLOW-001",
      "wcag": "1.4.10 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/js/pages/settings/activity-log.tsx:172",
      "summary": "The activity table may cause page-level overflow at narrow widths.",
      "fix": "Test at 320 CSS pixels and, if needed, use the existing scrollable Table container or a keyboard-accessible scroll region.",
      "evidence": "A five-column table lacks a scroll wrapper and includes a non-wrapping date cell.",
      "component": "Activity log table",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "STATUS-001",
      "wcag": "4.1.3 AA",
      "severity": "moderate",
      "location": "resources/js/pages/settings/profile.tsx:132",
      "summary": "Save confirmations appear dynamically without being exposed as status messages.",
      "fix": "Announce success in a persistent polite status region; apply to profile, password and notification preferences.",
      "component": "Settings feedback",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "STATUS-002",
      "wcag": "4.1.3 AA",
      "severity": "moderate",
      "location": "resources/js/pages/settings/integrations.tsx:160",
      "summary": "Connection-test results appear without a status announcement.",
      "fix": "Announce the result in a persistent polite status region and expose failures clearly.",
      "component": "Integration test feedback",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "TABLE-001",
      "wcag": "1.3.1 A",
      "severity": "moderate",
      "location": "resources/js/pages/settings/notification-email-routes.tsx:141",
      "summary": "The email-route table has data rows without column-header cells.",
      "fix": "Add descriptive email, label and action column headings, visually hidden if appropriate.",
      "component": "Email route table",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "VISUAL-FOCUS-001",
      "wcag": "1.4.11 AA",
      "severity": "moderate",
      "location": "resources/js/components/ui/input.tsx:10",
      "summary": "The light-theme login focus indicator has insufficient contrast against white surroundings.",
      "fix": "Use a darker focus token and verify the rendered indicator against adjacent colors in both themes.",
      "evidence": "Runtime focus used a 50%-opacity ring from oklch(0.87 0 0); the solid token measures approximately 1.48:1 against white.",
      "component": "Shared focus styling",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "LANDMARK-001",
      "wcag": "n/a",
      "severity": "minor",
      "location": "resources/js/components/app-sidebar.tsx:147",
      "summary": "The primary sidebar navigation is not exposed as a navigation landmark.",
      "fix": "Wrap the primary navigation groups in a named nav landmark.",
      "component": "Application sidebar",
      "foundBy": [
        "source-review"
      ]
    },
    {
      "rule": "NAV-001",
      "wcag": "n/a",
      "severity": "minor",
      "location": "resources/js/layouts/settings/layout.tsx:69",
      "summary": "The current settings page is indicated by styling alone.",
      "fix": "Set aria-current=\"page\" on the active settings link.",
      "foundBy": [
        "source-review"
      ]
    }
  ],
  "passed": [
    "ActivityTimeline suppresses its insertion slide animation when reduced motion is requested.",
    "Forgot password: axe-core WCAG 2.2 A and AA tagged scan reported 0 violations and 17 passing rules.",
    "Login and forgot-password each rendered one descriptive H1.",
    "Login and forgot-password rendered at 320 CSS pixels without document-level horizontal overflow.",
    "Login: axe-core WCAG 2.2 A and AA tagged scan reported 0 violations and 25 passing rules.",
    "Radix Dialog supplies focus containment, cmdk supplies arrow-key selection, and the cropper supports keyboard arrows.",
    "The dark-theme muted text and muted background token pair measures approximately 5.83:1.",
    "The document template sets a locale-derived html lang and an Inertia-managed title.",
    "The existing Table primitive provides an overflow-x-auto container.",
    "The sidebar layout provides a skip link targeting its main landmark."
  ],
  "notes": [
    {
      "skill": "runtime-browser-checks",
      "note": "The HTTPS local URL failed in the browser with ERR_SSL_KEY_USAGE_INCOMPATIBLE. Tests used the same local host over HTTP instead."
    },
    {
      "skill": "runtime-browser-checks",
      "note": "The isolated test browser had no authenticated session; dashboard, properties, issues and settings redirected to login. Authenticated pages and their dynamic states were not runtime tested."
    },
    {
      "skill": "runtime-browser-checks",
      "note": "Automated results are limited to the rules, pages and states tested and are not a WCAG conformance determination."
    },
    {
      "skill": "runtime-browser-checks",
      "note": "The dedicated accessibility scanner lacked Playwright, so runtime tests used the existing crawler Playwright installation and local axe-core package."
    },
    {
      "skill": "runtime-browser-checks",
      "note": "Manual screen-reader, 200 percent zoom, altered text-spacing, forced-colors, mobile touch, all dynamic states and authenticated page checks remain outstanding."
    },
    {
      "skill": "runtime-browser-checks",
      "note": "Remediation plan, phase 1: fix shared keyboard blockers, accessible names, form errors and missing chart data alternatives; verify each affected workflow by keyboard and screen reader."
    },
    {
      "skill": "runtime-browser-checks",
      "note": "Remediation plan, phase 2: define a context-aware page and section heading hierarchy, repair shared landmark and table semantics, and validate complete rendered outlines."
    },
    {
      "skill": "runtime-browser-checks",
      "note": "Remediation plan, phase 3: correct contrast and focus tokens in light and dark themes, then verify 320 CSS pixel reflow, 200 percent zoom, text spacing and reduced motion."
    },
    {
      "skill": "runtime-browser-checks",
      "note": "Remediation plan, phase 4: add automated axe and interaction regression tests for representative authenticated and unauthenticated states, followed by NVDA and VoiceOver testing and a full authenticated re-audit."
    },
    {
      "skill": "runtime-browser-checks",
      "note": "The generated score is a heuristic based on findings and sampled checks, not a WCAG conformance score or a substitute for complete coverage."
    },
    {
      "skill": "source-review",
      "note": "Source findings are from a pattern survey and targeted reviews, not exhaustive manual inspection of every component, state and dependency."
    },
    {
      "skill": "source-review",
      "note": "All 57 page files were surveyed for headings and form patterns; all 13 chart files were surveyed. Heading structure must be confirmed in rendered page and state combinations."
    },
    {
      "skill": "source-review",
      "note": "Table review sampled the cited pages after identifying 29 table-bearing files; remaining tables need semantic and viewport checks."
    },
    {
      "skill": "source-review",
      "note": "Source-based color ratios require confirmation against actual computed styles in each theme and state; the login focus token was observed at runtime."
    },
    {
      "skill": "source-review",
      "note": "The authentication code, dialog focus, dynamic updates, cropper, visualizations and other authenticated interactions require browser and assistive-technology confirmation."
    },
    {
      "skill": "source-review",
      "note": "The welcome page and remaining motion effects require reduced-motion review; source inspection alone does not establish a WCAG 2.2 AA failure."
    }
  ],
  "counts": {
    "critical": 0,
    "serious": 17,
    "moderate": 21,
    "minor": 2
  },
  "components": [
    {
      "component": "MentionTextarea",
      "count": 2,
      "worst": "serious",
      "rules": [
        "ARIA-001",
        "KEYBOARD-001"
      ]
    },
    {
      "component": "Form validation",
      "count": 2,
      "worst": "serious",
      "rules": [
        "FORM-ERROR-001",
        "FORM-ERROR-002"
      ]
    },
    {
      "component": "Application sidebar",
      "count": 2,
      "worst": "serious",
      "rules": [
        "LANDMARK-001",
        "NAME-001"
      ]
    },
    {
      "component": "Avatar cropper",
      "count": 2,
      "worst": "moderate",
      "rules": [
        "ARIA-004",
        "POINTER-001"
      ]
    },
    {
      "component": "Authentication forms",
      "count": 2,
      "worst": "moderate",
      "rules": [
        "AUTH-REQUIRED-001",
        "FOCUS-003"
      ]
    },
    {
      "component": "Generate Audit dialog",
      "count": 2,
      "worst": "moderate",
      "rules": [
        "FORM-LABEL-001",
        "FORM-REQUIRED-001"
      ]
    }
  ],
  "score": 51,
  "grade": "F",
  "penalty": 121.8,
  "checks": 50,
  "generated": "2026-11-22",
  "template": "web"
}
```
