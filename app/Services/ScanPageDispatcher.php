<?php

namespace App\Services;

use App\Domain\Risk\RecordPropertyRiskSnapshot;
use App\Domain\Risk\RecordRiskSnapshot;
use App\Domain\Scans\Scan as ScanDomain;
use App\Enums\ScanPageStatus;
use App\Enums\ScanStatus;
use App\Jobs\RunAxeScanPageJob;
use App\Jobs\RunContentAuditJob;
use App\Jobs\RunInteractiveAuditJob;
use App\Jobs\RunKeyboardAuditJob;
use App\Jobs\RunLighthouseScanJob;
use App\Jobs\RunScreenReaderAuditJob;
use App\Models\Scan as ScanModel;
use App\Models\ScanPage as ScanPageModel;
use Illuminate\Bus\Batch;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Str;

class ScanPageDispatcher
{
    /**
     * Create per-page ScanPage stubs then dispatch a batch containing one
     * RunAxeScanPageJob (and optionally RunLighthouseScanJob) per page.
     *
     * The batch uses allowFailures() so individual page failures do not abort
     * the rest of the scan. The then() callback fires when all jobs complete
     * (success or failure) and transitions the scan to Completed.
     *
     * @param  array<int, array{url: string, violations: array<int, mixed>}>  $pageResults
     */
    public function dispatch(ScanModel $scan, array $pageResults): void
    {
        $journeySteps = $this->journeySteps($scan, $pageResults);
        $lighthouseEnabled = config('lighthouse.enabled', true);
        $screenReaderEnabled = config('screen_reader.enabled', true);
        $contentEnabled = config('content.enabled', true);
        $keyboardEnabled = config('keyboard.enabled', true);
        $interactiveEnabled = config('interactive.enabled', true);
        $jobs = [];
        $scan->update(['pages_discovered' => count($pageResults)]);

        foreach ($pageResults as $index => $pageResult) {
            $journeyStep = $journeySteps[$index] ?? null;
            $identity = [
                'agency_id' => $scan->agency_id,
                'scan_id' => $scan->id,
                'journey_step_key' => $journeyStep['key'] ?? null,
            ];
            if ($journeyStep === null) {
                $identity['url'] = $pageResult['url'];
            }

            $pageAttributes = [
                'url' => $pageResult['url'],
                'journey_step_position' => $journeyStep['position'] ?? null,
                'journey_step_label' => $journeyStep['label'] ?? null,
            ];
            // Lighthouse opens a fresh browser and cannot reproduce an audited journey state.
            $runLighthouse = $lighthouseEnabled && $journeyStep === null;
            $runInteractive = $interactiveEnabled && ! ($pageResult['interactiveSkipped'] ?? false);

            if ($pageResult['error'] ?? false) {
                ScanPageModel::withoutGlobalScopes()->updateOrCreate(
                    $identity,
                    $pageAttributes + [
                        'violations_count' => 0,
                        'status' => ScanPageStatus::Failed,
                        'axe_completed' => true,
                        'lighthouse_completed' => $runLighthouse ? true : null,
                        'screen_reader_completed' => $screenReaderEnabled ? true : null,
                        'content_completed' => $contentEnabled ? true : null,
                        'keyboard_completed' => $keyboardEnabled ? true : null,
                        'interactive_completed' => $runInteractive ? true : null,
                    ],
                );

                continue;
            }

            $scanPage = ScanPageModel::withoutGlobalScopes()->updateOrCreate(
                $identity,
                $pageAttributes + [
                    'violations_count' => 0,
                    'status' => ScanPageStatus::Pending,
                    'axe_completed' => false,
                    'lighthouse_completed' => $runLighthouse ? false : null,
                    'screen_reader_completed' => $screenReaderEnabled ? false : null,
                    'content_completed' => $contentEnabled ? false : null,
                    'keyboard_completed' => $keyboardEnabled ? false : null,
                    'interactive_completed' => $runInteractive ? false : null,
                ],
            );

            $jobs[] = new RunAxeScanPageJob($scan, $pageResult['url'], $pageResult['violations'], $scanPage->id);

            if ($runLighthouse) {
                $jobs[] = new RunLighthouseScanJob($scan, $pageResult['url'], 'mobile');
                $jobs[] = new RunLighthouseScanJob($scan, $pageResult['url'], 'desktop');
            }

            if ($screenReaderEnabled) {
                $jobs[] = new RunScreenReaderAuditJob($scan, $pageResult['url'], $pageResult['screenReaderViolations'] ?? [], $scanPage->id);
            }

            if ($contentEnabled) {
                $jobs[] = new RunContentAuditJob($scan, $pageResult['url'], $pageResult['contentViolations'] ?? [], $pageResult['visibleText'] ?? '', $scanPage->id);
            }

            if ($keyboardEnabled) {
                $jobs[] = new RunKeyboardAuditJob($scan, $pageResult['url'], $pageResult['keyboardViolations'] ?? [], $scanPage->id);
            }

            if ($runInteractive) {
                $jobs[] = new RunInteractiveAuditJob($scan, $pageResult['url'], $pageResult['interactiveViolations'] ?? [], $scanPage->id);
            }
        }

        if (empty($jobs)) {
            (new ScanDomain)->complete($scan, 0, 0);

            return;
        }

        $scanId = $scan->id;

        Bus::batch($jobs)
            ->name("scan:{$scan->id}")
            ->allowFailures()
            ->finally(function (Batch $batch) use ($scanId): void {
                $scan = ScanModel::withoutGlobalScopes()->find($scanId);

                if ($scan === null || $scan->status === ScanStatus::Failed || $scan->status === ScanStatus::Completed) {
                    return;
                }

                $pagesQuery = ScanPageModel::withoutGlobalScopes()
                    ->where('scan_id', $scanId)
                    ->where('status', ScanPageStatus::Scanned);

                $scannedPages = $pagesQuery->count();
                $totalViolations = (int) $pagesQuery->sum('violations_count');

                (new ScanDomain)->complete($scan, $scannedPages, $totalViolations);

                app(CalculateScanMetrics::class)->handle($scan->fresh() ?? $scan);
                app(RecordPropertyRiskSnapshot::class)->handle($scan->property_id);
                app(RecordRiskSnapshot::class)->handle($scan->organization_id);

                event(new \App\Events\ScanCompleted($scan->fresh() ?? $scan));
            })
            ->dispatch();
    }

    /**
     * @param  array<int, array<string, mixed>>  $pageResults
     * @return array<int, array{key: string, position: int, label: string}>
     */
    private function journeySteps(ScanModel $scan, array $pageResults): array
    {
        $steps = [];
        $keys = [];

        foreach ($pageResults as $index => $pageResult) {
            if (! array_key_exists('journeyStep', $pageResult)) {
                continue;
            }

            $step = $pageResult['journeyStep'];
            if (
                $scan->scan_journey_id === null
                || ! is_array($step)
                || ! is_string($step['key'] ?? null)
                || ! Str::isUuid($step['key'])
                || ! is_int($step['position'] ?? null)
                || $step['position'] < 0
                || $step['position'] > 65535
                || ! is_string($step['label'] ?? null)
                || trim($step['label']) === ''
                || mb_strlen($step['label']) > 255
            ) {
                throw new \UnexpectedValueException('The crawler returned invalid journey state metadata.');
            }

            $step['key'] = strtolower($step['key']);
            if (isset($keys[$step['key']])) {
                throw new \UnexpectedValueException('The crawler returned the same journey state more than once.');
            }

            $keys[$step['key']] = true;
            $steps[$index] = [
                'key' => $step['key'],
                'position' => $step['position'],
                'label' => $step['label'],
            ];
        }

        if ($steps !== [] && count($steps) !== count($pageResults)) {
            throw new \UnexpectedValueException('The crawler returned a journey state without its step metadata.');
        }

        return $steps;
    }
}
