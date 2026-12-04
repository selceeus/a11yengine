<?php

namespace App\Http\Requests;

use App\Models\Property;
use Illuminate\Validation\Validator;

class StoreScanJourneyRequest extends ScanJourneyRequest
{
    public function rules(): array
    {
        return array_merge([
            'name' => ['required', 'string', 'max:255'],
            'property_id' => ['required', 'integer', 'exists:properties,id'],
            'description' => ['sometimes', 'nullable', 'string'],
        ], $this->stepRules('required'));
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isEmpty()) {
                    $user = $this->user();
                    if ($user && ! $user->canEditProperty((int) $this->input('property_id'))) {
                        $validator->errors()->add('property_id', 'You do not have permission to create journeys for this property.');
                    }
                }

                $property = $validator->errors()->has('property_id')
                    ? null
                    : Property::query()->find($this->input('property_id'));
                $this->validateActionSteps($validator, $property);
            },
        ];
    }
}
