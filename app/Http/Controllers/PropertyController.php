<?php

namespace App\Http\Controllers;

use App\Enums\ActivityLogEvent;
use App\Enums\FindingSeverity;
use App\Enums\PropertyIndustry;
use App\Enums\ScanStatus;
use App\Http\Requests\StorePropertyRequest;
use App\Http\Requests\UpdatePropertyRequest;
use App\Models\Agency;
use App\Models\Finding;
use App\Models\LighthouseResult;
use App\Models\Organization;
use App\Models\Property;
use App\Models\ScanMetric;
use App\Models\ScheduledScan;
use App\Services\ActivityLogger;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class PropertyController extends Controller
{
    use AuthorizesRequests;

    public function __construct(private readonly Agency $agency) {}

    public function index(): Response
    {
        $this->authorize('viewAny', Property::class);

        $filters = request()->only(['search', 'organization', 'industry', 'risk', 'status']);
        $riskIndustries = collect(PropertyIndustry::cases())
            ->filter(fn (PropertyIndustry $industry) => $industry->legalRiskLevel() === request('risk'))
            ->map(fn (PropertyIndustry $industry) => $industry->value)
            ->all();

        $properties = Property::query()
            ->with('organization:id,name')
            ->when(
                $propertyIds = request()->user()->accessiblePropertyIds(),
                fn ($q) => $q->whereIn('id', $propertyIds),
                fn ($q) => $propertyIds === null ? $q : $q->whereRaw('1 = 0'),
            )
            ->when(request()->filled('search'), fn ($q) => $q->where(fn ($sub) => $sub
                ->whereRaw('LOWER(name) like ?', ['%'.mb_strtolower(request('search')).'%'])
                ->orWhereRaw('LOWER(base_url) like ?', ['%'.mb_strtolower(request('search')).'%'])
            ))
            ->when(request('organization'), fn ($q, $organization) => $q->where('organization_id', $organization))
            ->when(request('industry'), fn ($q, $industry) => $industry === 'none'
                ? $q->whereNull('industry')
                : $q->where('industry', $industry))
            ->when(request('risk'), fn ($q, $risk) => $risk === 'none'
                ? $q->whereNull('industry')
                : $q->whereIn('industry', $riskIndustries))
            ->when(request('status'), fn ($q, $status) => $q->where('status', $status))
            ->orderBy('name')
            ->get();

        $canCreateProperty = request()->user()->can('create', Property::class);

        return Inertia::render('properties/index', [
            'properties' => $properties,
            'filters' => $filters,
            'organizations' => Organization::query()
                ->whereHas('properties', function ($query) use ($propertyIds): void {
                    if ($propertyIds !== null) {
                        $query->whereIn('id', $propertyIds);
                    }
                })
                ->orderBy('name')
                ->get(['id', 'name']),
            'industries' => array_map(
                fn (PropertyIndustry $industry) => ['value' => $industry->value, 'label' => $industry->label()],
                PropertyIndustry::cases(),
            ),
            'statuses' => Property::query()->distinct()->orderBy('status')->pluck('status'),
            'canCreateProperty' => $canCreateProperty,
            'availableOrganizations' => $canCreateProperty
                ? $this->agency->organizations()->select(['id', 'name'])->orderBy('name')->get()
                : [],
            'openCreateDialog' => $canCreateProperty && session('open_property_create', false),
        ]);
    }

    public function create(): RedirectResponse
    {
        $this->authorize('create', Property::class);

        return redirect()->route('properties.index')->with('open_property_create', true);
    }

    public function store(StorePropertyRequest $request): RedirectResponse
    {
        $validated = $request->validated();

        $organization = \App\Models\Organization::findOrFail($validated['organization_id']);
        $this->authorize('create', [Property::class, $organization]);

        $baseSlug = Str::slug($validated['name']);
        $slug = $baseSlug;
        $count = 1;
        while (Property::withoutGlobalScopes()->where('slug', $slug)->exists()) {
            $slug = "{$baseSlug}-{$count}";
            $count++;
        }

        $property = $this->agency->properties()->create([
            'organization_id' => $validated['organization_id'],
            'name' => $validated['name'],
            'slug' => $slug,
            'base_url' => $validated['base_url'],
            'industry' => $validated['industry'] ?? null,
            'status' => 'active',
        ]);

        ActivityLogger::log(ActivityLogEvent::PropertyCreated, $property, $property->name);

        return redirect()->route('properties.show', $property)
            ->with('status', 'Property created.');
    }

    public function show(Property $property): Response
    {
        $this->authorize('view', $property);

        $property->load('organization:id,name');
        $scheduledScan = ScheduledScan::query()
            ->where('property_id', $property->id)
            ->with('scanJourney:id,name')
            ->orderByDesc('is_active')
            ->latest()
            ->first();

        $recentScans = $property->scans()
            ->latest()
            ->limit(10)
            ->get();

        $scanIds = $property->scans()
            ->where('status', ScanStatus::Completed)
            ->pluck('id');

        $lighthouseAverages = null;
        if ($scanIds->isNotEmpty()) {
            $row = LighthouseResult::query()
                ->whereIn('scan_id', $scanIds)
                ->selectRaw('
                    ROUND(AVG(performance_score)) as performance_score,
                    ROUND(AVG(accessibility_score)) as accessibility_score,
                    ROUND(AVG(best_practices_score)) as best_practices_score,
                    ROUND(AVG(seo_score)) as seo_score
                ')
                ->first();

            if ($row && $row->performance_score !== null) {
                $lighthouseAverages = [
                    'performance_score' => (int) $row->performance_score,
                    'accessibility_score' => (int) $row->accessibility_score,
                    'best_practices_score' => (int) $row->best_practices_score,
                    'seo_score' => (int) $row->seo_score,
                ];
            }
        }

        $severityBreakdown = [];
        $topRules = [];

        if ($scanIds->isNotEmpty()) {
            $severities = Finding::query()
                ->whereIn('scan_id', $scanIds)
                ->contributesToScanTotal()
                ->selectRaw('severity, COUNT(*) as count')
                ->groupBy('severity')
                ->get();

            $order = array_flip(array_map(
                fn (FindingSeverity $s) => $s->value,
                FindingSeverity::cases(),
            ));

            $severityBreakdown = $severities
                ->sortBy(fn ($row) => $order[$row->severity->value] ?? 99)
                ->map(fn ($row) => [
                    'severity' => $row->severity->value,
                    'count' => (int) $row->count,
                ])
                ->values()
                ->toArray();

            $topRules = Finding::query()
                ->whereIn('scan_id', $scanIds)
                ->contributesToScanTotal()
                ->selectRaw('rule_key, COUNT(*) as count')
                ->groupBy('rule_key')
                ->orderByDesc('count')
                ->limit(10)
                ->pluck('count', 'rule_key')
                ->map(fn ($c) => (int) $c)
                ->toArray();
        }

        $latestCompletedScanId = $property->scans()
            ->where('status', ScanStatus::Completed)
            ->latest()
            ->value('id');

        $latestExperienceScore = null;
        $experienceScoreDelta = null;

        if ($latestCompletedScanId !== null) {
            $experienceMetrics = ScanMetric::query()
                ->where('scan_id', $latestCompletedScanId)
                ->whereIn('metric_name', ['experience_score', 'experience_score_delta'])
                ->whereNull('page_id')
                ->pluck('metric_value', 'metric_name');

            $latestExperienceScore = isset($experienceMetrics['experience_score'])
                ? (float) $experienceMetrics['experience_score']
                : null;

            $experienceScoreDelta = isset($experienceMetrics['experience_score_delta'])
                ? (float) $experienceMetrics['experience_score_delta']
                : null;
        }

        return Inertia::render('properties/show', [
            'property' => $property,
            'recentScans' => $recentScans,
            'lighthouseAverages' => $lighthouseAverages,
            'severityBreakdown' => $severityBreakdown,
            'topRules' => $topRules,
            'latestExperienceScore' => $latestExperienceScore,
            'experienceScoreDelta' => $experienceScoreDelta,
            'canManageAccessibilityStatement' => request()->user()->can('update', $property),
            'scheduledScan' => $scheduledScan ? [
                'id' => $scheduledScan->id,
                'type' => $scheduledScan->type,
                'frequency' => $scheduledScan->frequency,
                'scheduled_at' => $scheduledScan->scheduled_at?->toIso8601String(),
                'next_run_at' => $scheduledScan->next_run_at?->toIso8601String(),
                'run_time' => $scheduledScan->run_time,
                'timezone' => $scheduledScan->timezone,
                'run_day_of_week' => $scheduledScan->run_day_of_week,
                'run_day_of_month' => $scheduledScan->run_day_of_month,
                'scan_config' => $scheduledScan->scan_config,
                'is_active' => $scheduledScan->is_active,
                'last_run_at' => $scheduledScan->last_run_at?->toIso8601String(),
                'scan_journey_id' => $scheduledScan->scan_journey_id,
                'journey_missing' => $scheduledScan->scan_journey_id === null && $scheduledScan->journey_fingerprint !== null,
                'pause_reason' => $scheduledScan->pause_reason,
                'journey' => $scheduledScan->scanJourney ? [
                    'id' => $scheduledScan->scanJourney->id,
                    'name' => $scheduledScan->scanJourney->name,
                ] : null,
            ] : null,
        ]);
    }

    public function edit(Property $property): Response
    {
        $this->authorize('update', $property);

        $property->load('organization:id,name');

        $organizations = $this->agency->organizations()
            ->select(['id', 'name'])
            ->orderBy('name')
            ->get();

        return Inertia::render('properties/edit', [
            'property' => $property,
            'organizations' => $organizations,
            'authProfiles' => $property->authProfiles()
                ->orderBy('id')
                ->get()
                ->map(fn ($profile) => [
                    'id' => $profile->id,
                    'name' => $profile->name,
                    'type' => $profile->type->value,
                    'is_active' => $profile->is_active,
                    'config' => collect($profile->config)->only([
                        'login_url',
                        'username_selector',
                        'password_selector',
                        'submit_selector',
                        'success_selector',
                        'success_url_pattern',
                    ])->all(),
                    'credential_names' => match ($profile->type->value) {
                        'header' => array_keys($profile->config['headers'] ?? []),
                        'cookie' => array_column($profile->config['cookies'] ?? [], 'name'),
                        default => [],
                    },
                ])
                ->values(),
            'industries' => array_map(
                fn (PropertyIndustry $i) => ['value' => $i->value, 'label' => $i->label(), 'risk' => $i->legalRiskLevel()],
                PropertyIndustry::cases(),
            ),
        ]);
    }

    public function update(UpdatePropertyRequest $request, Property $property): RedirectResponse
    {
        $this->authorize('update', $property);

        $property->update($request->validated());
        ActivityLogger::log(ActivityLogEvent::PropertyUpdated, $property, $property->name);

        return redirect()->route('properties.show', $property)
            ->with('status', 'Property updated.');
    }

    public function destroy(Property $property): RedirectResponse
    {
        $this->authorize('delete', $property);

        ActivityLogger::log(ActivityLogEvent::PropertyDeleted, $property, $property->name);
        $property->delete();

        return redirect()->route('properties.index')
            ->with('status', 'Property deleted.');
    }
}
