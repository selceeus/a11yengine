@extends('pdf.layout')

@php
    $propertyName = $audit->property?->name ?? 'All properties';
    $generatedAt = $audit->generated_at ?? now();
    $issues = $audit->content_issues ?? [];
@endphp

@section('title', 'Content Audit — '.$propertyName.' — '.$generatedAt->format('F j, Y'))
@section('heading', 'Content Audit: '.$propertyName)
@section('subtitle', 'Content accessibility findings and suggested rewrites')

@section('content')
    <section aria-labelledby="details-heading">
        <h2 id="details-heading">Report details</h2>
        <dl>
            <div>
                <dt>Property</dt>
                <dd>{{ $propertyName }}{{ $audit->property?->base_url ? ' ('.$audit->property->base_url.')' : '' }}</dd>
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

    <section aria-labelledby="summary-heading">
        <h2 id="summary-heading">Summary</h2>
        <dl class="stats">
            <div>
                <dt>Total issues</dt>
                <dd>{{ $audit->total_issues ?? 0 }}</dd>
            </div>
            <div>
                <dt>Pages analyzed</dt>
                <dd>{{ $audit->pages_analyzed ?? 0 }}</dd>
            </div>
            <div>
                <dt>Content issues listed</dt>
                <dd>{{ count($issues) }}</dd>
            </div>
        </dl>
    </section>

    @if ($issues)
        <section aria-labelledby="issues-heading">
            <h2 id="issues-heading">Content issues</h2>
            <div class="table-wrap" role="region" tabindex="0" aria-labelledby="content-audit-table-1-caption">
                <table>
                    <caption id="content-audit-table-1-caption">Content issues with the affected page, current element and suggested fix</caption>
                    <thead>
                        <tr>
                            <th scope="col">Issue</th>
                            <th scope="col">Type</th>
                            <th scope="col">Severity</th>
                            <th scope="col">WCAG criteria</th>
                            <th scope="col">Page</th>
                            <th scope="col">Current element</th>
                            <th scope="col">Suggestion</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($issues as $issue)
                            <tr>
                                <th scope="row">{{ $issue['issue'] ?? $issue['description'] ?? 'Issue '.$loop->iteration }}</th>
                                <td>{{ $issue['issue_type'] ?? $issue['type'] ?? '' }}</td>
                                <td>{{ ucfirst($issue['severity'] ?? '') }}</td>
                                <td>{{ $issue['wcag_criteria'] ?? '' }}</td>
                                <td class="break-anywhere">{{ $issue['page_url'] ?? '' }}</td>
                                <td class="code break-anywhere">{{ $issue['element_html'] ?? $issue['element'] ?? '' }}</td>
                                <td>
                                    {{ $issue['suggestion'] ?? $issue['recommendation'] ?? '' }}
                                    @if (filled($issue['suggested_alt_text'] ?? null))
                                        <br>Suggested alt text: “{{ $issue['suggested_alt_text'] }}”
                                    @endif
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>
    @endif
@endsection

@section('footer', 'Content Audit — '.$propertyName.' — Generated '.$generatedAt->format('F j, Y'))
