<?php

namespace App\Http\Controllers;

use App\Support\RefreshCookie;
use App\Support\SessionLifetime;
use App\Support\SessionRevocation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;
use Illuminate\Support\Facades\Password as PasswordFacade;
use App\Models\User;
use App\Models\ReverseShareInvite;
use Illuminate\Support\Facades\Hash;
use App\Mail\accountCreatedMail;
use App\Jobs\sendEmail;
use Illuminate\Support\Str;

class UsersController extends Controller
{
  //get the current user
  public function me()
  {
    $user = Auth::user();

    if (!$user) {
      return response()->json([
        'status' => 'error',
        'message' => 'Unauthorized'
      ], 401);
    }

  
    $user->linked_accounts = $user->authProviders->map(function ($provider) {
      return [
        'id' => $provider->id,
        'name' => $provider->name,
        'provider_user_id' => $provider->pivot->provider_user_id,
        'provider_email' => $provider->pivot->provider_email,
      ];
    });

    unset($user->authProviders);

    // What the profile offers to change (App\Services\AccountPolicy)
    $user->account = app(\App\Services\AccountPolicy::class)->forUser($user);

    // A guest drops files for one request: who asks, what for and until when. By link, this is
    // the only place the message of the member reaches them.
    if ($user->is_guest && $user->invite) {
      $user->request = [
        'from' => $user->invite->user?->name,
        'avatar_seed' => $user->invite->user?->avatar_seed,
        'message' => $user->invite->message,
        'expires_at' => $user->invite->expires_at,
      ];
    }
    unset($user->invite);

    return response()->json([
      'status' => 'success',
      'message' => 'User fetched successfully',
      'data' => [
        'user' => $user,
      ]
    ]);
  }

  // The member saw the guided tour (passed or finished it): it is no longer offered by itself. The
  // first date stays; the tour started again from the profile changes nothing.
  public function markTourSeen(): \Illuminate\Http\JsonResponse
  {
    $user = Auth::user();

    if ($user->tour_seen_at === null) {
      $user->forceFill(['tour_seen_at' => now()])->save();
    }

    return response()->json([
      'status' => 'success',
      'message' => 'Tour marked as seen',
      'data' => [
        'tour_seen_at' => $user->tour_seen_at,
      ]
    ]);
  }

  //unlink a provider from current user
  public function unlinkProvider($providerId)
  {
    $user = Auth::user();
    
    if (!$user) {
      return response()->json([
        'status' => 'error',
        'message' => 'Unauthorized'
      ], 401);
    }
    
    // Check if provider exists and is linked to user
    $linkedProvider = $user->authProviders()->where('auth_provider_id', $providerId)->first();
    if (!$linkedProvider) {
      return response()->json([
        'status' => 'error',
        'message' => 'Provider not linked to this account'
      ], 404);
    }
    
    // The link is the way in of an account of the organisation, or an admin turned unlinking off
    $policy = app(\App\Services\AccountPolicy::class);
    if (!$policy->canUnlinkProviders($user)) {
      return $policy->refusal($user);
    }

    // Check if this is the only authentication method
    if ($user->authProviders()->count() <= 1 && !$user->password) {
      return response()->json([
        'status' => 'error',
        'message' => 'Cannot unlink the only authentication method. Please set a password first.'
      ], 400);
    }
    
    try {
      $user->authProviders()->detach($providerId);
      return response()->json([
        'status' => 'success', 
        'message' => 'Provider unlinked successfully'
      ]);
    } catch (\Exception $e) {
      \Log::error('Failed to unlink provider', ['error' => $e->getMessage()]);
      return response()->json([
        'status' => 'error',
        'message' => 'Failed to unlink provider'
      ], 500);
    }
  }

  //update the current user
  public function updateMe(Request $request)
  {

    $user = Auth::user();

    // The address of an account of the organisation is the one of its identity provider
    if ($request->filled('email') && strcasecmp($request->input('email'), $user->email) !== 0
      && app(\App\Services\SsoPolicy::class)->forbidsPassword($user)) {
      return \App\Services\SsoPolicy::refusal();
    }

    // The password of an account of the organisation is its identity provider, or an admin turned
    // the change off (App\Services\AccountPolicy)
    $policy = app(\App\Services\AccountPolicy::class);
    if ($request->has('password') && !$policy->canChangePassword($user)) {
      return $policy->refusal($user);
    }

    // A new address is proved with a code sent to it (EmailChangeController), never set here
    if ($request->filled('email') && strcasecmp($request->input('email'), $user->email) !== 0) {
      return response()->json([
        'status' => 'error',
        'code' => 'email_change_needs_code',
        'message' => 'A new address is confirmed with the code sent to it',
      ], 409);
    }

    $validator = Validator::make($request->all(), [
      'password' => ['sometimes', 'confirmed', Password::min(8)],
      'current_password' => [
        'required_with:password',
        function ($attribute, $value, $fail) {
          if (!Hash::check($value, Auth::user()->password)) {
            $fail('The current password is incorrect.');
          }
        },
      ],
      'email' => ['email', 'unique:users,email,' . $user->id],
      'name' => ['string', 'max:255'],
      'language' => ['nullable', \Illuminate\Validation\Rule::in(\App\Support\Locales::SUPPORTED)],
    ]);

    $unsetMustChangePassword = false;
    if ($request->has('password')) {
      $unsetMustChangePassword = true;
    }

    if ($validator->fails()) {
      return response()->json(
        [
          'status' => 'error',
          'message' => 'Validation failed',
          'data' => [
            'errors' => $validator->errors()
          ]
        ],
        400
      );
    }

    try {
      $user->update($validator->validated());

      if ($unsetMustChangePassword) {
        $user->must_change_password = false;
        $user->save();
      }

      $response = response()->json([
        'status' => 'success',
        'message' => 'Profile updated successfully',
        'data' => [
          'user' => $user
        ]
      ]);

      // A new password ends the other sessions (SessionRevocation); this one goes on with a
      // session of its own, from now (the page renews its access token with it)
      if ($request->filled('password')) {
        SessionRevocation::end($user);
        $signedInAt = now()->getTimestamp();
        $minutes = SessionLifetime::minutesLeft($signedInAt);
        $refreshToken = Auth::claims(['amr' => 'pwd', SessionLifetime::CLAIM => $signedInAt])->setTTL($minutes)->tokenById($user->id);
        $response->withCookie(RefreshCookie::make($refreshToken, $minutes));
      }

      return $response;
    } catch (\Exception $e) {
      return response()->json(
        ['status' => 'error', 'message' => 'Failed to update profile'],
        500
      );
    }
  }


  //get all users
  public function index()
  {
    $users = User::where('is_guest', false)->withExists('passkeys')->get();

    return response()->json([
      'status' => 'success',
      'message' => 'Users fetched successfully',
      'data' => [
        'users' => $users
      ]
    ]);
  }

  //create a new user
  public function create(Request $request)
  {
    $validator = Validator::make($request->all(), [
      'email' => ['required', 'email', 'unique:users,email'],
      'name' => ['required', 'string', 'max:255'],
      'admin' => ['boolean']
    ]);

    if ($validator->fails()) {
      return response()->json(
        [
          'status' => 'error',
          'message' => 'Validation failed',
          'data' => [
            'errors' => $validator->errors()
          ]
        ],
        400
      );
    }

    try {
      $user = (new User())->forceFill([
        'email' => $request->email,
        'name' => $request->name,
        'admin' => (bool) $request->admin,
        'password' => Hash::make(Str::random(20)),
        'active' => true,
        'must_change_password' => false,
      ]);
      $user->save();

      // Migrate any existing reverse share invites to the new user
      // This is in its own try-catch so it doesn't prevent the password email from being sent
      try {
        $existingInvites = ReverseShareInvite::where('recipient_email', $user->email)->get();
        foreach ($existingInvites as $invite) {
          // Delete the old guest user if it exists
          if ($invite->guestUser && $invite->guestUser->is_guest) {
            $invite->guestUser->delete();
          }
          // Point the invite to the new real user
          $invite->guest_user_id = $user->id;
          $invite->save();
        }
      } catch (\Exception $e) {
        \Log::warning('Failed to migrate reverse share invites for user ' . $user->email . ': ' . $e->getMessage());
        // Continue anyway - user creation and password email are more important
      }

      $token = PasswordFacade::createToken($user);

      sendEmail::dispatch($user->email, accountCreatedMail::class, ['token' => $token, 'user' => $user]);

      return response()->json([
        'status' => 'success',
        'message' => 'User created successfully',
        'data' => [
          'user' => $user
        ]
      ]);
    } catch (\Exception $e) {
      return response()->json(
        ['status' => 'error', 'message' => 'Failed to create user'],
        500
      );
    }
  }

  //update a user
  public function update(Request $request, $id)
  {
    $user = User::find($id);

    if (!$user) {
      return response()->json(
        ['status' => 'error', 'message' => 'User not found'],
        404
      );
    }

    $validator = Validator::make($request->all(), [
      'password' => ['confirmed', Password::min(8)],
      'email' => ['email', 'unique:users,email,' . $user->id],
      'name' => ['string', 'max:255'],
      'must_change_password' => ['boolean'],
      'admin' => ['boolean'],
      // Offer the guided tour again at the next sign-in (ticked) or not (unticked): not a column
      'offer_tour' => ['boolean'],
    ]);

    if ($validator->fails()) {
      return response()->json(
        [
          'status' => 'error',
          'message' => 'Validation failed',
          'data' => [
            'errors' => $validator->errors()
          ]
        ],
        400
      );
    }

    try {
      // Admin-only route: the validated keys include the admin and must_change_password flags
      $changes = $validator->validated();
      $offerTour = array_key_exists('offer_tour', $changes) ? filter_var($changes['offer_tour'], FILTER_VALIDATE_BOOLEAN) : null;
      unset($changes['offer_tour']);
      $user->forceFill($changes);
      // Ticked: the tour opens again at the next sign-in. Unticked: seen, keeping the first date.
      if ($offerTour === true) {
        $user->tour_seen_at = null;
      } elseif ($offerTour === false && $user->tour_seen_at === null) {
        $user->tour_seen_at = now();
      }
      $user->save();
      // A password set by an admin ends the sessions of the account
      if ($request->filled('password')) {
        SessionRevocation::end($user);
      }

      return response()->json([
        'status' => 'success',
        'message' => 'User updated successfully',
        'data' => [
          'user' => $user
        ]
      ]);
    } catch (\Exception $e) {
      return response()->json(
        ['status' => 'error', 'message' => 'Failed to update user'],
        500
      );
    }
  }

  //delete a user
  public function delete($id)
  {
    $user = User::find($id);

    if (!$user) {
      return response()->json(
        ['status' => 'error', 'message' => 'User not found'],
        404
      );
    }

    try {
      // Collect guest users to delete (from invites created by this user)
      $guestUsersToDelete = [];
      $invitesCreatedByUser = ReverseShareInvite::where('user_id', $user->id)->get();
      foreach ($invitesCreatedByUser as $invite) {
        if ($invite->guest_user_id) {
          $guestUser = User::find($invite->guest_user_id);
          if ($guestUser && $guestUser->is_guest) {
            $guestUsersToDelete[] = $guestUser;
          }
        }
      }

      // Delete all invites created by this user first (removes FK references to guest users)
      ReverseShareInvite::where('user_id', $user->id)->delete();

      // Set guest_user_id to null where this user is the guest
      ReverseShareInvite::where('guest_user_id', $user->id)->update(['guest_user_id' => null]);

      // Now safely delete the guest users
      foreach ($guestUsersToDelete as $guestUser) {
        // Clean up any invites where this guest is referenced
        ReverseShareInvite::where('guest_user_id', $guestUser->id)->update(['guest_user_id' => null]);
        // Clean up guest user's data (shares, files, downloads)
        $this->cleanupUserData($guestUser);
        $guestUser->delete();
      }

      // Clean up all the user's data (shares, files, downloads)
      $this->cleanupUserData($user);

      $user->delete();

      return response()->json([
        'status' => 'success',
        'message' => 'User deleted successfully'
      ]);
    } catch (\Exception $e) {
      \Log::error('Error deleting user ' . $user->id . ': ' . $e->getMessage());
      return response()->json(
        ['status' => 'error', 'message' => 'Failed to delete user'],
        500
      );
    }
  }

  /**
   * Clean up all data associated with a user (shares, files, downloads)
   */
  private function cleanupUserData(User $user)
  {
    // Get all shares belonging to this user
    $shares = $user->shares;

    foreach ($shares as $share) {
      // Delete download records for this share
      \App\Models\Download::where('share_id', $share->id)->delete();

      // Delete file records for this share
      \App\Models\File::where('share_id', $share->id)->delete();

      // Clean up the actual files on disk (suppress email notifications)
      $share->cleanFiles(true);

      // Delete the share record
      $share->delete();
    }
  }

  //force reset a user's password
  public function forceResetPassword($id)
  {
    $currentUser = Auth::user();
    $user = User::find($id);

    if (!$user) {
      return response()->json(
        ['status' => 'error', 'message' => 'User not found'],
        404
      );
    }

    // Don't allow admins to force reset their own password through this endpoint
    if ($currentUser->id === $user->id) {
      return response()->json(
        ['status' => 'error', 'message' => 'Cannot force reset your own password'],
        400
      );
    }

    try {
      // Set a random password to invalidate the current one
      $user->password = Hash::make(Str::random(64));
      $user->must_change_password = true;
      // Forced to choose another password: whoever held a session of it loses it
      $user->sessions_valid_from = now();
      $user->remember_token = null;
      $user->save();

      // Send password reset email
      $token = PasswordFacade::createToken($user);
      sendEmail::dispatch($user->email, \App\Mail\passwordResetMail::class, ['token' => $token, 'user' => $user]);

      return response()->json([
        'status' => 'success',
        'message' => 'Password reset forced successfully. User will receive an email to set a new password.'
      ]);
    } catch (\Exception $e) {
      \Log::error('Error forcing password reset for user ' . $user->id . ': ' . $e->getMessage());
      return response()->json(
        ['status' => 'error', 'message' => 'Failed to force password reset'],
        500
      );
    }
  }


  //create the first user
  public function createFirstUser(Request $request)
  {
    $validator = Validator::make($request->all(), [
      'password' => ['required', 'confirmed', Password::min(8)],
      'email' => ['required', 'email', 'unique:users,email'],
      'name' => ['required', 'string', 'max:255'],
    ]);

    if ($validator->fails()) {
      return response()->json(
        [
          'status' => 'error',
          'message' => 'Validation failed',
          'data' => [
            'errors' => $validator->errors()

          ]
        ],
        400
      );
    }

    try {
      $user = (new User())->forceFill([
        'name' => $request->name,
        'email' => $request->email,
        'password' => Hash::make($request->password),
        'admin' => true,
        'active' => true,
        'must_change_password' => false,
      ]);
      $user->save();

      return response()->json([
        'status' => 'success',
        'message' => 'First user created successfully',
        'data' => [
          'user' => $user
        ]
      ]);
    } catch (\Exception $e) {
      return response()->json(
        ['status' => 'error', 'message' => 'Failed to create first user'],
        500
      );
    }
  }
}
