<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreInsightMessageRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user()?->agency_id !== null
            && $this->user()->canManageAgency($this->user()->agency_id);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'question' => ['required', 'string', 'max:2000', 'regex:/\S/u'],
            'conversation_id' => ['nullable', 'integer', 'min:1'],
            'property_id' => [
                'nullable',
                'integer',
                Rule::exists('properties', 'id')->where('agency_id', $this->user()->agency_id),
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'question.required' => 'Enter a question about your agency properties.',
            'question.max' => 'Keep your question to 2,000 characters or fewer.',
            'question.regex' => 'Enter a question, not just whitespace.',
            'property_id.exists' => 'Choose a property belonging to your agency.',
        ];
    }
}
