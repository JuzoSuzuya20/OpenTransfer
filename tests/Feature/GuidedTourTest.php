<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The guided tour is offered once to a member who has not seen it. The server keeps the date it was
 * seen: set by its own route, once, for members only, and never through the profile update.
 */
class GuidedTourTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    private function member(array $attributes = []): User
    {
        return User::factory()->create(array_merge(['admin' => false, 'active' => true, 'is_guest' => false, 'must_change_password' => false, 'email' => 'camille@ville.example'], $attributes));
    }

    public function test_a_member_has_not_seen_the_tour_yet(): void
    {
        // As read from the database, like the account of a real request (the factory leaves out the
        // columns it did not set)
        $user = $this->actingAs($this->member()->fresh(), 'api')->getJson('/api/users/me')->assertOk()->json('data.user');
        // Present and empty: a missing key would read as "never seen" by accident
        $this->assertArrayHasKey('tour_seen_at', $user);
        $this->assertNull($user['tour_seen_at']);
    }

    public function test_a_member_marks_the_tour_seen(): void
    {
        $member = $this->member();
        $this->actingAs($member, 'api')->postJson('/api/users/me/tour-seen')->assertOk();
        $this->assertNotNull($member->fresh()->tour_seen_at);
    }

    public function test_marking_it_again_keeps_the_first_date(): void
    {
        $member = $this->member();
        $this->travelTo('2026-12-03 09:00:00');
        $this->actingAs($member, 'api')->postJson('/api/users/me/tour-seen')->assertOk();
        $this->travelTo('2026-12-10 09:00:00');
        $this->actingAs($member, 'api')->postJson('/api/users/me/tour-seen')->assertOk();
        $this->assertSame('2026-12-03 09:00:00', $member->fresh()->tour_seen_at->format('Y-m-d H:i:s'));
    }

    public function test_the_guest_of_a_file_request_cannot_mark_it(): void
    {
        $guest = User::factory()->create(['is_guest' => true, 'active' => true, 'must_change_password' => false]);
        $this->actingAs($guest, 'api')->postJson('/api/users/me/tour-seen')->assertForbidden();
    }

    public function test_nobody_signed_in_cannot_mark_it(): void
    {
        $this->postJson('/api/users/me/tour-seen')->assertUnauthorized();
    }

    private function admin(): User
    {
        return User::factory()->create(['admin' => true, 'active' => true, 'is_guest' => false, 'must_change_password' => false, 'email' => 'admin@ville.example']);
    }

    public function test_an_admin_offers_the_tour_again_at_the_next_sign_in(): void
    {
        $member = $this->member();
        $member->forceFill(['tour_seen_at' => now()])->save();
        $this->actingAs($this->admin(), 'api')->putJson("/api/users/{$member->id}", ['offer_tour' => true])->assertOk();
        $this->assertNull($member->fresh()->tour_seen_at);
    }

    public function test_an_admin_unticks_it_for_a_member_who_never_saw_it(): void
    {
        $member = $this->member();
        $this->actingAs($this->admin(), 'api')->putJson("/api/users/{$member->id}", ['offer_tour' => false])->assertOk();
        $this->assertNotNull($member->fresh()->tour_seen_at);
    }

    public function test_a_box_left_unticked_keeps_the_date_it_was_seen(): void
    {
        $member = $this->member();
        $this->travelTo('2026-12-03 09:00:00');
        $member->forceFill(['tour_seen_at' => now()])->save();
        $this->travelTo('2026-12-10 09:00:00');
        $this->actingAs($this->admin(), 'api')->putJson("/api/users/{$member->id}", ['name' => 'Camille M.', 'offer_tour' => false])->assertOk();
        $this->assertSame('2026-12-03 09:00:00', $member->fresh()->tour_seen_at->format('Y-m-d H:i:s'));
    }

    public function test_the_edit_without_the_box_changes_nothing(): void
    {
        $member = $this->member();
        $member->forceFill(['tour_seen_at' => now()])->save();
        $this->actingAs($this->admin(), 'api')->putJson("/api/users/{$member->id}", ['name' => 'Camille M.'])->assertOk();
        $this->assertNotNull($member->fresh()->tour_seen_at);
    }

    public function test_a_member_cannot_offer_it_to_themselves_again(): void
    {
        $member = $this->member();
        $member->forceFill(['tour_seen_at' => now()])->save();
        $this->actingAs($member, 'api')->putJson('/api/users/me', ['offer_tour' => true])->assertOk();
        $this->assertNotNull($member->fresh()->tour_seen_at);
    }

    public function test_the_box_takes_a_yes_or_a_no_only(): void
    {
        $member = $this->member();
        $this->actingAs($this->admin(), 'api')->putJson("/api/users/{$member->id}", ['offer_tour' => 'demain'])->assertStatus(400);
    }

    public function test_the_admins_already_there_are_marked_as_having_seen_it(): void
    {
        // Until 1.6.1 the tour never opened by itself for an admin: their box starts unticked
        $admin = $this->admin();
        $member = $this->member();
        (require database_path('migrations/2026_12_03_000002_mark_tour_seen_for_existing_admins.php'))->up();
        $this->assertNotNull($admin->fresh()->tour_seen_at);
        $this->assertNull($member->fresh()->tour_seen_at);
    }

    public function test_an_admin_ticks_the_box_for_another_admin(): void
    {
        $other = User::factory()->create(['admin' => true, 'active' => true, 'is_guest' => false, 'must_change_password' => false, 'email' => 'dominique@ville.example']);
        $other->forceFill(['tour_seen_at' => now()])->save();
        $this->actingAs($this->admin(), 'api')->putJson("/api/users/{$other->id}", ['offer_tour' => true])->assertOk();
        $this->assertNull($other->fresh()->tour_seen_at);
    }

    public function test_an_admin_marks_their_own_tour_seen(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin, 'api')->postJson('/api/users/me/tour-seen')->assertOk();
        $this->assertNotNull($admin->fresh()->tour_seen_at);
    }

    public function test_the_profile_update_does_not_set_it(): void
    {
        $member = $this->member();
        $this->actingAs($member, 'api')->putJson('/api/users/me', ['name' => 'Camille M.', 'tour_seen_at' => '2020-01-01 00:00:00'])->assertOk();
        $this->assertNull($member->fresh()->tour_seen_at);
    }
}
