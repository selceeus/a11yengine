<?php

namespace App\Jobs;

use App\Ai\Agents\InsightAgent;
use App\Models\InsightMessage;
use App\Notifications\ActivityCompletedNotification;
use App\Services\InsightContextService;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Laravel\Ai\Responses\StructuredAgentResponse;
use RuntimeException;
use Throwable;

class GenerateInsightAnswerJob implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $timeout = 180;

    public int $tries = 1;

    public bool $failOnTimeout = true;

    public int $uniqueFor = 240;

    public function __construct(public readonly int $messageId) {}

    public function uniqueId(): string
    {
        return (string) $this->messageId;
    }

    public function middleware(): array
    {
        return [(new WithoutOverlapping('insight-answer-'.$this->messageId))->expireAfter(240)->dontRelease()];
    }

    /**
     * Execute the job.
     */
    public function handle(InsightContextService $context): void
    {
        $message = InsightMessage::query()->with('conversation.user')->find($this->messageId);
        if ($message === null || $message->status !== 'pending') {
            return;
        }

        $conversation = $message->conversation;
        $user = $conversation->user;
        if ($user->agency_id !== $conversation->agency_id || ! $user->canManageAgency($conversation->agency_id)) {
            throw new RuntimeException('The conversation owner no longer has agency access.');
        }

        $history = $conversation->messages()->where('status', 'completed')
            ->where('id', '<', $message->id)->latest('id')->limit(12)->get()
            ->reverse()->map(fn (InsightMessage $item) => [
                'role' => $item->role, 'content' => mb_substr($item->content, 0, 4000),
            ])->values()->all();
        $question = $history[array_key_last($history)]['content'];
        $evidence = $context->retrieve($conversation->agency_id, $conversation->property_id, $question);
        $response = InsightAgent::make()->prompt(
            json_encode(['conversation' => $history, 'evidence' => $evidence], JSON_THROW_ON_ERROR),
            provider: config('ai.default'),
            model: config('ai.providers.'.config('ai.default').'.model'),
            timeout: 120,
        );

        if (! $response instanceof StructuredAgentResponse
            || ! is_string($response['answer'])
            || trim($response['answer']) === ''
            || mb_strlen($response['answer']) > 12000
            || ! is_array($response['source_ids'])) {
            throw new RuntimeException('The insights provider returned an invalid answer.');
        }

        $sources = collect($evidence['sources'])->keyBy('id');
        foreach ($response['source_ids'] as $id) {
            if (! is_string($id) || ! $sources->has($id)) {
                throw new RuntimeException('The insights provider returned an unsupported citation.');
            }
        }

        $message->update([
            'status' => 'completed',
            'content' => $response['answer'],
            'sources' => $sources->only($response['source_ids'])
                ->map(fn (array $source) => [
                    'id' => $source['id'], 'label' => $source['label'], 'url' => $source['url'],
                ])->values()->all(),
        ]);
        $conversation->touch();
        $user->notify(new ActivityCompletedNotification('Insights answer completed', 'Your answer is ready.'));
    }

    public function failed(Throwable $exception): void
    {
        InsightMessage::query()->whereKey($this->messageId)->where('status', 'pending')->update([
            'status' => 'failed',
            'content' => 'Unable to prepare an answer. Please try again or contact your administrator.',
        ]);
    }
}
