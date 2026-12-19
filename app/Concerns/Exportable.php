<?php

namespace App\Concerns;

use App\Enums\ActivityLogEvent;
use App\Services\ActivityLogger;
use App\Services\PdfRenderer;
use App\Support\CsvFormulaSanitizer;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

trait Exportable
{
    /**
     * @param  array<string, mixed>  $data
     */
    protected function exportJson(array $data, string $filename): JsonResponse
    {
        return response()->json($data)
            ->withHeaders(['Content-Disposition' => "attachment; filename=\"{$filename}\""]);
    }

    /**
     * @param  list<list<scalar|null>>  $rows
     * @param  list<string>  $headers
     */
    protected function exportCsv(array $rows, array $headers, string $filename): StreamedResponse
    {
        return response()->streamDownload(function () use ($rows, $headers): void {
            $handle = fopen('php://output', 'w');

            CsvFormulaSanitizer::writeRow($handle, $headers);

            foreach ($rows as $row) {
                CsvFormulaSanitizer::writeRow($handle, $row);
            }

            fclose($handle);
        }, $filename, ['Content-Type' => 'text/csv']);
    }

    /**
     * Render a report view as a tagged PDF or standalone HTML download, using the
     * matching file extension, and record the export in the activity log.
     *
     * @param  'pdf'|'html'  $format
     * @param  array<string, mixed>  $data
     */
    protected function exportDocument(
        string $view,
        array $data,
        string $basename,
        string $format,
        Model $subject,
        string $subjectLabel,
        string $reportType,
    ): Response {
        $response = $format === 'html'
            ? $this->exportHtml($view, $data, $basename.'.html')
            : $this->exportPdf($view, $data, $basename.'.pdf');

        ActivityLogger::log(
            ActivityLogEvent::ReportExported,
            $subject,
            $subjectLabel,
            [
                'type' => $reportType,
                'format' => $format,
                'report_id' => $subject->getKey(),
            ],
        );

        return $response;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    protected function exportHtml(string $view, array $data, string $filename): Response
    {
        return response(view($view, $data)->render(), 200, [
            'Content-Type' => 'text/html; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    protected function exportPdf(string $view, array $data, string $filename): Response
    {
        $html = view($view, $data)->render();
        $pdf = app(PdfRenderer::class)->render($html);

        return response($pdf, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
