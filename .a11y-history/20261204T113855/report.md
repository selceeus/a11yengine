# Web Accessibility Audit

An audit of web content, run on 2026-12-04. Read the executive summary for the verdict, the priorities section for what to do first, and the findings tables for detail.

## Metadata

What was audited, with what, and under which settings.

| Field | Value |
|---|---|
| Date | 2026-12-04 |
| Scope | 2 items |
| Skills run | alt-text-headings, aria-specialist, contrast-master, forms-specialist, keyboard-navigator, live-region-controller |
| Tooling | node v24.17.0, a11y-mcp-server 7.1.0 |
| Scan configuration | defaults, no config file found |
| Checks counted | 24 |

Audited:

- `resources/js/components/properties/authentication-settings.tsx`
- `resources/js/pages/properties/edit.tsx`

## Executive summary

Fail. Critical or serious findings must be fixed before this ships.

The headline numbers for this run.

| Measure | Value |
|---|---|
| Score | 68 out of 100 |
| Grade | D |
| Findings | 16 |
| Blocking (critical plus serious) | 4 |
| Verdict | Fail |

## Severity breakdown

Counts by severity, highest impact first.

| Severity | Count | What it means |
|---|---:|---|
| critical | 0 | Blocks a person from completing the task |
| serious | 4 | Major barrier with a difficult workaround |
| moderate | 12 | Real friction, workaround exists |
| minor | 0 | Noticeable but rarely blocking |

## Findings

16 findings, ordered by severity then by rule.

### Serious (4)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `CONTRAST-001` | 1.4.3 AA | resources/js/components/properties/authentication-settings.tsx:172 | Muted helper and status text is too low-contrast in the light theme, making instructions harder to read. | Darken the light-theme --muted-foreground token so text reaches at least 4.5:1 on both --card and --background; for example, #6f6f6f. Keep the dark-theme token only if it passes on its backgrounds. |
| `FOCUS-001` | 1.4.11 AA | resources/js/components/properties/authentication-settings.tsx:459 | The translucent focus ring on borderless buttons falls below the required contrast against light-theme surfaces. | Use a focus ring with at least 3:1 contrast against adjacent surfaces in both themes, such as an opaque ring or a contrasting double ring. |
| `FORM-ERROR-ASSOCIATION` | 3.3.1 A | resources/js/pages/properties/edit.tsx:83 | Property name, base URL, and industry errors are rendered beside their controls but are not programmatically associated, so screen readers may not identify which field has an error. | Give each InputError a stable id, set the corresponding control's aria-describedby to that id when an error exists, and set aria-invalid from the error state. |
| `NON-TEXT-CONTRAST-001` | 1.4.11 AA | resources/js/components/properties/authentication-settings.tsx:215 | Input, select, and checkbox boundaries do not contrast enough with their surrounding surfaces to identify the controls. | Adjust the light- and dark-theme --input token, or the controls’ border styles, so each necessary control boundary reaches at least 3:1 against its adjacent surface. |

### Moderate (12)

Each row names the rule, the criterion it fails, where it is, and what to change.

| Rule | WCAG | Location | Problem | Fix |
|---|---|---|---|---|
| `ARIA-ERROR-ASSOCIATION` | 3.3.1 A | resources/js/pages/properties/edit.tsx:82-110 | Validation messages for the property name, base URL, and industry are not programmatically associated with their controls, so screen-reader users may not know which field has an error. | Give each InputError a unique id and set its control's aria-invalid={Boolean(error)} and aria-describedby={error ? 'matching-error-id' : undefined}; for Industry, apply these attributes to SelectTrigger. |
| `FORM-PASSWORD-AUTOCOMPLETE` | 1.3.5 AA | resources/js/components/properties/authentication-settings.tsx:273 | The target-site login password is marked as a new password, which can prevent password managers from recognizing it as an existing login credential. | Set autoComplete="current-password" for this existing target-site login credential. |
| `FORM-REQUIRED-CHECKBOX` | 3.3.2 A | resources/js/components/properties/authentication-settings.tsx:439 | The read-only account confirmation has an error slot but no required attribute or visible required cue, so users can submit without knowing confirmation is mandatory. | If this acknowledgment is mandatory, add required to the native checkbox and visibly identify it as required; retain the linked error message for any server-side validation. |
| `FORM-REQUIRED-CUES` | 3.3.2 A | resources/js/components/properties/authentication-settings.tsx:213 | Required authentication fields have no visible required cue or instruction, so sighted users may not know which fields must be completed. | Add a visible required-fields explanation and mark required labels (including fields that become required for the selected authentication method). Keep the native required attributes; mark decorative asterisks aria-hidden="true". |
| `KEYBOARD-FOCUS-001` | 2.4.3 A | resources/js/pages/properties/edit.tsx:83 | Autofocus sends initial focus to the property-name field, bypassing the page heading and settings tabs. | Remove autoFocus or manage focus deliberately on navigation so users enter the page at its main heading or content while retaining the natural tab order. |
| `KEYBOARD-FOCUS-002` | 2.4.3 A | resources/js/components/properties/authentication-settings.tsx:473 | Cancel editing removes the focused button without moving focus, leaving keyboard users without a reliable place in the form. | After resetting the editor, move focus to a stable element such as the profile-name field or editor heading; apply equivalent focus handling when deletion removes the focused control. |
| `LIVE-REGION-001` | 4.1.3 AA | resources/js/components/properties/authentication-settings.tsx:455-456 | Test result regions are mounted only when their messages exist, so screen readers may miss the success or failure announcement. | Keep empty status and error regions mounted before the test starts, then update their text when it completes; clear them when starting another test. |
| `LIVE-REGION-002` | 4.1.3 AA | resources/js/components/properties/authentication-settings.tsx:130-145 | The asynchronous login test has no announced in-progress state, leaving users without feedback while the test and page scan run. | Set a testing state when the request starts and announce a brief message through a persistent polite status region; clear it when success or failure is announced. |
| `LIVE-REGION-003` | 4.1.3 AA | resources/js/components/properties/authentication-settings.tsx:109-120 | Saving an authentication profile resets the form without announcing that the save succeeded. | After a successful save, update a persistent polite status region with a short confirmation such as “Authentication profile saved.” |
| `LIVE-REGION-004` | 4.1.3 AA | resources/js/components/properties/authentication-settings.tsx:148-159 | Deleting a profile removes it and resets the form without announcing the outcome to screen-reader users. | On successful deletion, announce “Authentication profile deleted” through a persistent polite status region and move focus to an appropriate remaining profile control or heading. |
| `LIVE-REGION-005` | 4.1.3 AA | resources/js/pages/properties/edit.tsx:79-90 | Property validation errors appear without focus management or a form-level announcement, so users may not learn that submission failed. | On validation failure, focus an error summary or the first invalid field and announce the failure; associate each field error with its input. |
| `LIVE-REGION-006` | 4.1.3 AA | resources/js/pages/properties/edit.tsx:134-137 | The property save button shows a temporary saving label but no completion message is announced after the asynchronous save. | Update a persistent polite status region when saving starts and announce the result when the request completes. |

## Remediation priorities

Then the 4 remaining blocking findings, in this order:

1. `CONTRAST-001` at resources/js/components/properties/authentication-settings.tsx:172. Darken the light-theme --muted-foreground token so text reaches at least 4.5:1 on both --card and --background; for example, #6f6f6f. Keep the dark-theme token only if it passes on its backgrounds.
2. `FOCUS-001` at resources/js/components/properties/authentication-settings.tsx:459. Use a focus ring with at least 3:1 contrast against adjacent surfaces in both themes, such as an opaque ring or a contrasting double ring.
3. `FORM-ERROR-ASSOCIATION` at resources/js/pages/properties/edit.tsx:83. Give each InputError a stable id, set the corresponding control's aria-describedby to that id when an error exists, and set aria-invalid from the error state.
4. `NON-TEXT-CONTRAST-001` at resources/js/components/properties/authentication-settings.tsx:215. Adjust the light- and dark-theme --input token, or the controls’ border styles, so each necessary control boundary reaches at least 3:1 against its adjacent surface.

The remaining 12 moderate and minor findings can follow in normal work.

## What passed

8 checks ran and found nothing.

- Authentication field errors generally set aria-invalid and link the error text with aria-describedby.
- Authentication settings controls have accessible names and use aria-invalid/aria-describedby for their validation messages.
- Authentication text fields and textareas have visible labels associated with their controls.
- Heading hierarchy: one page H1; nested H2 and H3 headings do not skip levels.
- No images, SVGs, or icon-font elements requiring text alternatives appear in the scoped files.
- The authentication form focuses the first invalid field after server validation errors.
- The page sets a descriptive title through Inertia Head.
- The tab triggers have visible names; the Radix tabs primitives provide tab roles and state relationships.

## Needs a human

Items a skill could not decide, or could not check automatically.

- **alt-text-headings**: Neither scoped file declares a page-level main landmark; landmark coverage depends on the shared AppLayout, which was outside scope.
- **contrast-master**: Theme colors were assessed from the CSS tokens; no rendered browser contrast scan was run.
- **forms-specialist**: Static source review only; browser and assistive-technology behavior was not tested.
- **keyboard-navigator**: Static source review; runtime keyboard scanning was not performed.

## Next steps

1. Fix the 4 blocking findings above, starting with any repeated component.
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
    "live-region-controller"
  ],
  "scope": [
    "resources/js/components/properties/authentication-settings.tsx",
    "resources/js/pages/properties/edit.tsx"
  ],
  "findings": [
    {
      "rule": "CONTRAST-001",
      "wcag": "1.4.3 AA",
      "severity": "serious",
      "location": "resources/js/components/properties/authentication-settings.tsx:172",
      "summary": "Muted helper and status text is too low-contrast in the light theme, making instructions harder to read.",
      "fix": "Darken the light-theme --muted-foreground token so text reaches at least 4.5:1 on both --card and --background; for example, #6f6f6f. Keep the dark-theme token only if it passes on its backgrounds.",
      "evidence": "Light --muted-foreground oklch(0.54 0 0) ≈ #818181: 3.9:1 on white cards and 3.51:1 on #F3F3F3; 4.5:1 required. Repeats at helper text such as lines 185, 264, and 449.",
      "component": "AuthenticationSettings helper and status text",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "FOCUS-001",
      "wcag": "1.4.11 AA",
      "severity": "serious",
      "confidence": "medium",
      "location": "resources/js/components/properties/authentication-settings.tsx:459",
      "summary": "The translucent focus ring on borderless buttons falls below the required contrast against light-theme surfaces.",
      "fix": "Use a focus ring with at least 3:1 contrast against adjacent surfaces in both themes, such as an opaque ring or a contrasting double ring.",
      "evidence": "The shared Button style uses focus-visible:ring-ring/50. In the light theme, the 50%-opacity ring over #F3F3F3 is approximately #929292, measuring 2.8:1; 3:1 required.",
      "component": "AuthenticationSettings buttons",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "FORM-ERROR-ASSOCIATION",
      "wcag": "3.3.1 A",
      "severity": "serious",
      "confidence": "high",
      "location": "resources/js/pages/properties/edit.tsx:83",
      "summary": "Property name, base URL, and industry errors are rendered beside their controls but are not programmatically associated, so screen readers may not identify which field has an error.",
      "fix": "Give each InputError a stable id, set the corresponding control's aria-describedby to that id when an error exists, and set aria-invalid from the error state.",
      "evidence": "The name, base_url, and industry controls render InputError messages without aria-invalid or aria-describedby.",
      "foundBy": [
        "forms-specialist"
      ]
    },
    {
      "rule": "NON-TEXT-CONTRAST-001",
      "wcag": "1.4.11 AA",
      "severity": "serious",
      "location": "resources/js/components/properties/authentication-settings.tsx:215",
      "summary": "Input, select, and checkbox boundaries do not contrast enough with their surrounding surfaces to identify the controls.",
      "fix": "Adjust the light- and dark-theme --input token, or the controls’ border styles, so each necessary control boundary reaches at least 3:1 against its adjacent surface.",
      "evidence": "Controls use border-input. Light --input oklch(0.922 0 0) ≈ #E9E9E9 measures 1.21:1 on white and 1.09:1 on #F3F3F3; dark --input oklch(0.269 0 0) ≈ #404040 measures 1.48:1 on #252525. 3:1 required.",
      "component": "AuthenticationSettings form controls",
      "foundBy": [
        "contrast-master"
      ]
    },
    {
      "rule": "ARIA-ERROR-ASSOCIATION",
      "wcag": "3.3.1 A",
      "severity": "moderate",
      "location": "resources/js/pages/properties/edit.tsx:82-110",
      "summary": "Validation messages for the property name, base URL, and industry are not programmatically associated with their controls, so screen-reader users may not know which field has an error.",
      "fix": "Give each InputError a unique id and set its control's aria-invalid={Boolean(error)} and aria-describedby={error ? 'matching-error-id' : undefined}; for Industry, apply these attributes to SelectTrigger.",
      "evidence": "<InputError message={errors.name} />, <InputError message={errors.base_url} />, and <InputError message={errors.industry} /> have no ids or matching control references.",
      "foundBy": [
        "aria-specialist"
      ]
    },
    {
      "rule": "FORM-PASSWORD-AUTOCOMPLETE",
      "wcag": "1.3.5 AA",
      "severity": "moderate",
      "confidence": "high",
      "location": "resources/js/components/properties/authentication-settings.tsx:273",
      "summary": "The target-site login password is marked as a new password, which can prevent password managers from recognizing it as an existing login credential.",
      "fix": "Set autoComplete=\"current-password\" for this existing target-site login credential.",
      "evidence": "The target-site password input uses autoComplete=\"new-password\".",
      "foundBy": [
        "forms-specialist"
      ]
    },
    {
      "rule": "FORM-REQUIRED-CHECKBOX",
      "wcag": "3.3.2 A",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/js/components/properties/authentication-settings.tsx:439",
      "summary": "The read-only account confirmation has an error slot but no required attribute or visible required cue, so users can submit without knowing confirmation is mandatory.",
      "fix": "If this acknowledgment is mandatory, add required to the native checkbox and visibly identify it as required; retain the linked error message for any server-side validation.",
      "evidence": "The checkbox starts unchecked and renders form.errors.read_only_acknowledged, but has no required prop.",
      "foundBy": [
        "forms-specialist"
      ]
    },
    {
      "rule": "FORM-REQUIRED-CUES",
      "wcag": "3.3.2 A",
      "severity": "moderate",
      "confidence": "high",
      "location": "resources/js/components/properties/authentication-settings.tsx:213",
      "summary": "Required authentication fields have no visible required cue or instruction, so sighted users may not know which fields must be completed.",
      "fix": "Add a visible required-fields explanation and mark required labels (including fields that become required for the selected authentication method). Keep the native required attributes; mark decorative asterisks aria-hidden=\"true\".",
      "evidence": "Profile name and several method-specific fields use required, but the form provides no required-field note or visible label marker.",
      "foundBy": [
        "forms-specialist"
      ]
    },
    {
      "rule": "KEYBOARD-FOCUS-001",
      "wcag": "2.4.3 A",
      "severity": "moderate",
      "location": "resources/js/pages/properties/edit.tsx:83",
      "summary": "Autofocus sends initial focus to the property-name field, bypassing the page heading and settings tabs.",
      "fix": "Remove autoFocus or manage focus deliberately on navigation so users enter the page at its main heading or content while retaining the natural tab order.",
      "evidence": "<Input id=\"name\" ... autoFocus />",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "KEYBOARD-FOCUS-002",
      "wcag": "2.4.3 A",
      "severity": "moderate",
      "location": "resources/js/components/properties/authentication-settings.tsx:473",
      "summary": "Cancel editing removes the focused button without moving focus, leaving keyboard users without a reliable place in the form.",
      "fix": "After resetting the editor, move focus to a stable element such as the profile-name field or editor heading; apply equivalent focus handling when deletion removes the focused control.",
      "evidence": "The Cancel editing button is conditional on editingId; startNewProfile() sets editingId to null.",
      "foundBy": [
        "keyboard-navigator"
      ]
    },
    {
      "rule": "LIVE-REGION-001",
      "wcag": "4.1.3 AA",
      "severity": "moderate",
      "location": "resources/js/components/properties/authentication-settings.tsx:455-456",
      "summary": "Test result regions are mounted only when their messages exist, so screen readers may miss the success or failure announcement.",
      "fix": "Keep empty status and error regions mounted before the test starts, then update their text when it completes; clear them when starting another test.",
      "evidence": "{testError && <p role=\"alert\">…</p>} and {testStatus && <p role=\"status\">…</p>}",
      "foundBy": [
        "live-region-controller"
      ]
    },
    {
      "rule": "LIVE-REGION-002",
      "wcag": "4.1.3 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/js/components/properties/authentication-settings.tsx:130-145",
      "summary": "The asynchronous login test has no announced in-progress state, leaving users without feedback while the test and page scan run.",
      "fix": "Set a testing state when the request starts and announce a brief message through a persistent polite status region; clear it when success or failure is announced.",
      "evidence": "testProfile clears result messages and posts the request, but sets no pending state.",
      "foundBy": [
        "live-region-controller"
      ]
    },
    {
      "rule": "LIVE-REGION-003",
      "wcag": "4.1.3 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/js/components/properties/authentication-settings.tsx:109-120",
      "summary": "Saving an authentication profile resets the form without announcing that the save succeeded.",
      "fix": "After a successful save, update a persistent polite status region with a short confirmation such as “Authentication profile saved.”",
      "evidence": "The save onSuccess callback calls startNewProfile() without setting a success message.",
      "foundBy": [
        "live-region-controller"
      ]
    },
    {
      "rule": "LIVE-REGION-004",
      "wcag": "4.1.3 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/js/components/properties/authentication-settings.tsx:148-159",
      "summary": "Deleting a profile removes it and resets the form without announcing the outcome to screen-reader users.",
      "fix": "On successful deletion, announce “Authentication profile deleted” through a persistent polite status region and move focus to an appropriate remaining profile control or heading.",
      "evidence": "The delete onSuccess callback calls startNewProfile() without a status message.",
      "foundBy": [
        "live-region-controller"
      ]
    },
    {
      "rule": "LIVE-REGION-005",
      "wcag": "4.1.3 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/js/pages/properties/edit.tsx:79-90",
      "summary": "Property validation errors appear without focus management or a form-level announcement, so users may not learn that submission failed.",
      "fix": "On validation failure, focus an error summary or the first invalid field and announce the failure; associate each field error with its input.",
      "foundBy": [
        "live-region-controller"
      ]
    },
    {
      "rule": "LIVE-REGION-006",
      "wcag": "4.1.3 AA",
      "severity": "moderate",
      "confidence": "medium",
      "location": "resources/js/pages/properties/edit.tsx:134-137",
      "summary": "The property save button shows a temporary saving label but no completion message is announced after the asynchronous save.",
      "fix": "Update a persistent polite status region when saving starts and announce the result when the request completes.",
      "evidence": "{processing ? 'Saving…' : 'Save changes'}",
      "foundBy": [
        "live-region-controller"
      ]
    }
  ],
  "passed": [
    "Authentication field errors generally set aria-invalid and link the error text with aria-describedby.",
    "Authentication settings controls have accessible names and use aria-invalid/aria-describedby for their validation messages.",
    "Authentication text fields and textareas have visible labels associated with their controls.",
    "Heading hierarchy: one page H1; nested H2 and H3 headings do not skip levels.",
    "No images, SVGs, or icon-font elements requiring text alternatives appear in the scoped files.",
    "The authentication form focuses the first invalid field after server validation errors.",
    "The page sets a descriptive title through Inertia Head.",
    "The tab triggers have visible names; the Radix tabs primitives provide tab roles and state relationships."
  ],
  "notes": [
    {
      "skill": "alt-text-headings",
      "note": "Neither scoped file declares a page-level main landmark; landmark coverage depends on the shared AppLayout, which was outside scope."
    },
    {
      "skill": "contrast-master",
      "note": "Theme colors were assessed from the CSS tokens; no rendered browser contrast scan was run."
    },
    {
      "skill": "forms-specialist",
      "note": "Static source review only; browser and assistive-technology behavior was not tested."
    },
    {
      "skill": "keyboard-navigator",
      "note": "Static source review; runtime keyboard scanning was not performed."
    }
  ],
  "counts": {
    "critical": 0,
    "serious": 4,
    "moderate": 12,
    "minor": 0
  },
  "components": [],
  "score": 68,
  "grade": "D",
  "penalty": 38.9,
  "checks": 24,
  "generated": "2026-12-04",
  "template": "web"
}
```
