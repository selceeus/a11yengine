<?php

use App\Http\Controllers\Api\AgencyRiskSummaryController;
use App\Http\Controllers\Api\IntegrationWebhookController;
use App\Http\Controllers\Api\OrganizationGovernanceReportController;
use App\Http\Controllers\Api\OrganizationRiskBreakdownController;
use App\Http\Controllers\Api\OrganizationRiskController;
use App\Http\Controllers\Api\OrganizationRiskSummaryController;
use App\Http\Controllers\Api\OrganizationUserImpactController;
use App\Http\Controllers\Api\TenantGovernanceSummaryController;
use App\Http\Controllers\Api\TenantIssueSummaryController;
use App\Http\Controllers\Api\TenantScanActivityController;
use App\Http\Controllers\Api\V1\IssueController as V1IssueController;
use App\Http\Controllers\Api\V1\JourneyController as V1JourneyController;
use App\Http\Controllers\Api\V1\PropertyController as V1PropertyController;
use App\Http\Controllers\Api\V1\ReportController as V1ReportController;
use App\Http\Controllers\Api\V1\ScanController as V1ScanController;
use App\Http\Controllers\Api\WordPressIssuesController;
use App\Http\Controllers\Api\WordPressPropertiesController;
use App\Http\Controllers\Api\WordPressReportsController;
use App\Http\Controllers\Api\WordPressRiskSummaryController;
use App\Http\Controllers\Api\WordPressScansController;
use Illuminate\Support\Facades\Route;

Route::post('organizations/{organizationId}/risk-snapshot', OrganizationRiskController::class)
    ->middleware('auth')
    ->name('api.organizations.risk-snapshot');

Route::get('organizations/{organizationId}/risk-summary', OrganizationRiskSummaryController::class)
    ->middleware('auth')
    ->name('api.organizations.risk-summary');

Route::get('organizations/{organizationId}/governance-summary', OrganizationGovernanceReportController::class)
    ->middleware('auth')
    ->name('api.organizations.governance-summary');

Route::get('organizations/{organizationId}/risk-breakdown', OrganizationRiskBreakdownController::class)
    ->middleware('auth')
    ->name('api.organizations.risk-breakdown');

Route::get('organizations/{organizationId}/user-impact', OrganizationUserImpactController::class)
    ->middleware('auth')
    ->name('api.organizations.user-impact');

// ---------------------------------------------------------------------------
// WordPress Plugin API
// ---------------------------------------------------------------------------
// Authenticated via scoped API key: Authorization: Bearer <key>
// The api.key middleware resolves the owning Agency and binds it to the
// container. All routes require the `wordpress` scope.
// ---------------------------------------------------------------------------
Route::prefix('wordpress')
    ->middleware(['api.key:wordpress', 'throttle:60,1'])
    ->name('wordpress.')
    ->group(function (): void {
        Route::get('properties', WordPressPropertiesController::class)
            ->name('properties');

        Route::get('properties/{propertySlug}/issues', WordPressIssuesController::class)
            ->name('properties.issues');

        Route::get('properties/{propertySlug}/issues/{issue}/findings', [WordPressIssuesController::class, 'findings'])
            ->whereNumber('issue')
            ->name('properties.issues.findings');

        Route::post('properties/{propertySlug}/issues/{issue}/status', [WordPressIssuesController::class, 'updateStatus'])
            ->whereNumber('issue')
            ->name('properties.issues.status');

        Route::get('properties/{propertySlug}/risk-summary', WordPressRiskSummaryController::class)
            ->name('properties.risk-summary');

        Route::get('properties/{propertySlug}/issue-list', [WordPressIssuesController::class, 'index'])
            ->name('properties.issue-list');

        Route::post('properties/{propertySlug}/page-counts', [WordPressIssuesController::class, 'pageCounts'])
            ->name('properties.page-counts');

        Route::get('properties/{propertySlug}/issue-clusters', [WordPressReportsController::class, 'clusters'])
            ->name('properties.issue-clusters');

        Route::get('properties/{propertySlug}/risk-priorities', [WordPressReportsController::class, 'priorities'])
            ->name('properties.risk-priorities');

        Route::get('properties/{propertySlug}/content-audit', [WordPressReportsController::class, 'contentAudit'])
            ->name('properties.content-audit');

        Route::get('properties/{propertySlug}/scans', [WordPressScansController::class, 'index'])
            ->name('properties.scans.index');

        Route::get('properties/{propertySlug}/scans/{scan}', [WordPressScansController::class, 'show'])
            ->whereNumber('scan')
            ->name('properties.scans.show');

        Route::post('properties/{propertySlug}/scans', [WordPressScansController::class, 'store'])
            ->name('properties.scans');

        Route::post('properties/{propertySlug}/{report}/generate', [WordPressReportsController::class, 'generate'])
            ->whereIn('report', ['issue-clusters', 'risk-priorities', 'content-audit'])
            ->middleware('throttle:10,1,wordpress-generate')
            ->name('properties.reports.generate');
    });

// Versioned API routes are registered before the catch-all tenant routes below.
Route::prefix('v1')
    ->name('v1.')
    ->group(function (): void {
        Route::middleware(['api.key:scans:read', 'api.key.throttle:120,read'])
            ->group(function (): void {
                Route::get('properties', [V1PropertyController::class, 'index'])
                    ->name('properties.index');
                Route::get('journeys', [V1JourneyController::class, 'index'])
                    ->name('journeys.index');
                Route::get('journeys/{journey}', [V1JourneyController::class, 'show'])
                    ->whereNumber('journey')
                    ->name('journeys.show');
                Route::get('properties/{property}/scans', [V1ScanController::class, 'propertyScans'])
                    ->name('properties.scans.index');
                Route::get('scans/{scan}/diff', [V1ScanController::class, 'diff'])
                    ->whereNumber('scan')
                    ->name('scans.diff');
                Route::get('scans/{scan}', [V1ScanController::class, 'show'])
                    ->whereNumber('scan')
                    ->name('scans.show');
            });

        Route::middleware(['api.key:scans:trigger', 'api.key.throttle:10,trigger'])
            ->post('properties/{property}/scans', [V1ScanController::class, 'store'])
            ->name('properties.scans.store');

        Route::middleware(['api.key:issues:read', 'api.key.throttle:120,read'])
            ->group(function (): void {
                Route::get('issues', [V1IssueController::class, 'index'])
                    ->name('issues.index');
                Route::get('issues/{issue}', [V1IssueController::class, 'show'])
                    ->whereNumber('issue')
                    ->name('issues.show');
            });

        Route::middleware(['api.key:reports:read', 'api.key.throttle:120,read'])
            ->group(function (): void {
                Route::get('reports/audits', [V1ReportController::class, 'audits'])
                    ->name('reports.audits.index');
                Route::get('reports/audits/{audit}', [V1ReportController::class, 'audit'])
                    ->whereNumber('audit')
                    ->name('reports.audits.show');
                Route::get('reports/governance/{report}', [V1ReportController::class, 'governance'])
                    ->whereNumber('report')
                    ->name('reports.governance.show');
            });
    });

// ---------------------------------------------------------------------------
// Tenant-scoped routes
// ---------------------------------------------------------------------------
// The `tenant` middleware resolves the Agency from the {tenant} slug in the
// URL (or from the X-Tenant request header) and binds it to the container.
// Use these routes when you need per-agency context without authentication,
// e.g. public dashboards or machine-to-machine API clients.
//
// Controller injection example:
//
//   use App\Models\Agency;
//
//   public function __invoke(Agency $agency): JsonResponse
//   {
//       return response()->json([
//           'agency' => $agency->name,
//           'organizations' => $agency->organizations()->count(),
//       ]);
//   }
// ---------------------------------------------------------------------------
Route::prefix('{tenant}')
    ->where(['tenant' => '^(?!v1$)[a-z0-9-]+$'])
    ->middleware(['tenant', 'api.key:scans:read', 'throttle:120,1'])
    ->name('tenant.')
    ->group(function (): void {
        Route::get('risk-summary', AgencyRiskSummaryController::class)
            ->name('risk-summary');

        Route::get('scan-activity', TenantScanActivityController::class)
            ->name('scan-activity');

        Route::get('issues', TenantIssueSummaryController::class)
            ->name('issues');

        Route::get('governance-summary', TenantGovernanceSummaryController::class)
            ->name('governance-summary');
    });

Route::post('webhooks/integrations/{integration}', IntegrationWebhookController::class)
    ->middleware('throttle:120,1')
    ->name('api.webhooks.integrations');
