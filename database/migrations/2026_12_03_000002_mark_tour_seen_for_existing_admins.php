<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Until 1.6.1 the guided tour never opened by itself for an admin. From 1.6.2 it does when the box
// of the account says so (Administration > Users): the admins already there start as having seen
// it, so nothing changes for them until an admin ticks their box.
return new class extends Migration
{
    public function up(): void
    {
        DB::table('users')->where('admin', true)->whereNull('tour_seen_at')->update(['tour_seen_at' => now()]);
    }

    public function down(): void
    {
        // Which admins had not seen it is not kept: nothing to undo
    }
};
