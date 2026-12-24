<?php

namespace App\Jobs;

use App\Ai\Agents\InsightAgent;
use App\Models\CommandCenterMessage;
use App\Services\CommandCenterQueryService;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Laravel\Ai\Responses\StructuredAgentResponse;
use RuntimeException;
use Throwable;

class GenerateCommandCenterAnswer implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $timeout = 180;

    public int $tries = 1;

    public int $uniqueFor = 240;

    public function __construct(public readonly int $messageId) {}

    public function uniqueId(): string
    {
        return (string) $this->messageId;
    }

    public function middleware(): array
    {
        return [(new WithoutOverlapping('command-center-answer-'.$this->messageId))->expireAfter(240)->dontRelease()];
    }

    public function handle(CommandCenterQueryService $queries): void
    {
        $message = CommandCenterMessage::query()->with('conversation.user')->find($this->messageId);
        if ($message === null || $message->status !== 'pending') {
            return;
        }

        $conversation = $message->conversation;
        $user = $conversation->user;
        if (! hash_equals($conversation->scope_fingerprint, $queries->scopeFingerprint($user))) {
            throw new RuntimeException('The conversation owner access scope changed.');
        }

        $sources = [];
        foreach ([
            'properties' => ['Properties', 'properties.index'],
            'active_issues' => ['Active issues', 'issues.index'],
            'failed_scans' => ['Failed scans', 'scans.index'],
        ] as $kind => [$label, $route]) {
            $sources[] = [
                'id' => $kind,
                'label' => $label,
                'url' => route($route),
                'data' => $queries->query($user, $kind),
            ];
        }

        $history = $conversation->messages()->where('status', 'completed')
            ->where('id', '<', $message->id)->latest('id')->limit(12)->get()
            ->reverse()->map(fn (CommandCenterMessage $item): array => [
                'role' => $item->role, 'content' => mb_substr($item->content, 0, 4000),
            ])->values()->all();
        $response = InsightAgent::make()->prompt(
            json_encode([
                'conversation' => $history,
                'evidence' => [
                    'sources' => $sources,
                    'coverage' => 'Only up to 20 currently accessible properties, active issues, and failed scans are available. '
                        .'The results are samples, not totals or complete rankings. Failed scans are ordered by creation time. '
                        .'No other datasets, time filters, historical trends, or compliance determinations are available.',
                ],
            ], JSON_THROW_ON_ERROR),
            provider: config('ai.default'),
            model: config('ai.providers.'.config('ai.default').'.model'),
            timeout: 120,
        );

        if (! $response instanceof StructuredAgentResponse
            || ! is_string($response['answer'])
            || trim($response['answer']) === ''
            || mb_strlen($response['answer']) > 12000
            || ! is_array($response['source_ids'])) {
            throw new RuntimeException('The command center provider returned an invalid answer.');
        }
        $sourceMap = collect($sources)->keyBy('id');
        foreach ($response['source_ids'] as $id) {
            if (! is_string($id) || ! $sourceMap->has($id)) {
                throw new RuntimeException('The command center provider returned an unsupported source.');
            }
        }
        $freshUser = $user->fresh();
        if ($freshUser === null || ! hash_equals($conversation->scope_fingerprint, $queries->scopeFingerprint($freshUser))) {
            throw new RuntimeException('The conversation owner access scope changed.');
        }

        $message->update([
            'status' => 'completed',
            'content' => $response['answer'],
            'sources' => $sourceMap->only($response['source_ids'])->values()->all(),
        ]);
        $conversation->touch();
    }

    public function failed(Throwable $exception): void
    {
        CommandCenterMessage::query()->whereKey($this->messageId)->where('status', 'pending')->update([
            'status' => 'failed',
            'content' => 'Unable to prepare an answer. Please try again or contact your administrator.',
        ]);
    }
}
