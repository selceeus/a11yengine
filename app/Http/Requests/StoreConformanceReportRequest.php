<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreConformanceReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'property_id' => ['required', 'integer', 'exists:properties,id'],
            'product_name' => ['required', 'string', 'max:255'],
            'product_version' => ['nullable', 'string', 'max:100'],
            'evaluation_methods' => ['required', 'array', 'min:1', 'max:10'],
            'evaluation_methods.*' => ['required', 'string', 'max:255'],
            'evaluation_date' => ['required', 'date', 'before_or_equal:today'],
        ];
    }
}
