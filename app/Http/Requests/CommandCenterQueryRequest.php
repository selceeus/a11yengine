<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CommandCenterQueryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<mixed>>
     */
    public function rules(): array
    {
        return [
            'kind' => ['required', Rule::in(['properties', 'active_issues', 'failed_scans'])],
            'property_id' => ['sometimes', 'integer', 'min:1'],
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'kind.required' => 'Select a supported query.',
            'kind.in' => 'Select a supported query.',
            'property_id.integer' => 'Select a valid property.',
            'property_id.min' => 'Select a valid property.',
            'search.string' => 'Enter a valid property search.',
            'search.max' => 'Keep the property search to 100 characters or fewer.',
        ];
    }
}
