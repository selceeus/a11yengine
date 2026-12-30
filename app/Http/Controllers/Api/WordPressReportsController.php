<?php

namespace App\Http\Controllers\Api;

use App\Enums\IssueStatus;
use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Models\ContentAudit;
use App\Models\Issue;
use App\Models\IssueCluster;
use App\Models\Property;
use App\Models\RiskAdvisory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Collection;

/**
 * Read-only AI reports for the WordPress plugin. Reports are historical snapshots,
 * so linked issues are re-checked against the property and counts are derived now.
 * Prompts, raw responses, error messages and numeric scores are never returned.
 */
class WordPressReportsController extends Controller
{
    private const MAX_ITEMS = 50;

    private const MAX_ISSUES_PER_CLUSTER = 25;

    public function clusters(string $propertySlug): JsonResponse
    {
        $property = $this->property($propertySlug);
        [$attempt, $report] = $this->latest(IssueCluster::class, $property);

        $clusters = $this->items($report?->clusters);
        $ids = $clusters->flatMap(fn (array $cluster): array => $this->ids($cluster['issue_ids'] ?? null))->unique()->values();
        $issues = $this->issuesById($property, $ids);

        return $this->respond($property, $attempt, $report, $report === null ? null : [
            'issues_analyzed' => (int) $report->open_issues_analyzed,
            'items' => $clusters->map(function (array $cluster) use ($issues): array {
                $linkedIds = $this->ids($cluster['issue_ids'] ?? null);
                $linked = collect($linkedIds)->map(fn (int $id): ?Issue => $issues->get($id))->filter();
                $active = $linked->filter(fn (Issue $issue): bool => $this->isActive($issue))->values();

                return [
                    'name' => $this->text($cluster['cluster_name'] ?? null) ?? 'Unnamed cluster',
                    'suspected_component' => $this->text($cluster['common_component'] ?? null),
                    'recommended_fix' => $this->text($cluster['recommended_fix'] ?? null),
                    'severity' => $this->severity($cluster['severity'] ?? null),
                    'priority' => $this->level($cluster['priority'] ?? null),
                    'wcag_criteria' => $this->strings($cluster['wcag_categories'] ?? null),
                    'notes' => $this->text($cluster['ai_notes'] ?? null),
                    'active_issue_count' => $active->count(),
                    'resolved_issue_count' => $linked->count() - $active->count(),
                    'missing_issue_count' => count($linkedIds) - $linked->count(),
                    'active_page_count' => $active->pluck('page_url')->unique()->count(),
                    'issues' => $active->take(self::MAX_ISSUES_PER_CLUSTER)->map(fn (Issue $issue): array => $this->issueLink($issue))->values()->all(),
                    'issues_truncated' => $active->count() > self::MAX_ISSUES_PER_CLUSTER,
                ];
            })->values()->all(),
        ]);
    }

    public function priorities(string $propertySlug): JsonResponse
    {
        $property = $this->property($propertySlug);
        [$attempt, $report] = $this->latest(RiskAdvisory::class, $property);

        $priorities = $this->items($report?->priorities)->sortBy(fn (array $item): int => (int) ($item['rank'] ?? PHP_INT_MAX))->values();
        $issues = $this->issuesById($property, $priorities->pluck('issue_id')->filter(fn ($id): bool => is_numeric($id))->map(fn ($id): int => (int) $id)->unique()->values());

        $ruleKeys = $priorities->pluck('rule_key')->filter(fn ($key): bool => is_string($key))->unique()->values()->all();
        $rulePages = Issue::withoutGlobalScopes()
            ->whereNull('deleted_at')
            ->where('agency_id', $property->agency_id)
            ->where('property_id', $property->id)
            ->whereIn('status', IssueStatus::activeStatusValues())
            ->whereIn('rule_key', $ruleKeys)
            ->toBase()
            ->get(['rule_key', 'page_url'])
            ->groupBy('rule_key')
            ->map(fn (Collection $rows): Collection => $rows->pluck('page_url')->unique()->values());

        return $this->respond($property, $attempt, $report, $report === null ? null : [
            'issues_analyzed' => (int) $report->issues_analyzed,
            'items' => $priorities->map(function (array $item, int $index) use ($issues, $rulePages): array {
                $issue = is_numeric($item['issue_id'] ?? null) ? $issues->get((int) $item['issue_id']) : null;
                $ruleKey = $this->text($item['rule_key'] ?? null);
                $pages = $rulePages->get($ruleKey ?? '', collect());

                return [
                    'rank' => $index + 1,
                    'title' => $this->text($item['title'] ?? null) ?? ($ruleKey ?? 'Untitled recommendation'),
                    'rule_key' => $ruleKey,
                    'severity' => $this->severity($item['severity'] ?? null),
                    'effort' => in_array($item['ease_of_remediation'] ?? null, ['easy', 'moderate', 'complex'], true) ? $item['ease_of_remediation'] : null,
                    'quick_win' => ($item['quick_win'] ?? false) === true,
                    'user_impact' => $this->level($item['user_impact'] ?? null),
                    'compliance_importance' => $this->level($item['compliance_importance'] ?? null),
                    'rationale' => $this->text($item['rationale'] ?? null),
                    'issue' => $issue === null ? null : $this->issueLink($issue),
                    'active_page_count' => $pages->count(),
                    'pages' => $pages->take(10)->all(),
                ];
            })->values()->all(),
        ]);
    }

    public function contentAudit(string $propertySlug): JsonResponse
    {
        $property = $this->property($propertySlug);
        [$attempt, $report] = $this->latest(ContentAudit::class, $property);

        $items = $this->items($report?->content_issues);
        $issues = $this->issuesById($property, $items->pluck('issue_id')->filter(fn ($id): bool => is_numeric($id))->map(fn ($id): int => (int) $id)->unique()->values());

        return $this->respond($property, $attempt, $report, $report === null ? null : [
            'pages_analyzed' => (int) $report->pages_analyzed,
            'avg_reading_level' => $this->text($report->avg_reading_level),
            'avg_reading_time_seconds' => $report->avg_reading_time_seconds,
            'items' => $items->map(function (array $item) use ($issues): array {
                $issue = is_numeric($item['issue_id'] ?? null) ? $issues->get((int) $item['issue_id']) : null;

                return [
                    'page_url' => $this->text($item['page_url'] ?? null),
                    'category' => $this->text($item['category'] ?? null) ?? 'other',
                    'issue_type' => $this->text($item['issue_type'] ?? null),
                    'severity' => $this->severity($item['severity'] ?? null),
                    'wcag_criteria' => $this->text($item['wcag_criteria'] ?? null),
                    'current_text' => $this->text($item['current_text'] ?? null),
                    'problem' => $this->text($item['issue'] ?? null),
                    'suggestion' => $this->text($item['suggestion'] ?? null),
                    'suggested_alt_text' => is_string($item['suggested_alt_text'] ?? null) ? mb_substr($item['suggested_alt_text'], 0, 2000) : null,
                    'element_html' => $this->text($item['element_html'] ?? null),
                    'writer_note' => $this->text($item['writer_note'] ?? null),
                    'developer_note' => $this->text($item['developer_note'] ?? null),
                    'issue' => $issue === null ? null : $this->issueLink($issue),
                ];
            })->values()->all(),
            'reading_metrics' => $this->items($report->reading_metrics)->map(fn (array $metric): array => [
                'page_url' => $this->text($metric['page_url'] ?? null),
                'reading_level' => $this->text($metric['reading_level'] ?? null),
                'reading_time' => $this->text($metric['reading_time'] ?? null),
                'word_count' => is_numeric($metric['word_count'] ?? null) ? (int) $metric['word_count'] : null,
            ])->filter(fn (array $metric): bool => $metric['page_url'] !== null)->values()->all(),
        ]);
    }

    private function property(string $slug): Property
    {
        return Property::withoutGlobalScopes()
            ->where('agency_id', app(Agency::class)->id)
            ->where('slug', $slug)
            ->firstOrFail();
    }

    /**
     * The latest attempt and the latest successful report are returned separately so
     * that a pending or failed regeneration does not hide usable results.
     *
     * @template TModel of Model
     *
     * @param  class-string<TModel>  $model
     * @return array{0: TModel|null, 1: TModel|null}
     */
    private function latest(string $model, Property $property): array
    {
        $query = fn () => $model::withoutGlobalScopes()
            ->where('agency_id', $property->agency_id)
            ->where('property_id', $property->id);

        return [
            $query()->orderByDesc('id')->first(),
            $query()->where('status', 'completed')->orderByDesc('generated_at')->orderByDesc('id')->first(),
        ];
    }

    /**
     * @param  array<string, mixed>|null  $payload
     */
    private function respond(Property $property, ?Model $attempt, ?Model $report, ?array $payload): JsonResponse
    {
        return response()->json([
            'property' => ['id' => $property->id, 'name' => $property->name, 'slug' => $property->slug],
            'attempt' => $attempt === null ? null : [
                'status' => $attempt->getAttribute('status')->value,
                'requested_at' => $attempt->getAttribute('created_at')?->toISOString(),
            ],
            'report' => $report === null || $payload === null ? null : [
                'generated_at' => $report->getAttribute('generated_at')?->toISOString(),
                ...$payload,
                'truncated' => count($payload['items']) >= self::MAX_ITEMS,
            ],
            'generated_at' => now()->toISOString(),
        ]);
    }

    /**
     * @return Collection<int, array<string, mixed>>
     */
    private function items(mixed $value): Collection
    {
        return collect(is_array($value) ? $value : [])
            ->filter(fn ($item): bool => is_array($item))
            ->take(self::MAX_ITEMS)
            ->values();
    }

    /**
     * @return list<int>
     */
    private function ids(mixed $value): array
    {
        return collect(is_array($value) ? $value : [])
            ->filter(fn ($id): bool => is_numeric($id))
            ->map(fn ($id): int => (int) $id)
            ->unique()
            ->values()
            ->all();
    }

    /**
     * @param  Collection<int, int>  $ids
     * @return Collection<int, Issue>
     */
    private function issuesById(Property $property, Collection $ids): Collection
    {
        return Issue::withoutGlobalScopes()
            ->whereNull('deleted_at')
            ->where('agency_id', $property->agency_id)
            ->where('property_id', $property->id)
            ->whereIn('id', $ids->all())
            ->get(['id', 'rule_key', 'page_url', 'severity', 'status'])
            ->keyBy('id');
    }

    private function isActive(Issue $issue): bool
    {
        return in_array($issue->status->value, IssueStatus::activeStatusValues(), true);
    }

    /**
     * @return array<string, mixed>
     */
    private function issueLink(Issue $issue): array
    {
        return [
            'id' => $issue->id,
            'rule_key' => $issue->rule_key,
            'page_url' => $issue->page_url,
            'severity' => $issue->severity->value,
            'status' => $issue->status->value,
        ];
    }

    private function text(mixed $value): ?string
    {
        if (! is_string($value) && ! is_int($value) && ! is_float($value)) {
            return null;
        }

        $value = trim((string) $value);

        return $value === '' ? null : mb_substr($value, 0, 2000);
    }

    /**
     * @return list<string>
     */
    private function strings(mixed $value): array
    {
        return collect(is_array($value) ? $value : [])
            ->map(fn ($item): ?string => $this->text($item))
            ->filter()
            ->take(20)
            ->values()
            ->all();
    }

    private function severity(mixed $value): ?string
    {
        return match (is_string($value) ? strtolower($value) : null) {
            'critical' => 'critical',
            'high', 'serious' => 'high',
            'medium', 'moderate' => 'medium',
            'low', 'minor' => 'low',
            default => null,
        };
    }

    private function level(mixed $value): ?string
    {
        $value = is_string($value) ? strtolower($value) : null;

        return in_array($value, ['high', 'medium', 'low'], true) ? $value : null;
    }
}
