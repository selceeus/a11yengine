<?php

namespace App\Http\Resources\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GovernanceReportResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'report_scope' => $this->report_scope,
            'period_from' => $this->period_from?->toDateString(),
            'period_to' => $this->period_to?->toDateString(),
            'status' => $this->status->value,
            'executive_narrative' => $this->executive_narrative,
            'risk_trend' => $this->risk_trend ?? [],
            'severity_breakdown' => $this->severity_breakdown ?? [],
            'remediation_progress' => $this->remediation_progress ?? [],
            'compliance_status' => $this->compliance_status ?? [],
            'legal_risk_rating' => $this->legal_risk_rating,
            'legal_precedents' => $this->legal_precedents ?? [],
            'recommendations' => $this->recommendations ?? [],
            'summary_cards' => $this->summary_cards ?? [],
            'generated_at' => $this->generated_at?->toIso8601String(),
            'property' => $this->whenLoaded('property', fn (): ?array => $this->property ? [
                'id' => $this->property->id,
                'slug' => $this->property->slug,
                'name' => $this->property->name,
            ] : null),
        ];
    }
}
