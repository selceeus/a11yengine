<?php

namespace App\Models;

use App\Enums\FindingSeverity;
use App\Models\Scopes\TenantScope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Finding extends Model
{
    use HasFactory;

    protected $fillable = [
        'agency_id',
        'issue_id',
        'scan_id',
        'scan_page_id',
        'property_id',
        'rule_key',
        'fingerprint',
        'severity',
        'wcag_category',
        'wcag_criteria',
        'description',
        'tags',
        'help_url',
        'element_identifier',
        'element_html',
        'page_url',
        'message',
        'detected_at',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope(new TenantScope);

        static::saving(function (self $finding): void {
            $finding->fingerprint ??= $finding->computeFingerprint();
        });
    }

    public function computeFingerprint(): string
    {
        $page = $this->scan_page_id === null
            ? null
            : ScanPage::withoutGlobalScopes()
                ->where('scan_id', $this->scan_id)
                ->where('url', $this->page_url)
                ->findOrFail($this->scan_page_id);

        $journeyId = $page?->journey_step_key === null
            ? null
            : Scan::withoutGlobalScopes()->findOrFail($this->scan_id)->scan_journey_id;

        return self::fingerprintFor(
            $this->rule_key,
            $this->element_identifier,
            $this->page_url,
            $journeyId,
            $page?->journey_step_key,
        );
    }

    public function scopeContributesToScanTotal(Builder $query): Builder
    {
        foreach (['sr-', 'content-', 'kb-', 'int-'] as $prefix) {
            $query->where('rule_key', 'not like', $prefix.'%');
        }

        return $query;
    }

    public static function fingerprintFor(
        string $ruleKey,
        ?string $elementIdentifier,
        string $pageUrl,
        ?int $journeyId = null,
        ?string $journeyStepKey = null,
    ): string {
        $source = $ruleKey.'|'.($elementIdentifier ?? '').'|'.$pageUrl;

        if ($journeyStepKey !== null) {
            if ($journeyId === null) {
                throw new \LogicException('A journey state must belong to a journey scan.');
            }

            $source .= '|journey:'.$journeyId.'|step:'.$journeyStepKey;
        }

        return sha1($source);
    }

    protected function casts(): array
    {
        return [
            'severity' => FindingSeverity::class,
            'detected_at' => 'datetime',
            'tags' => 'array',
        ];
    }

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    public function scan(): BelongsTo
    {
        return $this->belongsTo(Scan::class);
    }

    public function scanPage(): BelongsTo
    {
        return $this->belongsTo(ScanPage::class);
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function issue(): BelongsTo
    {
        return $this->belongsTo(Issue::class);
    }
}
