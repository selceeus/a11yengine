<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreCommandCenterScanRequest extends FormRequest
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
            'property_id' => ['required', 'integer', 'min:1'],
            'request_key' => ['required', 'uuid'],
            'preview_fingerprint' => ['required', 'string', 'size:64'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'property_id.required' => 'Select a property to scan.',
            'property_id.integer' => 'Select a valid property.',
            'property_id.min' => 'Select a valid property.',
            'request_key.required' => 'The scan request is missing its unique identifier.',
            'request_key.uuid' => 'The scan request identifier is invalid.',
            'preview_fingerprint.required' => 'Review the scan settings before starting.',
            'preview_fingerprint.size' => 'Review the scan settings before starting.',
        ];
    }
}
