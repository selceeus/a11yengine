<?php

namespace App\Http\Requests;

use App\Models\ScanJourney;
use Illuminate\Validation\Validator;

class UpdateScanJourneyRequest extends ScanJourneyRequest
{
    public function rules(): array
    {
        return array_merge([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string'],
        ], $this->stepRules('sometimes'));
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->has('steps.*.id')) {
                    $validator->errors()->add('steps', 'Some journey steps are invalid. Reload this page and try again.');
                }

                $journey = $this->route('scanJourney');
                $this->validateActionSteps($validator, $journey instanceof ScanJourney ? $journey->property : null);
            },
        ];
    }
}
