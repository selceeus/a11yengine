<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ScanActivityRequest extends FormRequest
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
            'timezone' => ['sometimes', 'required', 'timezone'],
        ];
    }

    public function messages(): array
    {
        return [
            'timezone.timezone' => 'The timezone must be a valid time zone identifier.',
        ];
    }
}
