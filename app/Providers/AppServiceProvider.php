<?php

namespace App\Providers;

use App\Models\AccessibilityStatement;
use App\Models\Agency;
use App\Models\Audit;
use App\Models\ConformanceReport;
use App\Models\GovernanceReport;
use App\Models\Issue;
use App\Notifications\JobFailedNotification;
use App\Observers\IssueObserver;
use App\Services\RoutedEmailNotifier;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        if ($this->app->environment('local') && class_exists(\Laravel\Telescope\TelescopeServiceProvider::class)) {
            $this->app->register(\Laravel\Telescope\TelescopeServiceProvider::class);
            $this->app->register(TelescopeServiceProvider::class);
        }
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        Relation::morphMap([
            'audit' => Audit::class,
            'governance' => GovernanceReport::class,
            'conformance' => ConformanceReport::class,
            'statement' => AccessibilityStatement::class,
        ]);

        Issue::observe(IssueObserver::class);

        $this->registerFailedJobAlert();
    }

    protected function registerFailedJobAlert(): void
    {
        Queue::failing(function (\Illuminate\Queue\Events\JobFailed $event): void {
            $payload = $event->job->payload();
            $agencyId = $payload['data']['agency_id'] ?? null;

            if (! $agencyId) {
                // Try to decode the serialized command to find an agency_id property.
                try {
                    $command = unserialize($payload['data']['command'] ?? '');
                    if (is_object($command)) {
                        $agencyId = $command->agency_id
                            ?? $command->scan?->agency_id
                            ?? $command->issue?->agency_id
                            ?? $command->audit?->agency_id
                            ?? $command->contentAudit?->agency_id
                            ?? $command->report?->agency_id
                            ?? $command->riskAdvisory?->agency_id
                            ?? $command->issueCluster?->agency_id
                            ?? null;
                    }
                } catch (\Throwable) {
                    // Unserialize failure — skip agency scoping.
                }
            }

            $notification = new JobFailedNotification($event);
            $notifier = app(RoutedEmailNotifier::class);

            if ($agencyId) {
                $notifier->notify($agencyId, 'scan_failures', $notification);
            } else {
                // Broadcast to all agencies that subscribe to failure alerts.
                Agency::query()->each(function (Agency $agency) use ($notifier, $notification): void {
                    $notifier->notify($agency, 'scan_failures', $notification);
                });
            }
        });
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null
        );
    }
}
