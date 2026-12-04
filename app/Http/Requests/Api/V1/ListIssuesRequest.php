<?php

namespace App\Http\Requests\Api\V1;

use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ListIssuesRequest extends FormRequest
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
            'property' => ['sometimes', 'string', 'max:255'],
            'status' => ['sometimes', Rule::enum(IssueStatus::class)],
            'severity' => ['sometimes', Rule::enum(IssueSeverity::class)],
            'wcag' => ['sometimes', 'string', 'max:32'],
            'updated_since' => ['sometimes', 'date'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }
}
