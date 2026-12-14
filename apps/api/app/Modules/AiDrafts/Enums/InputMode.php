<?php

namespace App\Modules\AiDrafts\Enums;

/** ERD `input_mode`. */
enum InputMode: string
{
    case Text = 'text';
    case Voice = 'voice';
}
