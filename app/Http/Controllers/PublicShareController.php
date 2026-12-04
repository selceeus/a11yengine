<?php

namespace App\Http\Controllers;

use App\Models\SharedLink;
use App\Services\ShareLinkService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class PublicShareController extends Controller
{
    public function show(Request $request, string $token, ShareLinkService $shareLinks): Response
    {
        $link = $this->findByToken($token);
        $this->ensureAvailable($link);

        if ($link->password_hash !== null && ! $request->session()->get($this->sessionKey($link), false)) {
            return Inertia::render('shared/show', [
                'report' => null,
                'requiresPassword' => true,
                'token' => $token,
            ]);
        }

        $link = $this->recordView($link);

        return Inertia::render('shared/show', [
            'report' => $shareLinks->publicReport($link),
            'requiresPassword' => false,
            'token' => $token,
        ]);
    }

    public function verifyPassword(Request $request, string $token): RedirectResponse
    {
        $link = $this->findByToken($token);
        $this->ensureAvailable($link);
        abort_if($link->password_hash === null, 404);

        $validated = $request->validate([
            'password' => ['required', 'string', 'max:255'],
        ]);

        if (! Hash::check($validated['password'], $link->password_hash)) {
            throw ValidationException::withMessages([
                'password' => 'That password is incorrect.',
            ]);
        }

        $request->session()->put($this->sessionKey($link), true);

        return redirect()->route('share.show', ['token' => $token]);
    }

    private function findByToken(string $token): SharedLink
    {
        $tokenHash = hash('sha256', $token);
        $link = SharedLink::query()->where('token_hash', $tokenHash)->firstOrFail();
        abort_unless(hash_equals($link->token_hash, $tokenHash), 404);

        return $link;
    }

    private function ensureAvailable(SharedLink $link): void
    {
        abort_if(
            $link->revoked_at !== null
                || ($link->expires_at !== null && $link->expires_at->isPast())
                || ($link->max_views !== null && $link->view_count >= $link->max_views),
            404,
        );
    }

    private function recordView(SharedLink $link): SharedLink
    {
        return DB::transaction(function () use ($link): SharedLink {
            $lockedLink = SharedLink::query()->lockForUpdate()->findOrFail($link->id);
            $this->ensureAvailable($lockedLink);
            $lockedLink->forceFill([
                'view_count' => $lockedLink->view_count + 1,
                'last_viewed_at' => now(),
            ])->save();

            return $lockedLink;
        });
    }

    private function sessionKey(SharedLink $link): string
    {
        return 'shared_link.authorized.'.$link->id;
    }
}
