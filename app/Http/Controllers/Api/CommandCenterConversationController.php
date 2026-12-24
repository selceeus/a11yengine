<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreCommandCenterMessageRequest;
use App\Jobs\GenerateCommandCenterAnswer;
use App\Models\CommandCenterConversation;
use App\Services\CommandCenterQueryService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CommandCenterConversationController extends Controller
{
    public function index(Request $request, CommandCenterQueryService $queries): JsonResponse
    {
        return response()->json($this->conversations($request, $queries)
            ->latest('updated_at')->limit(50)->get(['id', 'title', 'updated_at']));
    }

    public function show(Request $request, int $conversation, CommandCenterQueryService $queries): JsonResponse
    {
        return response()->json($this->conversations($request, $queries)
            ->with(['messages' => fn ($query) => $query->orderBy('id')])
            ->findOrFail($conversation));
    }

    public function store(StoreCommandCenterMessageRequest $request, CommandCenterQueryService $queries): JsonResponse
    {
        $data = $request->validated();
        $conversations = $this->conversations($request, $queries);

        $message = (new CommandCenterConversation)->getConnection()->transaction(function () use ($data, $request, $queries, $conversations) {
            $conversation = isset($data['conversation_id'])
                ? $conversations->lockForUpdate()->findOrFail($data['conversation_id'])
                : CommandCenterConversation::query()->create([
                    'user_id' => $request->user()->id,
                    'scope_fingerprint' => $queries->scopeFingerprint($request->user()),
                    'title' => mb_substr(trim($data['question']), 0, 100),
                ]);
            abort_if($conversation->messages()->where('status', 'pending')->exists(), 409,
                'An answer is already being prepared.');
            abort_if($conversation->messages()->count() >= 100, 422,
                'This conversation is full. Start a new conversation.');

            $conversation->messages()->create([
                'role' => 'user', 'status' => 'completed', 'content' => trim($data['question']),
            ]);
            $answer = $conversation->messages()->create(['role' => 'assistant', 'status' => 'pending']);
            $conversation->touch();
            GenerateCommandCenterAnswer::dispatch($answer->id)->afterCommit();

            return $answer;
        });

        return response()->json($this->conversations($request, $queries)
            ->with(['messages' => fn ($query) => $query->orderBy('id')])
            ->findOrFail($message->command_center_conversation_id), 202);
    }

    private function conversations(Request $request, CommandCenterQueryService $queries): Builder
    {
        return CommandCenterConversation::query()
            ->where('user_id', $request->user()->id)
            ->where('scope_fingerprint', $queries->scopeFingerprint($request->user()));
    }
}
