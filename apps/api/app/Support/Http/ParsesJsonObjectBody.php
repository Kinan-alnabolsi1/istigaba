<?php

namespace App\Support\Http;

use JsonException;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

/** FormRequests whose contract body is a JSON object: anything else is 400 `malformed_request`. */
trait ParsesJsonObjectBody
{
    /** @return array<string|int, mixed> */
    private function jsonObjectBody(): array
    {
        $body = $this->getContent();
        if ($body === '') {
            return [];
        }
        if (! $this->isJson() || ! str_starts_with(ltrim($body), '{')) {
            throw new BadRequestHttpException;
        }
        try {
            /** @var array<string|int, mixed> $data */
            $data = json_decode($body, true, flags: JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new BadRequestHttpException;
        }

        return $data;
    }
}
