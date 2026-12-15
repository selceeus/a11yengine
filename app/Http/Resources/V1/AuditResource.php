<?php

namespace App\Http\Resources\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AuditResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'status' => $this->status->value,
            'overall_score' => $this->overall_score,
            'executive_summary' => $this->executive_summary,
            'compliance_status' => $this->compliance_status,
            'top_risks' => $this->top_risks ?? [],
            'issue_details' => $this->issue_details ?? [],
            'remediations' => $this->remediations ?? [],
            'legal_precedents' => $this->legal_precedents ?? [],
            'summary_statistics' => $this->current_summary_statistics
                ?? $this->summary_statistics
                ?? [],
            'generated_at' => $this->generated_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'property' => $this->whenLoaded('property', fn (): ?array => $this->property ? [
                'id' => $this->property->id,
                'slug' => $this->property->slug,
                'name' => $this->property->name,
            ] : null),
        ];
    }
}
