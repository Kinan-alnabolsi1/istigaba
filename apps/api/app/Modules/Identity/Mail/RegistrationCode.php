<?php

namespace App\Modules\Identity\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

final class RegistrationCode extends Mailable
{
    public function __construct(public readonly string $code) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'استجابة | رمز تأكيد البريد — Verify your email');
    }

    public function content(): Content
    {
        return new Content(view: 'emails.registration-code');
    }
}
