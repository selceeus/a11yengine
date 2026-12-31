<?php

namespace App\Http\Controllers\Api;

use App\Domain\WordPress\PageUrlKey;
use App\Enums\ActivityLogEvent;
use App\Enums\IssueStatus;
use App\Enums\ScanPageStatus;
use App\Enums\ScanStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\WordPressIssuesRequest;
use App\Http\Requests\Api\WordPressIssueStatusRequest;
use App\Http\Requests\Api\WordPressPageCountsRequest;
use App\Models\Agency;
use App\Models\ApiKey;
use App\Models\Finding;
use App\Models\Issue;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanPage;
use App\Services\ActivityLogger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

class WordPressIssuesController extends Controller
{
    private const ISSUE_COLUMNS = ['id', 'rule_key', 'page_url', 'severity', 'wcag_criteria', 'description', 'status', 'first_detected_at'];

    public function findings(string $propertySlug, string $issue): JsonResponse
    {
        $agency = app(Agency::class);
        $property = Property::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('slug', $propertySlug)
            ->firstOrFail();
        $issueModel = Issue::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('property_id', $property->id)
            ->whereIn('status', IssueStatus::activeStatusValues())
            ->findOrFail($issue);

        $scan = Scan::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('property_id', $property->id)
            ->where('status', ScanStatus::Completed)
            ->whereHas('findings', fn ($query) => $query
                ->where('agency_id', $agency->id)
                ->where('property_id', $property->id)
                ->where('issue_id', $issueModel->id)
                ->where('page_url', $issueModel->page_url))
            ->orderByDesc('completed_at')
            ->orderByDesc('id')
            ->first();

        $findings = $scan === null ? collect() : Finding::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('property_id', $property->id)
            ->where('issue_id', $issueModel->id)
            ->where('page_url', $issueModel->page_url)
            ->where('scan_id', $scan->id)
            ->with('scanPage:id,agency_id,journey_step_key,journey_step_label')
            ->orderBy('id')
            ->limit(101)
            ->get();

        return response()->json([
            'property' => [
                'id' => $property->id,
                'name' => $property->name,
                'slug' => $property->slug,
            ],
            'issue_id' => $issueModel->id,
            'page_url' => $issueModel->page_url,
            'scan' => $scan === null ? null : [
                'id' => $scan->id,
                'completed_at' => $scan->completed_at?->toISOString(),
                'is_journey' => $scan->scan_journey_id !== null
                    || array_key_exists('journey_fingerprint', $scan->scan_config ?? [])
                    || ScanPage::withoutGlobalScopes()
                        ->where('agency_id', $agency->id)
                        ->where('scan_id', $scan->id)
                        ->whereNotNull('journey_step_key')
                        ->exists(),
            ],
            'data' => $findings->take(100)->map(fn (Finding $finding): array => [
                'id' => $finding->id,
                'element_identifier' => $finding->element_identifier,
                'message' => $finding->message,
                'detected_at' => $finding->detected_at?->toISOString(),
                'journey_step_key' => $finding->scanPage?->journey_step_key,
                'journey_step_label' => $finding->scanPage?->journey_step_label,
            ])->values()->all(),
            'truncated' => $findings->count() > 100,
            'generated_at' => now()->toISOString(),
        ]);
    }

    /**
     * Terminal issues are accepted too, so a change made from WordPress can be undone.
     */
    public function updateStatus(WordPressIssueStatusRequest $request, string $propertySlug, string $issue): JsonResponse
    {
        $property = $this->property($propertySlug);
        $issueModel = Issue::withoutGlobalScopes()
            ->whereNull('deleted_at')
            ->where('agency_id', $property->agency_id)
            ->where('property_id', $property->id)
            ->findOrFail($issue);

        $previous = $issueModel->status;
        $status = IssueStatus::from($request->validated('status'));

        if ($status !== $previous) {
            $issueModel->update([
                'status' => $status,
                'resolved_at' => $issueModel->resolvedAtForStatus($status),
            ]);

            ActivityLogger::logForApiKey(
                app(ApiKey::class),
                ActivityLogEvent::IssueStatusChanged,
                subject: $issueModel,
                subjectLabel: $issueModel->description ? mb_substr($issueModel->description, 0, 80) : "Issue #{$issueModel->id}",
                metadata: ['from' => $previous->value, 'to' => $status->value, 'via' => 'wordpress'],
            );
        }

        return response()->json([
            'property' => $this->propertyPayload($property),
            'issue' => ['id' => $issueModel->id, 'status' => $issueModel->status->value],
            'generated_at' => now()->toISOString(),
        ]);
    }

    /**
     * Paginated, filterable issue list. The legacy top-50 response stays on __invoke
     * so that older plugin installs keep working.
     */
    public function index(WordPressIssuesRequest $request, string $propertySlug): JsonResponse
    {
        $property = $this->property($propertySlug);
        $filters = $request->validated();
        $perPage = (int) ($filters['per_page'] ?? 20);

        $query = $this->activeIssues($property);

        if (! empty($filters['severity'])) {
            $query->where('severity', $filters['severity']);
        }

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['search'])) {
            $term = '%'.addcslashes($filters['search'], '%_\\').'%';
            $query->where(fn (Builder $inner) => $inner
                ->where('rule_key', 'like', $term)
                ->orWhere('description', 'like', $term)
                ->orWhere('page_url', 'like', $term)
                ->orWhere('wcag_criteria', 'like', $term));
        }

        if (! empty($filters['page_url'])) {
            $hash = PageUrlKey::hash($filters['page_url']);

            if ($hash === null) {
                $query->whereRaw('1 = 0');
            } else {
                $unindexedIds = $this->unindexedPageIssueIds($property, $hash);
                $query->where(fn (Builder $inner) => $inner
                    ->where('wordpress_page_url_hash', $hash)
                    ->orWhereIntegerInRaw('id', $unindexedIds));
            }
        }

        $paginator = $query
            ->orderByDesc('risk_weight')
            ->orderBy('id')
            ->paginate($perPage, self::ISSUE_COLUMNS, 'page', (int) ($filters['page'] ?? 1));

        $issues = collect($paginator->items());
        $checks = $this->lastChecks($property, $issues);

        return response()->json([
            'property' => $this->propertyPayload($property),
            'data' => $issues->map(fn (Issue $issue): array => [...$this->issuePayload($issue), 'last_check' => $checks[$issue->id] ?? null])->all(),
            'meta' => [
                'page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ],
            'generated_at' => now()->toISOString(),
        ]);
    }

    /**
     * Active issue counts for a batch of page URLs, used by the WordPress page list.
     */
    public function pageCounts(WordPressPageCountsRequest $request, string $propertySlug): JsonResponse
    {
        $property = $this->property($propertySlug);

        $requested = [];
        foreach ($request->validated('urls') as $url) {
            $requested[$url] = PageUrlKey::for($url);
        }
        $wanted = [];
        foreach (array_filter($requested) as $key) {
            $wanted[hash('sha256', $key)] = $key;
        }

        $counts = [];
        $rows = $this->activeIssues($property)
            ->whereIn('wordpress_page_url_hash', array_keys($wanted))
            ->toBase()
            ->select(['wordpress_page_url_hash', 'severity'])
            ->selectRaw('count(*) as total')
            ->groupBy('wordpress_page_url_hash', 'severity')
            ->get();

        foreach ($rows as $row) {
            $key = $wanted[$row->wordpress_page_url_hash];
            $counts[$key] ??= ['total' => 0, 'critical' => 0, 'high' => 0, 'medium' => 0, 'low' => 0];
            $counts[$key]['total'] += (int) $row->total;
            $counts[$key][$row->severity] += (int) $row->total;
        }

        $unindexed = $this->activeIssues($property)
            ->whereNull('wordpress_page_url_hash')
            ->toBase()
            ->select(['id', 'page_url', 'severity'])
            ->lazyById();

        foreach ($unindexed as $row) {
            $hash = PageUrlKey::hash((string) $row->page_url);

            if ($hash === null || ! isset($wanted[$hash])) {
                continue;
            }

            $key = $wanted[$hash];
            $counts[$key] ??= ['total' => 0, 'critical' => 0, 'high' => 0, 'medium' => 0, 'low' => 0];
            $counts[$key]['total']++;
            $counts[$key][$row->severity]++;
        }

        return response()->json([
            'property' => $this->propertyPayload($property),
            'data' => collect($requested)->map(fn (?string $key, string $url): array => [
                'url' => $url,
                'counts' => $counts[$key ?? ''] ?? ['total' => 0, 'critical' => 0, 'high' => 0, 'medium' => 0, 'low' => 0],
            ])->values()->all(),
            'generated_at' => now()->toISOString(),
        ]);
    }

    /**
     * @return list<int>
     */
    private function unindexedPageIssueIds(Property $property, string $hash): array
    {
        $ids = [];

        foreach ($this->activeIssues($property)->whereNull('wordpress_page_url_hash')->toBase()->select(['id', 'page_url'])->lazyById() as $row) {
            if (PageUrlKey::hash((string) $row->page_url) === $hash) {
                $ids[] = (int) $row->id;
            }
        }

        return $ids;
    }

    /**
     * Whether each issue was found again by the latest completed, non-journey scan of its page.
     *
     * @param  Collection<int, Issue>  $issues
     * @return array<int, array{scan_id: int, completed_at: string|null, detected: bool}>
     */
    private function lastChecks(Property $property, Collection $issues): array
    {
        $keys = $issues->mapWithKeys(function (Issue $issue): array {
            $key = PageUrlKey::for($issue->page_url);

            return $key === null ? [] : [$issue->id => $key];
        });

        if ($keys->isEmpty()) {
            return [];
        }

        $origins = $issues->filter(fn (Issue $issue): bool => $keys->has($issue->id))
            ->map(function (Issue $issue): string {
                $parts = parse_url($issue->page_url);

                return strtolower($parts['scheme'].'://'.$parts['host']);
            })
            ->unique()
            ->values();

        $scans = [];
        $wanted = array_fill_keys($keys->values()->all(), true);
        $pages = ScanPage::withoutGlobalScopes()
            ->join('scans', 'scans.id', '=', 'scan_pages.scan_id')
            ->where('scan_pages.agency_id', $property->agency_id)
            ->where('scans.agency_id', $property->agency_id)
            ->where('scans.property_id', $property->id)
            ->where('scans.status', ScanStatus::Completed)
            ->whereNull('scans.scan_journey_id')
            ->whereNull('scan_pages.journey_step_key')
            ->where('scan_pages.status', ScanPageStatus::Scanned)
            ->where(function ($query) use ($origins): void {
                foreach ($origins as $origin) {
                    $prefix = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $origin).'%';
                    $query->orWhereRaw("LOWER(scan_pages.url) LIKE LOWER(?) ESCAPE '!'", [$prefix]);
                }
            })
            ->orderByDesc('scans.completed_at')
            ->orderByDesc('scans.id')
            ->toBase()
            ->select(['scan_pages.url', 'scans.id as scan_id', 'scans.completed_at'])
            ->cursor();

        foreach ($pages as $page) {
            $key = PageUrlKey::for((string) $page->url);

            if ($key !== null && isset($wanted[$key]) && ! isset($scans[$key])) {
                $scans[$key] = $page;

                if (count($scans) === count($wanted)) {
                    break;
                }
            }
        }

        $found = [];
        $findings = Finding::withoutGlobalScopes()
            ->where('agency_id', $property->agency_id)
            ->where('property_id', $property->id)
            ->whereIn('scan_id', collect($scans)->pluck('scan_id')->unique()->values()->all())
            ->where(fn (Builder $query) => $query
                ->whereIn('issue_id', $issues->pluck('id')->all())
                ->orWhereIn('rule_key', $issues->pluck('rule_key')->unique()->values()->all()))
            ->toBase()
            ->select(['scan_id', 'issue_id', 'rule_key', 'page_url'])
            ->cursor();

        foreach ($findings as $finding) {
            $key = PageUrlKey::for((string) $finding->page_url);

            if ($key !== null && isset($scans[$key]) && (int) $scans[$key]->scan_id === (int) $finding->scan_id) {
                $found[$finding->scan_id][$key]['rules'][$finding->rule_key] = true;
                if ($finding->issue_id !== null) {
                    $found[$finding->scan_id][$key]['issues'][$finding->issue_id] = true;
                }
            }
        }

        return $issues->mapWithKeys(function (Issue $issue) use ($keys, $scans, $found): array {
            $key = $keys->get($issue->id);
            $scan = $key === null ? null : ($scans[$key] ?? null);

            return $scan === null ? [] : [$issue->id => [
                'scan_id' => (int) $scan->scan_id,
                'completed_at' => $scan->completed_at === null ? null : Carbon::parse($scan->completed_at)->toISOString(),
                'detected' => isset($found[$scan->scan_id][$key]['issues'][$issue->id])
                    || isset($found[$scan->scan_id][$key]['rules'][$issue->rule_key]),
            ]];
        })->all();
    }

    private function property(string $slug): Property
    {
        return Property::withoutGlobalScopes()
            ->where('agency_id', app(Agency::class)->id)
            ->where('slug', $slug)
            ->firstOrFail();
    }

    /**
     * @return Builder<Issue>
     */
    private function activeIssues(Property $property): Builder
    {
        return Issue::withoutGlobalScopes()
            ->whereNull('deleted_at')
            ->where('agency_id', $property->agency_id)
            ->where('property_id', $property->id)
            ->whereIn('status', IssueStatus::activeStatusValues());
    }

    /**
     * @return array{id: int, name: string, slug: string}
     */
    private function propertyPayload(Property $property): array
    {
        return ['id' => $property->id, 'name' => $property->name, 'slug' => $property->slug];
    }

    /**
     * @return array<string, mixed>
     */
    private function issuePayload(Issue $issue): array
    {
        return [
            'id' => $issue->id,
            'rule_key' => $issue->rule_key,
            'page_url' => $issue->page_url,
            'severity' => $issue->severity->value,
            'wcag_criteria' => $issue->wcag_criteria,
            'description' => $issue->description,
            'status' => $issue->status->value,
            'first_detected_at' => $issue->first_detected_at?->toISOString(),
        ];
    }

    public function __invoke(string $propertySlug): JsonResponse
    {
        $property = $this->property($propertySlug);

        $issues = $this->activeIssues($property)
            ->orderByDesc('risk_weight')
            ->orderBy('id')
            ->limit(50)
            ->get(self::ISSUE_COLUMNS)
            ->map(fn (Issue $issue): array => $this->issuePayload($issue))
            ->values()
            ->all();

        return response()->json([
            'property' => $this->propertyPayload($property),
            'data' => $issues,
            'generated_at' => now()->toISOString(),
        ]);
    }
}
