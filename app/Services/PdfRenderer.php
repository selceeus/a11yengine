<?php

namespace App\Services;

use Illuminate\Support\Facades\Process;
use RuntimeException;

class PdfRenderer
{
    public function render(string $html): string
    {
        if (trim($html) === '') {
            throw new RuntimeException('Cannot render an empty PDF document.');
        }

        $result = Process::input($html)
            ->timeout(config('crawler.pdf_timeout', 60))
            ->run(['node', base_path('crawler/renderPdf.js')]);

        if ($result->failed()) {
            $message = trim($result->errorOutput());

            throw new RuntimeException(
                'PDF rendering failed: '.($message !== '' ? $message : 'No error output was returned.'),
            );
        }

        $pdf = $result->output();
        if (! str_starts_with($pdf, '%PDF-')) {
            throw new RuntimeException('PDF renderer returned an invalid document.');
        }

        return $pdf;
    }
}
