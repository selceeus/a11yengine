<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class StoreScanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'target_url' => ['sometimes', 'nullable', 'url', 'max:2048'],
            'journey_id' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'actions_acknowledged' => ['sometimes', 'boolean'],
            'journey_fingerprint' => ['sometimes', 'nullable', 'string', 'size:64'],
            'wcag_version' => ['sometimes', 'string', 'in:wcag21,wcag22'],
            'max_pages' => ['sometimes', 'integer', 'min:1', 'max:500'],
        ];
    }
}
