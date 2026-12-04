<?php

namespace App\Http\Resources\V1;

use App\Domain\Scans\ScanConfig;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ScanResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status->value,
            'target_url' => $this->target_url,
            'wcag_version' => $this->scan_config['wcag_version'] ?? 'wcag22',
            'wcag_version_label' => ScanConfig::fromArray($this->scan_config ?? [])->wcagVersionLabel(),
            'pages_scanned' => $this->pages_scanned,
            'pages_discovered' => $this->pages_discovered,
            'total_violations' => $this->total_violations,
            'severity_counts' => $this->when(isset($this->severity_counts), $this->severity_counts),
            'experience_score' => $this->when(isset($this->experience_score), $this->experience_score),
            'error_message' => $this->error_message,
            'started_at' => $this->started_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'property' => $this->whenLoaded('property', fn (): ?array => $this->property ? [
                'id' => $this->property->id,
                'slug' => $this->property->slug,
                'name' => $this->property->name,
            ] : null),
        ];
    }
}
