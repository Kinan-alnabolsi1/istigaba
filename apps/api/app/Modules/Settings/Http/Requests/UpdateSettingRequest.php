<?php

namespace App\Modules\Settings\Http\Requests;

use App\Modules\Settings\Enums\SettingKey;
use App\Support\Http\RejectsUnknownFields;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

/**
 * updateSetting (FR-036). `value` is text in the contract; every current key holds a canonical integer
 * string (no sign, no leading zero, no decimals) within the key's range (S2 Q10). An unknown key gets
 * only the base rules here and a 404 from the action.
 */
final class UpdateSettingRequest extends FormRequest
{
    use RejectsUnknownFields;

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $key = SettingKey::tryFrom((string) $this->route('key'));
        $rules = ['required', 'string', 'regex:/^(0|[1-9][0-9]*)$/'];

        if ($key !== null) {
            $rules[] = function (string $attribute, mixed $value, Closure $fail) use ($key): void {
                $number = (int) $value;
                if ($number < $key->min() || $number > $key->max()) {
                    $fail((string) __('validation.setting_range', ['min' => $key->min(), 'max' => $key->max()]));
                }
            };
        }

        return ['value' => $rules];
    }

    public function value(): string
    {
        return (string) $this->input('value');
    }
}
