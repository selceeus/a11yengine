<?php

namespace App\Http\Controllers;

use App\Enums\ActivityLogEvent;
use App\Enums\ShareableReportType;
use App\Http\Requests\CreateShareLinkRequest;
use App\Models\SharedLink;
use App\Services\ActivityLogger;
use App\Services\ShareLinkService;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class ShareLinkController extends Controller
{
    public function store(CreateShareLinkRequest $request, ShareLinkService $shareLinks): RedirectResponse
    {
        $type = ShareableReportType::fromValue($request->validated('report_type'));
        abort_if($type === null, 422, 'This report type cannot be shared.');

        $report = $shareLinks->findForManagement(
            $request->user(),
            $type,
            (int) $request->validated('report_id'),
        );

        abort_unless($type->isReady($report), 422, 'Only published or completed reports can be shared.');

        $token = Str::random(64);
        $validated = $request->validated();
        $sharedLink = SharedLink::create([
            'agency_id' => $report->agency_id,
            'property_id' => $report->property_id,
            'shareable_type' => $type->value,
            'shareable_id' => $report->getKey(),
            'token_hash' => hash('sha256', $token),
            'expires_at' => filled($validated['expires_at'] ?? null)
                ? Carbon::createFromFormat('Y-m-d', $validated['expires_at'])->endOfDay()
                : null,
            'password_hash' => filled($validated['password'] ?? null)
                ? Hash::make($validated['password'])
                : null,
            'created_by' => $request->user()->id,
            'max_views' => filled($validated['max_views'] ?? null)
                ? (int) $validated['max_views']
                : null,
        ]);

        ActivityLogger::log(
            ActivityLogEvent::ReportShared,
            $sharedLink,
            $type->label(),
            [
                'report_type' => $type->value,
                'report_id' => $report->getKey(),
                'has_password' => $sharedLink->password_hash !== null,
                'max_views' => $sharedLink->max_views,
                'expires_at' => $sharedLink->expires_at?->toIso8601String(),
            ],
        );

        return redirect()
            ->route($type->showRouteName(), $type->showRouteParameters($report))
            ->with('shared_link_url', route('share.show', ['token' => $token]));
    }

    public function destroy(Request $request, int $sharedLink): RedirectResponse
    {
        $link = SharedLink::query()->findOrFail($sharedLink);
        $user = $request->user();

        abort_unless($user->isSuperUser() || $link->agency_id === $user->agency_id, 404);

        $canRevoke = $link->property_id !== null
            ? $user->canManageProperty($link->property_id)
            : $user->canManageAgency($link->agency_id);

        abort_unless($canRevoke, 403);

        if ($link->revoked_at === null) {
            $link->forceFill(['revoked_at' => now()])->save();
            $type = ShareableReportType::fromValue($link->shareable_type);

            ActivityLogger::log(
                ActivityLogEvent::ReportShareRevoked,
                $link,
                $type?->label() ?? 'Shared report link',
                ['report_type' => $link->shareable_type, 'report_id' => $link->shareable_id],
            );
        }

        return back();
    }
}
