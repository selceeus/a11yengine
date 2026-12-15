<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title')</title>
    <style>
        @page {
            margin: 18mm 15mm;
        }

        body {
            color: #1f2937;
            font-family: Arial, sans-serif;
            font-size: 10pt;
            line-height: 1.5;
        }

        @media screen {
            body {
                margin: 2rem auto;
                max-width: 60rem;
                padding: 0 1rem;
            }

            .table-wrap {
                overflow-x: auto;
            }

            .table-wrap:focus-visible {
                outline: 2px solid #1d4ed8;
                outline-offset: 2px;
            }
        }

        .report-logo {
            display: block;
            height: 32px;
            margin-bottom: 1rem;
            width: auto;
        }

        h1,
        h2,
        h3 {
            color: #111827;
            line-height: 1.2;
        }

        h1 {
            font-size: 22pt;
            margin-bottom: 0.25rem;
        }

        h2 {
            border-bottom: 1px solid #6b7280;
            font-size: 15pt;
            margin-top: 1.5rem;
            padding-bottom: 0.3rem;
        }

        h3 {
            font-size: 12pt;
            margin-top: 1.25rem;
        }

        h2,
        h3 {
            break-after: avoid;
        }

        .subtitle,
        dt {
            color: #4b5563;
        }

        dl {
            display: grid;
            gap: 0.75rem 1.5rem;
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        dl.stats {
            grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
        }

        dl.stats > div {
            border: 1px solid #6b7280;
            padding: 0.6rem;
        }

        dl.stats dd {
            color: #111827;
            font-size: 16pt;
            font-weight: bold;
        }

        dt {
            font-weight: bold;
        }

        dd {
            margin: 0.15rem 0 0;
        }

        table {
            border-collapse: collapse;
            font-size: 9pt;
            width: 100%;
        }

        caption {
            font-weight: bold;
            margin-bottom: 0.5rem;
            text-align: left;
        }

        thead {
            display: table-header-group;
        }

        tr {
            break-inside: avoid;
        }

        th,
        td {
            border: 1px solid #6b7280;
            padding: 0.45rem;
            text-align: left;
            vertical-align: top;
        }

        th {
            background: #f3f4f6;
        }

        code,
        pre,
        .code {
            font-family: Consolas, 'Courier New', monospace;
            font-size: 8.5pt;
        }

        pre {
            border: 1px solid #6b7280;
            padding: 0.6rem;
            white-space: pre-wrap;
            word-break: break-word;
        }

        .break-anywhere {
            overflow-wrap: anywhere;
        }

        .notice {
            border: 1px solid #6b7280;
            padding: 0.75rem;
        }

        .remarks {
            white-space: pre-wrap;
        }

        footer {
            border-top: 1px solid #6b7280;
            color: #4b5563;
            font-size: 9pt;
            margin-top: 2rem;
        }
    </style>
</head>
<body>
    <header>
        @include('pdf.logo')
        <h1>@yield('heading')</h1>
        @hasSection('subtitle')
            <p class="subtitle">@yield('subtitle')</p>
        @endif
    </header>

    <main>
        @yield('content')
    </main>

    @hasSection('footer')
        <footer>
            <p>@yield('footer')</p>
        </footer>
    @endif
</body>
</html>
