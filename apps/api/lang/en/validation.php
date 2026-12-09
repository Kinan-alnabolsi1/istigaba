<?php

// Merged over the framework's English validation messages: only the API's own additions. The
// attribute names are needed because the fallback locale is Arabic.
return [
    'unknown_field' => 'The :attribute field is not allowed.',
    'empty_body' => 'Send at least one field.',
    'field_unit_required' => 'A field unit is required for the Field Unit Representative role.',
    'field_unit_not_allowed' => 'A field unit is allowed only for the Field Unit Representative role.',
    'setting_range' => 'The value must be a whole number from :min to :max.',

    'attributes' => [
        'value' => 'value',
        'role_id' => 'role',
        'field_unit_id' => 'field unit',
        'full_name' => 'full name',
        'email' => 'email',
        'phone' => 'phone',
        'password' => 'password',
        'current_password' => 'current password',
        'new_password' => 'new password',
        'refresh_token' => 'refresh token',
        'location_consent' => 'location consent',
        'location' => 'location',
        'location.latitude' => 'latitude',
        'location.longitude' => 'longitude',
        'report_type_id' => 'report type',
        'description' => 'report description',
        'location_text' => 'location description',
        'is_anonymous' => 'anonymity',
        'permission_ids' => 'permissions',
        'permission_ids.*' => 'permission',
    ],
];
