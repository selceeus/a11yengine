<?php

namespace App\Http\Controllers;

use App\Enums\ActivityLogEvent;
use App\Enums\ShareableReportType;
use App\Http\Requests\SaveAccessibilityStatementRequest;
use App\Models\Property;
use App\Services\AccessibilityStatementService;
use App\Services\ActivityLogger;
use App\Services\ShareLinkService;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AccessibilityStatementController extends Controller
{
    use AuthorizesRequests;

    public function show(Property $property, Request $request, AccessibilityStatementService $statements, ShareLinkService $shareLinks): Response
    {
        $this->authorize('update', $property);

        $statement = $property->accessibilityStatement;
        $assessment = $statements->latestAssessment($property);
        $publicStatement = $statement ? $statements->present($statement, $property, $assessment) : null;
        $type = ShareableReportType::Statement;

        return Inertia::render('accessibility-statements/show', [
            'property' => $property->only(['id', 'name', 'base_url']),
            'statement' => $statement ? [
                'id' => $statement->id,
                'commitment' => $statement->commitment,
                'known_limitations' => $statement->known_limitations ?? '',
                'feedback_email' => $statement->feedback_email ?? '',
                'feedback_url' => $statement->feedback_url ?? '',
                'assessment_approach' => $statement->assessment_approach,
                'assessment_date' => $statement->assessment_date->toDateString(),
            ] : null,
            'draft' => $statement ? null : $statements->draft($property, $assessment),
            'assessment' => $assessment,
            'htmlSnippet' => $publicStatement ? view('accessibility-statements.snippet', ['statement' => $publicStatement])->render() : null,
            'shareLinks' => $statement ? $shareLinks->managerLinks($type, $statement) : [],
            'shareUrl' => $request->session()->pull('shared_link_url'),
            'defaultExpiryDate' => today()->addDays(30)->toDateString(),
        ]);
    }

    public function update(SaveAccessibilityStatementRequest $request, Property $property): RedirectResponse
    {
        $statement = $property->accessibilityStatement()->updateOrCreate(
            ['property_id' => $property->id],
            [...$request->validated(), 'agency_id' => $property->agency_id],
        );

        ActivityLogger::log(
            $statement->wasRecentlyCreated ? ActivityLogEvent::AccessibilityStatementCreated : ActivityLogEvent::AccessibilityStatementUpdated,
            $statement,
            $property->name,
        );

        return redirect()->route('accessibility-statements.show', $property)
            ->with('success', 'Accessibility statement saved.');
    }
}
