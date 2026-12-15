@extends('pdf.layout')

@php
    $auditTitle = filled($audit->title) ? $audit->title : 'Accessibility Audit';
    $propertyName = $audit->property?->name;
    $generatedAt = $audit->generated_at ?? now();
    $complianceLevels = ['wcag_a' => 'WCAG Level A', 'wcag_aa' => 'WCAG Level AA', 'wcag_aaa' => 'WCAG Level AAA'];
@endphp

@section('title', $auditTitle.($propertyName ? ' — '.$propertyName : '').' — Accessibility Audit Report')
@section('heading', $auditTitle)
@section('subtitle', 'Accessibility Audit Report')

@section('content')
    <section aria-labelledby="details-heading">
        <h2 id="details-heading">Report details</h2>
        <dl>
            <div>
                <dt>Property</dt>
                <dd>{{ $propertyName ?? 'Not recorded' }}{{ $audit->property?->base_url ? ' ('.$audit->property->base_url.')' : '' }}</dd>
            </div>
            <div>
                <dt>WCAG standard</dt>
                <dd>{{ implode(', ', $wcagStandards) ?: 'Not captured' }}</dd>
            </div>
            <div>
                <dt>Generated</dt>
                <dd>{{ $generatedAt->format('F j, Y H:i') }}</dd>
            </div>
        </dl>
    </section>

    @if (filled($audit->executive_summary))
        <section aria-labelledby="summary-heading">
            <h2 id="summary-heading">Executive summary</h2>
            @foreach (preg_split('/\n{2,}/', $audit->executive_summary) as $paragraph)
                <p>{{ $paragraph }}</p>
            @endforeach
        </section>
    @endif

    <section aria-labelledby="statistics-heading">
        <h2 id="statistics-heading">Finding statistics</h2>
        <p>Totals match the completed scan totals. Screen reader and PDF results are reported separately.</p>
        @if ($scanStatistics)
            <div class="table-wrap" role="region" tabindex="0" aria-labelledby="audit-scan-statistics-caption">
                <table>
                    <caption id="audit-scan-statistics-caption">Finding counts for each completed scan</caption>
                    <thead>
                        <tr>
                            <th scope="col">Scan date</th>
                            <th scope="col">Scan total</th>
                            <th scope="col">Distinct problems</th>
                            <th scope="col">Critical</th>
                            <th scope="col">Serious</th>
                            <th scope="col">Moderate</th>
                            <th scope="col">Minor</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($scanStatistics as $scan)
                            <tr>
                                <th scope="row">{{ $scan['scan_date'] }} (scan #{{ $scan['scan_id'] }})</th>
                                <td>{{ $scan['total_issues'] }}</td>
                                <td>{{ $scan['distinct_problems'] }}</td>
                                <td>{{ $scan['critical'] }}</td>
                                <td>{{ $scan['serious'] }}</td>
                                <td>{{ $scan['moderate'] }}</td>
                                <td>{{ $scan['minor'] }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
            <p>Scan total counts every failing element on every page. Distinct problems count each rule and element once per scan.</p>
        @else
            <p>No completed scans are available for this audit.</p>
        @endif
    </section>

    <section aria-labelledby="screen-reader-statistics-heading">
        <h2 id="screen-reader-statistics-heading">Screen reader violations</h2>
        <p>Screen reader findings are shown separately from scan totals.</p>
        @if ($screenReaderStatistics)
            <div class="table-wrap" role="region" tabindex="0" aria-labelledby="audit-screen-reader-statistics-caption">
                <table>
                    <caption id="audit-screen-reader-statistics-caption">Screen reader violation counts for each completed scan</caption>
                    <thead>
                        <tr>
                            <th scope="col">Scan date</th>
                            <th scope="col">Screen reader violations</th>
                            <th scope="col">Critical</th>
                            <th scope="col">Serious</th>
                            <th scope="col">Moderate</th>
                            <th scope="col">Minor</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($screenReaderStatistics as $scan)
                            <tr>
                                <th scope="row">{{ $scan['scan_date'] }} (scan #{{ $scan['scan_id'] }})</th>
                                <td>{{ $scan['total_issues'] }}</td>
                                <td>{{ $scan['critical'] }}</td>
                                <td>{{ $scan['serious'] }}</td>
                                <td>{{ $scan['moderate'] }}</td>
                                <td>{{ $scan['minor'] }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        @else
            <p>No screen reader violations were recorded for the completed scans in this audit.</p>
        @endif
    </section>

    @php
        $pdfCount = array_sum(array_column($pdfStatistics, 'pdf_count'));
    @endphp
    <section aria-labelledby="pdf-statistics-heading">
        <h2 id="pdf-statistics-heading">PDFs and violations</h2>
        <p>PDF documents and their violations are listed separately from the scan totals.</p>
        @if ($pdfCount > 0)
            @foreach ($pdfStatistics as $scan)
                @if ($scan['documents'])
                    <h3>{{ $scan['scan_date'] }} (scan #{{ $scan['scan_id'] }})</h3>
                    <p>{{ $scan['pdf_count'] }} PDFs; {{ $scan['violation_count'] }} PDF violations.</p>
                    <div class="table-wrap" role="region" tabindex="0" aria-labelledby="pdf-documents-{{ $scan['scan_id'] }}-caption">
                        <table>
                            <caption id="pdf-documents-{{ $scan['scan_id'] }}-caption">PDF documents for {{ $scan['scan_date'] }} (scan #{{ $scan['scan_id'] }})</caption>
                            <thead>
                                <tr>
                                    <th scope="col">PDF</th>
                                    <th scope="col">Violations</th>
                                </tr>
                            </thead>
                            <tbody>
                                @foreach ($scan['documents'] as $document)
                                    <tr>
                                        <th scope="row" class="break-anywhere">{{ $document['filename'] ?? $document['url'] }}</th>
                                        <td>{{ $document['violation_count'] ?? 'Not available' }}</td>
                                    </tr>
                                @endforeach
                            </tbody>
                        </table>
                    </div>
                @endif
            @endforeach
        @else
            <p>No PDFs were found in the scans included in this report.</p>
        @endif
    </section>

    @if ($audit->compliance_status)
        <section aria-labelledby="compliance-heading">
            <h2 id="compliance-heading">WCAG Compliance</h2>
            <div class="table-wrap" role="region" tabindex="0" aria-labelledby="audits-table-1-caption">
                <table>
                    <caption id="audits-table-1-caption">Compliance status for each WCAG conformance level</caption>
                    <thead>
                        <tr>
                            <th scope="col">Level</th>
                            <th scope="col">Status</th>
                            <th scope="col">Notes</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($complianceLevels as $key => $label)
                            @php
                                $item = $audit->compliance_status[$key] ?? null;
                                $item = is_array($item) ? $item : ['status' => $item, 'notes' => null];
                            @endphp
                            <tr>
                                <th scope="row">{{ $label }}</th>
                                <td>{{ ! empty($item['status']) ? ucfirst($item['status']) : 'Not available' }}</td>
                                <td>{{ $item['notes'] ?? '' }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>
    @endif

    @if ($audit->top_risks)
        <section aria-labelledby="risks-heading">
            <h2 id="risks-heading">Top risks</h2>
            <div class="table-wrap" role="region" tabindex="0" aria-labelledby="audits-table-2-caption">
                <table>
                    <caption id="audits-table-2-caption">Highest-impact accessibility risks, ordered by rank</caption>
                    <thead>
                        <tr>
                            <th scope="col">Rank</th>
                            <th scope="col">Risk</th>
                            <th scope="col">Severity</th>
                            <th scope="col">WCAG criteria</th>
                            <th scope="col">Impact</th>
                            <th scope="col">Occurrences</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($audit->top_risks as $risk)
                            <tr>
                                <td>{{ $risk['rank'] ?? $loop->iteration }}</td>
                                <th scope="row">{{ $risk['title'] ?? 'Risk '.($risk['rank'] ?? $loop->iteration) }}</th>
                                <td>{{ ucfirst($risk['severity'] ?? '') }}</td>
                                <td>{{ $risk['wcag_criteria'] ?? $risk['wcag'] ?? '' }}</td>
                                <td>{{ $risk['impact'] ?? '' }}</td>
                                <td>{{ $risk['occurrences'] ?? $risk['count'] ?? '' }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>
    @endif

    @if ($audit->issue_details)
        <section aria-labelledby="issues-heading">
            <h2 id="issues-heading">Issue details</h2>
            <div class="table-wrap" role="region" tabindex="0" aria-labelledby="audits-table-3-caption">
                <table>
                    <caption id="audits-table-3-caption">Detected issues with affected pages and suggested fixes</caption>
                    <thead>
                        <tr>
                            <th scope="col">Issue</th>
                            <th scope="col">Rule</th>
                            <th scope="col">Severity</th>
                            <th scope="col">WCAG criteria</th>
                            <th scope="col">Affected pages</th>
                            <th scope="col">Suggested fix</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($audit->issue_details as $issue)
                            <tr>
                                <th scope="row">{{ $issue['title'] ?? $issue['rule_key'] ?? 'Issue '.$loop->iteration }}</th>
                                <td class="code break-anywhere">{{ $issue['rule_key'] ?? '' }}</td>
                                <td>{{ ucfirst($issue['severity'] ?? '') }}</td>
                                <td>{{ $issue['wcag_criteria'] ?? $issue['wcag'] ?? '' }}</td>
                                <td>{{ $issue['affected_pages'] ?? '' }}</td>
                                <td>{{ $issue['remediation_hint'] ?? $issue['description'] ?? '' }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>
    @endif

    @if ($audit->remediations)
        <section aria-labelledby="remediations-heading">
            <h2 id="remediations-heading">Remediations</h2>
            @foreach ($audit->remediations as $remediation)
                <section aria-labelledby="remediation-{{ $loop->iteration }}-heading">
                    <h3 id="remediation-{{ $loop->iteration }}-heading">{{ $remediation['title'] ?? 'Remediation '.$loop->iteration }}</h3>
                    @if (filled($remediation['priority'] ?? null))
                        <p><strong>Priority:</strong> {{ ucfirst($remediation['priority']) }}</p>
                    @endif
                    @if (filled($remediation['description'] ?? null))
                        <p>{{ $remediation['description'] }}</p>
                    @endif
                    @if (! empty($remediation['steps']))
                        <ol>
                            @foreach ($remediation['steps'] as $step)
                                <li>{{ $step }}</li>
                            @endforeach
                        </ol>
                    @endif
                    @if (filled($remediation['code_example'] ?? null))
                        <pre><code>{{ $remediation['code_example'] }}</code></pre>
                    @endif
                </section>
            @endforeach
        </section>
    @endif
@endsection

@section('footer', 'Accessibility Audit Report — '.$auditTitle.' — Generated '.$generatedAt->format('F j, Y'))
