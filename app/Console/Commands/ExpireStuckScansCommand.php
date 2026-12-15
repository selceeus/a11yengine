<?php

namespace App\Console\Commands;

use App\Domain\Scans\Scan as ScanDomain;
use App\Enums\ScanStatus;
use App\Events\ScanFailed;
use App\Models\Scan;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class ExpireStuckScansCommand extends Command
{
    protected $signature = 'scans:expire-stuck';

    protected $description = 'Fail scans stuck before or after page processing for more than 20 minutes';

    public function handle(): int
    {
        $cutoff = Carbon::now()->subMinutes(20);

        $stuck = Scan::withoutGlobalScopes()
            ->where('status', ScanStatus::Running)
            ->where('started_at', '<', $cutoff)
            ->get();

        $scanDomain = new ScanDomain;
        $expired = 0;

        foreach ($stuck as $scan) {
            $expiredScan = DB::transaction(function () use ($scan, $cutoff, $scanDomain): ?Scan {
                $current = Scan::withoutGlobalScopes()->whereKey($scan->id)->lockForUpdate()->first();
                if ($current === null || $current->status !== ScanStatus::Running || $current->started_at === null || $current->started_at->greaterThanOrEqualTo($cutoff)) {
                    return null;
                }

                $hasActiveBatch = DB::connection(config('queue.batching.database'))
                    ->table(config('queue.batching.table'))
                    ->where('name', "scan:{$current->id}")
                    ->where(function ($query) use ($cutoff): void {
                        $query->whereNull('finished_at')
                            ->orWhere('finished_at', '>=', $cutoff->timestamp);
                    })
                    ->exists();

                if ($hasActiveBatch) {
                    return null;
                }

                return $scanDomain->fail($current, 'Scan timed out after 20 minutes.');
            });

            if ($expiredScan !== null) {
                $expired++;
                ScanFailed::dispatch($expiredScan);
                $this->line("  expired scan #{$scan->id} (started {$scan->started_at})");
            }
        }

        if ($expired === 0) {
            $this->info('No stuck scans found.');
        } else {
            $this->info("Expired {$expired} stuck scan(s).");
        }

        return self::SUCCESS;
    }
}
