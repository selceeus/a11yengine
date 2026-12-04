<?php

namespace App\Http\Resources\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class IssueResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'rule_key' => $this->rule_key,
            'page_url' => $this->page_url,
            'severity' => $this->severity->value,
            'status' => $this->status->value,
            'wcag_category' => $this->wcag_category,
            'wcag_criteria' => $this->wcag_criteria,
            'description' => $this->description,
            'occurrence_count' => $this->occurrence_count,
            'first_detected_at' => $this->first_detected_at?->toIso8601String(),
            'last_detected_at' => $this->last_detected_at?->toIso8601String(),
            'resolved_at' => $this->resolved_at?->toIso8601String(),
            'due_date' => $this->due_date?->toDateString(),
            'property' => $this->whenLoaded('property', fn (): ?array => $this->property ? [
                'id' => $this->property->id,
                'slug' => $this->property->slug,
                'name' => $this->property->name,
            ] : null),
            'links' => $this->whenLoaded('links', fn () => $this->links->map(fn ($link): array => [
                'provider' => $link->integration?->provider?->value,
                'external_id' => $link->external_id,
                'url' => $link->external_url,
            ])),
        ];
    }
}
