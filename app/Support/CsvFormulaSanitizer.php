<?php

namespace App\Support;

use RuntimeException;

class CsvFormulaSanitizer
{
    /**
     * @param  resource  $handle
     * @param  list<scalar|null>  $row
     */
    public static function writeRow($handle, array $row): void
    {
        $written = fputcsv($handle, array_map(
            static function (mixed $value): mixed {
                if (! is_string($value)) {
                    return $value;
                }

                if (preg_match('/^(?:[\x00-\x20\x7f]|\xEF\xBB\xBF)*[=+\-@]/', $value) === 1) {
                    return "'".$value;
                }

                return $value;
            },
            $row,
        ));

        if ($written === false) {
            throw new RuntimeException('Unable to write CSV row.');
        }
    }
}
