<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Crawler Script Path
    |--------------------------------------------------------------------------
    |
    | Absolute path to the Node.js axe-core crawler entry-point script.
    | Override via CRAWLER_SCRIPT_PATH in your .env file.
    |
    */

    'script_path' => env('CRAWLER_SCRIPT_PATH', base_path('crawler/scan.js')),

    /*
    |--------------------------------------------------------------------------
    | Process Timeout (seconds)
    |--------------------------------------------------------------------------
    |
    | Maximum number of seconds the crawler process is allowed to run before
    | it is forcefully terminated and the scan is marked as failed.
    | Override via CRAWLER_TIMEOUT in your .env file.
    |
    */

    'timeout' => (int) env('CRAWLER_TIMEOUT', 600),

    'pdf_timeout' => (int) env('CRAWLER_PDF_TIMEOUT', 60),

    'journey_actions_enabled' => (bool) env('JOURNEY_ACTIONS_ENABLED', false),

    'process_env' => [
        'A11YENGINE_CRAWLER_ENVIRONMENT' => env('APP_ENV', 'production'),
        'A11YENGINE_CRAWLER_LOCAL_ORIGIN' => env('APP_ENV') === 'local' ? env('CRAWLER_LOCAL_ORIGIN', '') : '',
    ],

];
