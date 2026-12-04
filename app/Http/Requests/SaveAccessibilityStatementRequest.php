<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SaveAccessibilityStatementRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('property')) ?? false;
    }

    public function rules(): array
    {
        return [
            'commitment' => ['required', 'string', 'max:5000'],
            'known_limitations' => ['nullable', 'string', 'max:20000'],
            'feedback_email' => ['nullable', 'required_without:feedback_url', 'email', 'max:254'],
            'feedback_url' => ['nullable', 'required_without:feedback_email', 'url:http,https', 'max:2048'],
            'assessment_approach' => ['required', 'string', 'max:5000'],
            'assessment_date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
        ];
    }

    public function messages(): array
    {
        return [
            'feedback_email.required_without' => 'Provide a feedback email address or a feedback form URL.',
            'feedback_url.required_without' => 'Provide a feedback form URL or a feedback email address.',
            'assessment_date.before_or_equal' => 'The assessment date cannot be in the future.',
        ];
    }
}
