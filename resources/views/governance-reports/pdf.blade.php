@extends('pdf.layout')

@php
    $scopeName = $report->property?->name ?? 'All properties';
    $period = $report->period_from->format('M j, Y').' to '.$report->period_to->format('M j, Y');
    $generatedAt = $report->generated_at ?? now();
    $levelLabels = ['wcag_a' => 'WCAG Level A', 'wcag_aa' => 'WCAG Level AA', 'wcag_aaa' => 'WCAG Level AAA'];
    $humanize = fn (?string $value): string => ucfirst(str_replace('_', ' ', (string) $value));
@endphp

@section('title', 'Governance Report — '.$scopeName.' — '.$period)
@section('heading', 'Governance Report: '.$scopeName)
@section('subtitle', 'Reporting period '.$period)

@section('content')
    <section aria-labelledby="details-heading">
        <h2 id="details-heading">Report details</h2>
        <dl>
            <div>
                <dt>Property</dt>
                <dd>{{ $scopeName }}{{ $report->property?->base_url ? ' ('.$report->property->base_url.')' : '' }}</dd>
            </div>
            <div>
                <dt>Reporting period</dt>
                <dd>{{ $period }}</dd>
            </div>
            <div>
                <dt>WCAG standard</dt>
                <dd>{{ $wcagStandardLabel }}</dd>
            </div>
            <div>
                <dt>Generated</dt>
                <dd>{{ $generatedAt->format('F j, Y H:i') }}</dd>
            </div>
        </dl>
    </section>

    @if ($report->summary_cards)
        <section aria-labelledby="summary-heading">
            <h2 id="summary-heading">Summary</h2>
            <dl class="stats">
                @foreach ($report->summary_cards as $card)
                    <div>
                        <dt>{{ $card['title'] ?? $card['label'] ?? 'Metric' }}</dt>
                        <dd>{{ $card['value'] ?? '—' }}{{ $card['unit'] ?? '' }}</dd>
                    </div>
                @endforeach
            </dl>
        </section>
    @endif

    @if (filled($report->executive_narrative))
        <section aria-labelledby="narrative-heading">
            <h2 id="narrative-heading">Executive narrative</h2>
            @foreach (preg_split('/\n{2,}/', $report->executive_narrative) as $paragraph)
                <p>{{ $paragraph }}</p>
            @endforeach
        </section>
    @endif

    @if ($report->severity_breakdown)
        <section aria-labelledby="severity-heading">
            <h2 id="severity-heading">Severity breakdown</h2>
            <div class="table-wrap" role="region" tabindex="0" aria-labelledby="governance-reports-table-1-caption">
                <table>
                    <caption id="governance-reports-table-1-caption">Issue counts by severity and status</caption>
                    <thead>
                        <tr>
                            <th scope="col">Severity</th>
                            <th scope="col">Open</th>
                            <th scope="col">Resolved</th>
                            <th scope="col">Ignored</th>
                            <th scope="col">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($report->severity_breakdown as $severity => $counts)
                            @php $counts = is_array($counts) ? $counts : []; @endphp
                            <tr>
                                <th scope="row">{{ $humanize($severity) }}</th>
                                <td>{{ $counts['open'] ?? 0 }}</td>
                                <td>{{ $counts['resolved'] ?? 0 }}</td>
                                <td>{{ $counts['ignored'] ?? 0 }}</td>
                                <td>{{ ($counts['open'] ?? 0) + ($counts['resolved'] ?? 0) + ($counts['ignored'] ?? 0) }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>
    @endif

    @if ($report->compliance_status)
        <section aria-labelledby="compliance-heading">
            <h2 id="compliance-heading">Compliance status</h2>
            <div class="table-wrap" role="region" tabindex="0" aria-labelledby="governance-reports-table-2-caption">
                <table>
                    <caption id="governance-reports-table-2-caption">Success criteria passing, failing and partially met for each WCAG level</caption>
                    <thead>
                        <tr>
                            <th scope="col">Level</th>
                            <th scope="col">Passing</th>
                            <th scope="col">Failing</th>
                            <th scope="col">Partial</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($report->compliance_status as $level => $counts)
                            @php $counts = is_array($counts) ? $counts : []; @endphp
                            <tr>
                                <th scope="row">{{ $levelLabels[$level] ?? $humanize($level) }}</th>
                                <td>{{ $counts['pass'] ?? 0 }}</td>
                                <td>{{ $counts['fail'] ?? 0 }}</td>
                                <td>{{ $counts['partial'] ?? 0 }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>
    @endif

    @if ($report->remediation_progress)
        <section aria-labelledby="progress-heading">
            <h2 id="progress-heading">Remediation progress</h2>
            <div class="table-wrap" role="region" tabindex="0" aria-labelledby="governance-reports-table-3-caption">
                <table>
                    <caption id="governance-reports-table-3-caption">Resolved issues and resolution rate by severity</caption>
                    <thead>
                        <tr>
                            <th scope="col">Severity</th>
                            <th scope="col">Resolved</th>
                            <th scope="col">Total</th>
                            <th scope="col">Resolution rate</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($report->remediation_progress as $severity => $progress)
                            @php
                                $progress = is_array($progress) ? $progress : [];
                                $total = (int) ($progress['total'] ?? 0);
                                $resolved = (int) ($progress['resolved'] ?? 0);
                                $rate = $progress['rate'] ?? ($total > 0 ? (int) round($resolved / $total * 100) : 0);
                            @endphp
                            <tr>
                                <th scope="row">{{ $humanize($severity) }}</th>
                                <td>{{ $resolved }}</td>
                                <td>{{ $total }}</td>
                                <td>{{ $rate }}%</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>
    @endif

    @if ($report->recommendations)
        <section aria-labelledby="recommendations-heading">
            <h2 id="recommendations-heading">Recommendations</h2>
            <div class="table-wrap" role="region" tabindex="0" aria-labelledby="governance-reports-table-4-caption">
                <table>
                    <caption id="governance-reports-table-4-caption">Recommended actions with priority and target quarter</caption>
                    <thead>
                        <tr>
                            <th scope="col">Recommendation</th>
                            <th scope="col">Priority</th>
                            <th scope="col">Category</th>
                            <th scope="col">Rationale</th>
                            <th scope="col">Action</th>
                            <th scope="col">Due by</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($report->recommendations as $recommendation)
                            <tr>
                                <th scope="row">{{ $recommendation['title'] ?? 'Recommendation '.$loop->iteration }}</th>
                                <td>{{ $humanize($recommendation['priority'] ?? '') }}</td>
                                <td>{{ $humanize($recommendation['category'] ?? '') }}</td>
                                <td>{{ $recommendation['rationale'] ?? '' }}</td>
                                <td>{{ $recommendation['action'] ?? '' }}</td>
                                <td>{{ $recommendation['due_by_quarter'] ?? '' }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>
    @endif
@endsection

@section('footer', 'Governance Report — '.$scopeName.' — Generated '.$generatedAt->format('F j, Y'))
