<?php

namespace App\Http\Requests;

use App\Enums\ScanJourneyAction;
use App\Models\Property;
use App\Services\CrawlerRunner;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

abstract class ScanJourneyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    protected function stepRules(string $presence): array
    {
        return [
            'steps' => array_values(array_unique([$presence, 'required', 'array', 'list', 'min:1'])),
            'steps.*' => ['array:id,label,url,action,selector,value,is_sensitive,audit_after,timeout_ms,clear_value'],
            'steps.*.id' => ['sometimes', 'integer', 'distinct'],
            'steps.*.label' => ['required', 'string', 'max:255'],
            'steps.*.action' => ['sometimes', 'required', Rule::enum(ScanJourneyAction::class)],
            'steps.*.url' => ['nullable', 'url', 'max:2048'],
            'steps.*.selector' => ['nullable', 'string', 'max:1000'],
            'steps.*.value' => ['nullable', 'string', 'max:4096'],
            'steps.*.is_sensitive' => ['sometimes', 'boolean'],
            'steps.*.audit_after' => ['sometimes', 'boolean'],
            'steps.*.timeout_ms' => ['sometimes', 'integer', 'min:1000', 'max:60000'],
            'steps.*.clear_value' => ['sometimes', 'boolean'],
            'actions_acknowledged' => ['sometimes', 'boolean'],
        ];
    }

    protected function validateActionSteps(Validator $validator, ?Property $property): void
    {
        $steps = $this->input('steps');
        if (! is_array($steps) || $validator->errors()->has('steps')) {
            return;
        }

        $hasActions = collect($steps)->contains(function (mixed $step): bool {
            if (! is_array($step) || ! is_string($step['action'] ?? null)) {
                return false;
            }

            $action = ScanJourneyAction::tryFrom($step['action']);

            return $action !== null && $action !== ScanJourneyAction::Visit;
        });

        if ($hasActions) {
            if (! $this->boolean('actions_acknowledged')) {
                $validator->errors()->add('actions_acknowledged', 'Acknowledge that journey actions can change the live site.');
            }

            if (($steps[0]['action'] ?? ScanJourneyAction::Visit->value) !== ScanJourneyAction::Visit->value) {
                $validator->errors()->add('steps', 'An interactive journey must start with a visit.');
            }

            if (! collect($steps)->contains(fn (mixed $step): bool => is_array($step) && (! array_key_exists('audit_after', $step) || (bool) $step['audit_after']))) {
                $validator->errors()->add('steps', 'At least one journey step must be audited.');
            }
        }

        foreach ($steps as $index => $step) {
            if (! is_array($step)) {
                continue;
            }

            $actionName = $step['action'] ?? ScanJourneyAction::Visit->value;
            $action = is_string($actionName) ? ScanJourneyAction::tryFrom($actionName) : null;
            if ($action === null) {
                continue;
            }

            if ($action === ScanJourneyAction::Visit) {
                if (blank($step['url'] ?? null)) {
                    $validator->errors()->add("steps.{$index}.url", 'A visit requires a URL.');
                } elseif (
                    $hasActions
                    && $property !== null
                    && is_string($step['url'])
                    && ! $validator->errors()->has("steps.{$index}.url")
                    && ! app(CrawlerRunner::class)->sameOrigin($step['url'], $property->base_url)
                ) {
                    $validator->errors()->add("steps.{$index}.url", 'Interactive journey visits must use the property origin.');
                }
            } elseif (blank($step['selector'] ?? null)) {
                $validator->errors()->add("steps.{$index}.selector", 'This action requires a selector.');
            }

            if (
                $action === ScanJourneyAction::Check
                && isset($step['value'])
                && ! in_array($step['value'], ['true', 'false'], true)
            ) {
                $validator->errors()->add("steps.{$index}.value", 'Choose whether the control should be checked or unchecked.');
            }

            if (($step['clear_value'] ?? false) && $action !== ScanJourneyAction::Fill) {
                $validator->errors()->add("steps.{$index}.clear_value", 'Only a fill action can clear a field.');
            }
        }
    }
}
