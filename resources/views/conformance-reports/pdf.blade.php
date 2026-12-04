<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Accessibility Conformance Report — {{ $report->product_name }}</title>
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

        h1,
        h2 {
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

        .subtitle,
        dt {
            color: #4b5563;
        }

        dl {
            display: grid;
            gap: 0.75rem 1.5rem;
            grid-template-columns: repeat(2, minmax(0, 1fr));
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

        .notice {
            border: 1px solid #6b7280;
            margin-top: 1.25rem;
            padding: 0.75rem;
        }

        .remarks {
            white-space: pre-wrap;
        }
    </style>
</head>
<body>
    <header>
        <p class="subtitle">Accessibility Conformance Report · WCAG 2.2</p>
        <h1>{{ $report->product_name }}</h1>
        @if ($report->product_version)
            <p class="subtitle">Version {{ $report->product_version }}</p>
        @endif
    </header>

    <main>
        <section aria-labelledby="details-heading">
            <h2 id="details-heading">Report details</h2>
            <dl>
                <div>
                    <dt>Property</dt>
                    <dd>{{ $report->property->name }} ({{ $report->property->base_url }})</dd>
                </div>
                <div>
                    <dt>Conformance standard</dt>
                    <dd>Web Content Accessibility Guidelines (WCAG) 2.2, Levels A and AA</dd>
                </div>
                <div>
                    <dt>Evaluation date</dt>
                    <dd>{{ $report->evaluation_date->toDateString() }}</dd>
                </div>
                <div>
                    <dt>Report status</dt>
                    <dd>{{ ucfirst($report->status->value) }}</dd>
                </div>
                @if ($report->published_at)
                    <div>
                        <dt>Published</dt>
                        <dd>{{ $report->published_at->toDateString() }}</dd>
                    </div>
                @endif
            </dl>

            <h3>Evaluation methods</h3>
            <ul>
                @foreach ($report->evaluation_methods as $method)
                    <li>{{ $method }}</li>
                @endforeach
            </ul>
        </section>

        <section aria-labelledby="criteria-heading">
            <h2 id="criteria-heading">WCAG 2.2 Level A and AA criteria</h2>
            <table>
                <caption>Conformance outcomes and remarks for each success criterion</caption>
                <thead>
                    <tr>
                        <th scope="col">Success criterion</th>
                        <th scope="col">Level</th>
                        <th scope="col">Conformance</th>
                        <th scope="col">Remarks and evidence</th>
                    </tr>
                </thead>
                <tbody>
                    @foreach ($report->criteria as $criterion)
                        <tr>
                            <th scope="row">{{ $criterion->criterion }} — {{ $criterion->title }}</th>
                            <td>{{ $criterion->level }}</td>
                            <td>{{ ucwords(str_replace('_', ' ', $criterion->conformance->value)) }}</td>
                            <td class="remarks">
                                {{ $criterion->remarks }}
                                @if ($criterion->issue_count > 0)
                                    {{ $criterion->remarks ? "\n\n" : '' }}Automated evidence: {{ $criterion->issue_count }} active issue(s) across {{ $criterion->affected_page_count }} page(s).
                                @endif
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </section>

        <p class="notice">
            Automated findings are evidence, not proof of conformance. This ACR-style report requires human review and is
            not an independent certification or an official VPAT® template.
        </p>
    </main>
</body>
</html>
