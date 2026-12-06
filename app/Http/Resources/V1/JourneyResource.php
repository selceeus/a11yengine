<?php

namespace App\Http\Resources\V1;

use App\Services\JourneyExecution;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class JourneyResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            ...app(JourneyExecution::class)->summary($this->resource, $this->property->base_url),
            'description' => $this->description,
            'property' => [
                'id' => $this->property->id,
                'slug' => $this->property->slug,
                'name' => $this->property->name,
            ],
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
