<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AuditTrendRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'days' => ['sometimes', 'required', 'integer', Rule::in([7, 30, 90])],
            'scan_history_range' => ['sometimes', 'required', Rule::in(['all', 'window'])],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'days.required' => 'Select a time window of 7, 30, or 90 days.',
            'days.integer' => 'The time window must be a whole number of days.',
            'days.in' => 'days must be 7, 30, or 90.',
            'scan_history_range.required' => 'Select all history or the current time window.',
            'scan_history_range.in' => 'Select all history or the current time window.',
        ];
    }
}
