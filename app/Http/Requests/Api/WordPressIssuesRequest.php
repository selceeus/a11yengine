<?php

namespace App\Http\Requests\Api;

use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class WordPressIssuesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
            'search' => ['sometimes', 'nullable', 'string', 'max:100'],
            'severity' => ['sometimes', 'nullable', Rule::enum(IssueSeverity::class)],
            'status' => ['sometimes', 'nullable', Rule::in(IssueStatus::activeStatusValues())],
            'page_url' => ['sometimes', 'nullable', 'string', 'max:2048'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'per_page.max' => 'per_page may not exceed 50.',
            'status.in' => 'Only active statuses can be listed.',
        ];
    }
}
