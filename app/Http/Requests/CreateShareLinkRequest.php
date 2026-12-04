<?php

namespace App\Http\Requests;

use App\Enums\ShareableReportType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CreateShareLinkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'report_type' => ['required', Rule::in(ShareableReportType::values())],
            'report_id' => ['required', 'integer', 'min:1'],
            'expires_at' => ['nullable', 'date_format:Y-m-d', 'after:today'],
            'password' => ['nullable', 'string', 'min:12', 'max:255'],
            'max_views' => ['nullable', 'integer', 'min:1', 'max:1000000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'expires_at.after' => 'The expiry date must be in the future.',
            'password.min' => 'The share password must be at least 12 characters.',
            'max_views.max' => 'The view limit cannot exceed 1,000,000.',
        ];
    }
}
