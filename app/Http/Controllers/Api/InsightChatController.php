<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreInsightMessageRequest;
use App\Jobs\GenerateInsightAnswerJob;
use App\Models\InsightConversation;
use App\Models\Property;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InsightChatController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $conversations = $this->conversations($request)
            ->latest('updated_at')->limit(50)->get();

        return response()->json([
            'conversations' => $conversations,
            'properties' => Property::query()
                ->where('agency_id', $request->user()->agency_id)
                ->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function show(Request $request, int $conversation): JsonResponse
    {
        return response()->json($this->conversations($request)
            ->with(['messages' => fn ($query) => $query->orderBy('id')])
            ->findOrFail($conversation));
    }

    public function store(StoreInsightMessageRequest $request): JsonResponse
    {
        $query = $this->conversations($request);
        $data = $request->validated();

        $answer = (new InsightConversation)->getConnection()->transaction(function () use ($query, $request, $data) {
            $conversation = isset($data['conversation_id'])
                ? $query->lockForUpdate()->findOrFail($data['conversation_id'])
                : InsightConversation::query()->create([
                    'agency_id' => $request->user()->agency_id,
                    'user_id' => $request->user()->id,
                    'property_id' => $data['property_id'] ?? null,
                    'title' => mb_substr(trim($data['question']), 0, 100),
                ]);

            abort_if($conversation->messages()->where('status', 'pending')->exists(), 409,
                'An answer is already being prepared for this conversation.');
            abort_if($conversation->messages()->count() >= 100, 422,
                'This conversation is full. Start a new conversation.');

            $conversation->messages()->create([
                'role' => 'user', 'status' => 'completed', 'content' => trim($data['question']),
            ]);
            $answer = $conversation->messages()->create([
                'role' => 'assistant', 'status' => 'pending',
            ]);
            $conversation->touch();

            GenerateInsightAnswerJob::dispatch($answer->id)->afterCommit();

            return $answer;
        });

        return response()->json([
            'conversation_id' => $answer->insight_conversation_id,
            'conversation' => $this->conversations($request)
                ->with(['messages' => fn ($query) => $query->orderBy('id')])
                ->findOrFail($answer->insight_conversation_id),
        ], 202);
    }

    private function conversations(Request $request): Builder
    {
        $user = $request->user();
        abort_unless($user?->agency_id !== null && $user->canManageAgency($user->agency_id), 403);

        return InsightConversation::query()
            ->where('agency_id', $user->agency_id)
            ->where('user_id', $user->id);
    }
}
