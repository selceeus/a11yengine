<?php

namespace App\Models;

use App\Domain\WordPress\PageUrlKey;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Models\Scopes\TenantScope;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Issue extends Model
{
    use HasFactory, SoftDeletes;

    protected $hidden = ['wordpress_page_url_hash'];

    protected $fillable = [
        'agency_id',
        'organization_id',
        'property_id',
        'rule_key',
        'page_url',
        'severity',
        'wcag_category',
        'wcag_criteria',
        'description',
        'tags',
        'help_url',
        'status',
        'occurrence_count',
        'risk_weight',
        'first_detected_at',
        'last_detected_at',
        'resolved_at',
        'assigned_user_id',
        'resolution_notes',
        'ai_remediation_status',
        'ai_suggestions',
        'due_date',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope(new TenantScope);

        static::saving(function (self $issue): void {
            if (! $issue->exists || $issue->isDirty('page_url')) {
                $issue->wordpress_page_url_hash = PageUrlKey::hash($issue->page_url) ?? '';
            }
        });
    }

    protected function casts(): array
    {
        return [
            'severity' => IssueSeverity::class,
            'status' => IssueStatus::class,
            'first_detected_at' => 'datetime',
            'last_detected_at' => 'datetime',
            'resolved_at' => 'datetime',
            'tags' => 'array',
            'ai_suggestions' => 'array',
            'due_date' => 'date',
        ];
    }

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function findings(): HasMany
    {
        return $this->hasMany(Finding::class);
    }

    public function assignedUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_user_id');
    }

    public function activities(): HasMany
    {
        return $this->hasMany(IssueActivity::class);
    }

    public function links(): HasMany
    {
        return $this->hasMany(IssueLink::class);
    }

    public function assignToUser(User $user): void
    {
        $this->assigned_user_id = $user->id;

        if ($this->status === IssueStatus::Open) {
            $this->status = IssueStatus::InProgress;
        }

        $this->save();
    }

    public function unassignUser(): void
    {
        $this->assigned_user_id = null;
        $this->save();
    }

    public function markResolved(?string $notes = null): void
    {
        $this->status = IssueStatus::Resolved;
        $this->resolved_at = now();
        $this->resolution_notes = $notes;
        $this->save();
    }

    public function resolvedAtForStatus(IssueStatus $status): ?CarbonInterface
    {
        if (! $status->isTerminal()) {
            return null;
        }

        if ($status === IssueStatus::Resolved && $this->status !== IssueStatus::Resolved) {
            return now();
        }

        return $this->resolved_at ?? now();
    }

    public function incrementOccurrence(): void
    {
        $this->increment('occurrence_count');
    }

    public function isOverdue(): bool
    {
        return ! $this->status->isTerminal()
            && $this->due_date !== null
            && $this->due_date->isPast();
    }

    public function scopeOverdue(Builder $query): void
    {
        $terminalValues = array_column(IssueStatus::terminalStatuses(), 'value');

        $query->whereNotNull('due_date')
            ->where('due_date', '<', now())
            ->whereNotIn('status', $terminalValues);
    }

    public static function defaultDueDateForSeverity(IssueSeverity $severity): CarbonImmutable
    {
        $days = match ($severity) {
            IssueSeverity::Critical => 7,
            IssueSeverity::High => 14,
            IssueSeverity::Medium => 30,
            IssueSeverity::Low => 60,
        };

        return now()->addDays($days);
    }
}
