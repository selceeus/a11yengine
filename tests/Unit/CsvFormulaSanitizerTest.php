<?php

use App\Support\CsvFormulaSanitizer;

it('neutralizes spreadsheet formulas while preserving numeric values', function (): void {
    $handle = fopen('php://temp', 'r+');

    CsvFormulaSanitizer::writeRow($handle, [
        '=1+1',
        '+1+1',
        '-1+1',
        '@SUM(A1:A2)',
        "\t=1+1",
        "\xEF\xBB\xBF=1+1",
        -1,
        1.5,
        'ordinary text',
    ]);

    rewind($handle);
    $row = fgetcsv($handle);
    fclose($handle);

    expect($row)->toBe([
        "'=1+1",
        "'+1+1",
        "'-1+1",
        "'@SUM(A1:A2)",
        "'\t=1+1",
        "'\xEF\xBB\xBF=1+1",
        '-1',
        '1.5',
        'ordinary text',
    ]);
});
