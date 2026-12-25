<?php

namespace App\Modules\Identity\Actions;

use Illuminate\Support\Facades\DB;

final class GetChatDisplayNamesAction
{
    /**
     * @param  list<string>  $ids  Only senders whose names may appear on the dispatcher surface.
     * @return array<string,string>
     */
    public function handle(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        /** @var array<string,string> $names */
        $names = DB::table('users')->whereIn('id', $ids)->pluck('full_name', 'id')->all();

        return $names;
    }
}
