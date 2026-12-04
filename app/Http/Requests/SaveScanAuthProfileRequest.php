<?php

namespace App\Http\Requests;

use App\Enums\ScanAuthType;
use App\Models\ScanAuthProfile;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveScanAuthProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $profile = $this->route('profile_id')
            ? $this->route('property')->authProfiles()->find($this->route('profile_id'))
            : null;
        $sameType = $profile instanceof ScanAuthProfile
            && $profile->type->value === $this->input('type');
        $requiredWhenChanging = $sameType ? 'nullable' : 'required';
        $needsCredentials = in_array($this->input('type'), [
            ScanAuthType::Basic->value,
            ScanAuthType::FormLogin->value,
        ], true);

        return [
            'name' => ['required', 'string', 'max:100'],
            'type' => ['required', Rule::enum(ScanAuthType::class)],
            'is_active' => ['required', 'boolean'],
            'read_only_acknowledged' => ['accepted'],
            'username' => [$needsCredentials ? $requiredWhenChanging : 'nullable', 'string', 'max:255'],
            'password' => [$needsCredentials ? $requiredWhenChanging : 'nullable', 'string', 'max:4096'],
            'login_url' => ['required_if:type,form_login', 'nullable', 'url', 'max:2048'],
            'username_selector' => ['required_if:type,form_login', 'nullable', 'string', 'max:255'],
            'password_selector' => ['required_if:type,form_login', 'nullable', 'string', 'max:255'],
            'submit_selector' => ['required_if:type,form_login', 'nullable', 'string', 'max:255'],
            'success_selector' => ['nullable', 'string', 'max:255'],
            'success_url_pattern' => ['nullable', 'string', 'max:255'],
            'headers_json' => [$this->jsonRule('header', $sameType), 'nullable', 'json', 'max:65535'],
            'cookies_json' => [$this->jsonRule('cookie', $sameType), 'nullable', 'json', 'max:65535'],
            'storage_state_json' => [$this->jsonRule('storage_state', $sameType), 'nullable', 'json', 'max:65535'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($this->input('type') !== ScanAuthType::FormLogin->value) {
                    return;
                }

                if (blank($this->input('success_selector')) && blank($this->input('success_url_pattern'))) {
                    $validator->errors()->add('success_selector', 'Provide a success selector or URL pattern.');
                }

                $property = $this->route('property');
                $base = parse_url($property->base_url);
                $login = parse_url((string) $this->input('login_url'));
                if (! $this->sameOrigin($base, $login)) {
                    $validator->errors()->add('login_url', 'The login URL must use the property’s origin.');
                }
            },
            function (Validator $validator): void {
                foreach ([
                    'headers_json' => 'headers',
                    'cookies_json' => 'cookies',
                    'storage_state_json' => 'storage_state',
                ] as $field => $kind) {
                    if (blank($this->input($field)) || $validator->errors()->has($field)) {
                        continue;
                    }

                    $decoded = json_decode($this->input($field), true);
                    $valid = match ($kind) {
                        'headers' => is_array($decoded) && ! array_is_list($decoded) && $this->validHeaders($decoded),
                        'cookies' => is_array($decoded) && array_is_list($decoded) && $this->validCookies($decoded),
                        'storage_state' => is_array($decoded)
                            && isset($decoded['cookies'], $decoded['origins'])
                            && is_array($decoded['cookies'])
                            && is_array($decoded['origins']),
                    };

                    if (! $valid) {
                        $validator->errors()->add($field, "The {$kind} JSON has an invalid structure.");
                    }
                }
            },
        ];
    }

    private function jsonRule(string $type, bool $sameType): string
    {
        return $this->input('type') === $type && ! $sameType
            ? 'required'
            : 'sometimes';
    }

    /**
     * @param  array<string, mixed>|false  $base
     * @param  array<string, mixed>|false  $target
     */
    private function sameOrigin(array|false $base, array|false $target): bool
    {
        if (! is_array($base) || ! is_array($target)) {
            return false;
        }

        $baseScheme = strtolower($base['scheme'] ?? '');
        $targetScheme = strtolower($target['scheme'] ?? '');
        $defaultPorts = ['http' => 80, 'https' => 443];
        $basePort = $base['port'] ?? ($defaultPorts[$baseScheme] ?? null);
        $targetPort = $target['port'] ?? ($defaultPorts[$targetScheme] ?? null);

        return $baseScheme === $targetScheme
            && strtolower($base['host'] ?? '') === strtolower($target['host'] ?? '')
            && $basePort === $targetPort;
    }

    /**
     * @param  array<string, mixed>  $headers
     */
    private function validHeaders(array $headers): bool
    {
        foreach ($headers as $name => $value) {
            if (
                ! is_string($name)
                || ! preg_match('/^[!#$%&\'*+.^_`|~0-9A-Za-z-]+$/', $name)
                || in_array(strtolower($name), ['host', 'content-length', 'cookie', 'authorization'], true)
                || ! is_string($value)
                || preg_match('/[\r\n]/', $value)
            ) {
                return false;
            }
        }

        return $headers !== [];
    }

    /**
     * @param  array<int, mixed>  $cookies
     */
    private function validCookies(array $cookies): bool
    {
        if ($cookies === []) {
            return false;
        }

        foreach ($cookies as $cookie) {
            if (
                ! is_array($cookie)
                || ! is_string($cookie['name'] ?? null)
                || ! preg_match('/^[!#$%&\'*+.^_`|~0-9A-Za-z-]+$/', $cookie['name'])
                || ! is_string($cookie['value'] ?? null)
                || preg_match('/[\r\n]/', $cookie['value'])
            ) {
                return false;
            }
        }

        return true;
    }
}
