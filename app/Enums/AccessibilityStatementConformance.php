<?php

namespace App\Enums;

enum AccessibilityStatementConformance: string
{
    case Undetermined = 'undetermined';
    case NotFullyConformant = 'not_fully_conformant';
    case FullyConformant = 'fully_conformant';

    public function description(): string
    {
        return match ($this) {
            self::Undetermined => 'Conformance has not been determined. A complete, reviewed WCAG 2.2 ACR is not available.',
            self::NotFullyConformant => 'The latest published ACR records one or more WCAG 2.2 A or AA criteria as not fully supported.',
            self::FullyConformant => 'The latest published ACR records all applicable WCAG 2.2 A and AA criteria as supported.',
        };
    }
}
