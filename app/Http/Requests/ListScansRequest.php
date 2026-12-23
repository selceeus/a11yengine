<?php

namespace App\Http\Requests;

use App\Enums\ScanStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ListScansRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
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
            'search' => ['nullable', 'string', 'max:255'],
            'property' => ['sometimes', 'string', 'regex:/^(all|unknown|[1-9][0-9]*)$/'],
            'status' => ['sometimes', Rule::in(['all', ...array_column(ScanStatus::cases(), 'value')])],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'search.string' => 'Enter a valid property search.',
            'search.max' => 'Keep the property search to 255 characters or fewer.',
            'property.string' => 'Select a valid property filter.',
            'property.regex' => 'Select a valid property filter.',
            'status.in' => 'Select a valid scan status.',
        ];
    }
}
