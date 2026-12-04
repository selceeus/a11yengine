<?php

namespace App\Enums;

enum ConformanceValue: string
{
    case Supports = 'supports';
    case PartiallySupports = 'partially_supports';
    case DoesNotSupport = 'does_not_support';
    case NotApplicable = 'not_applicable';
    case NotEvaluated = 'not_evaluated';
}
