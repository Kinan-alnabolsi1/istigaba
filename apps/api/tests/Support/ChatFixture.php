<?php

namespace Tests\Support;

use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class ChatFixture
{
    public User $citizen;

    public User $dispatcher;

    public string $id;

    public function __construct()
    {
        seedIdentity();
        $this->citizen = userWithRole(Role::CITIZEN, ['full_name' => 'Citizen Canary']);
        $this->dispatcher = userWithRole(Role::DISPATCHER, ['full_name' => 'Dispatcher Canary']);
        $this->id = $this->report();
    }

    public function report(bool $anonymous = true, string $source = 'manual'): string
    {
        $id = (string) Str::uuid();
        $type = DB::table('report_types')->insertGetId(['name' => 'Fire '.$id, 'category' => 'Test', 'responsible_authority' => 'Test']);
        DB::table('reports')->insert(['id' => $id, 'reporter_id' => $this->citizen->id, 'report_type_id' => $type, 'source' => $source, 'current_status' => 'received', 'is_anonymous' => $anonymous, 'created_at' => now(), 'updated_at' => now()]);

        return $id;
    }

    public function path(string $audience = 'me', ?string $id = null): string
    {
        return '/api/v1/'.$audience.'/reports/'.($id ?? $this->id).'/chat-messages';
    }

    public function revoke(): void
    {
        DB::table('role_permissions')->where('role_id', roleIdOf(Role::DISPATCHER))->where('permission_id', DB::table('permissions')->where('code', 'chat.use')->value('id'))->delete();
    }
}
