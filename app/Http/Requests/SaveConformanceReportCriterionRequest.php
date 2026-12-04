<?php

namespace App\Http\Requests;

use App\Enums\ConformanceValue;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveConformanceReportCriterionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'conformance' => ['required', Rule::enum(ConformanceValue::class)],
            'remarks' => ['nullable', 'string', 'max:5000'],
        ];
    }
}
