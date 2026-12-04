<?php

namespace App\Enums;

use App\Models\AccessibilityStatement;
use App\Models\Audit;
use App\Models\ConformanceReport;
use App\Models\GovernanceReport;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

enum ShareableReportType: string
{
    case Audit = 'audit';
    case Governance = 'governance';
    case Conformance = 'conformance';
    case Statement = 'statement';

    public static function fromValue(string $value): ?self
    {
        return self::tryFrom($value);
    }

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_map(fn (self $type): string => $type->value, self::cases());
    }

    /**
     * @return class-string<Model>
     */
    public function modelClass(): string
    {
        return match ($this) {
            self::Audit => Audit::class,
            self::Governance => GovernanceReport::class,
            self::Conformance => ConformanceReport::class,
            self::Statement => AccessibilityStatement::class,
        };
    }

    public function showRouteName(): string
    {
        return match ($this) {
            self::Audit => 'audits.show',
            self::Governance => 'governance.show',
            self::Conformance => 'conformance-reports.show',
            self::Statement => 'accessibility-statements.show',
        };
    }

    public function showRouteParameters(Model $report): Model|array
    {
        return $this === self::Statement ? ['property' => $report->property_id] : $report;
    }

    public function label(): string
    {
        return match ($this) {
            self::Audit => 'Audit report',
            self::Governance => 'Governance report',
            self::Conformance => 'Accessibility Conformance Report',
            self::Statement => 'Accessibility statement',
        };
    }

    public function canManage(User $user, Model $report): bool
    {
        if ($report->property_id !== null) {
            return $user->canManageProperty((int) $report->property_id);
        }

        return $user->canManageAgency((int) $report->agency_id);
    }

    public function isReady(Model $report): bool
    {
        return match ($this) {
            self::Audit => $report instanceof Audit && $report->status === AuditStatus::Completed,
            self::Governance => $report instanceof GovernanceReport && $report->status === GovernanceReportStatus::Completed,
            self::Conformance => $report instanceof ConformanceReport && $report->status === ConformanceReportStatus::Published,
            self::Statement => $report instanceof AccessibilityStatement,
        };
    }
}
