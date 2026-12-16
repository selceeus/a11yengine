@extends('pdf.layout')

@php
    $propertyName = $report->property?->name ?? 'Unknown property';
@endphp

@section('title', 'Issue Clusters - '.$propertyName)
@section('heading', 'Issue Clusters: '.$propertyName)

@section('content')
    <section aria-labelledby="report-details">
        <h2 id="report-details">Report details</h2>
        <dl>
            <div>
                <dt>Property</dt>
                <dd class="break-anywhere">{{ $propertyName }}</dd>
            </div>
            @if ($report->property?->base_url)
                <div>
                    <dt>Website</dt>
                    <dd class="break-anywhere">{{ $report->property->base_url }}</dd>
                </div>
            @endif
            <div>
                <dt>Generated</dt>
                <dd>{{ $report->generated_at?->format('F j, Y H:i') ?? 'Not available' }}</dd>
            </div>
            <div>
                <dt>Clusters</dt>
                <dd>{{ $report->total_clusters ?? 0 }}</dd>
            </div>
            <div>
                <dt>Issues analysed</dt>
                <dd>{{ $report->open_issues_analyzed ?? 0 }}</dd>
            </div>
        </dl>
    </section>

    <section aria-labelledby="clusters-heading">
        <h2 id="clusters-heading">Identified clusters</h2>
        @forelse ($report->clusters ?? [] as $cluster)
            <h3 class="break-anywhere">{{ $cluster['cluster_name'] ?? 'Unnamed cluster' }}</h3>
            <dl class="break-anywhere">
                <div><dt>Severity</dt><dd>{{ $cluster['severity'] ?? 'Not available' }}</dd></div>
                <div><dt>Priority</dt><dd>{{ $cluster['priority'] ?? 'Not available' }}</dd></div>
                <div><dt>Component</dt><dd>{{ $cluster['common_component'] ?? 'Not available' }}</dd></div>
                <div><dt>Pages affected</dt><dd>{{ $cluster['affected_pages'] ?? 'Not available' }}</dd></div>
                <div><dt>Issue count</dt><dd>{{ count($cluster['issue_ids'] ?? []) }}</dd></div>
                <div><dt>Issue IDs</dt><dd>{{ implode(', ', $cluster['issue_ids'] ?? []) ?: 'None' }}</dd></div>
                <div><dt>WCAG categories</dt><dd>{{ implode(', ', $cluster['wcag_categories'] ?? []) ?: 'None' }}</dd></div>
            </dl>
            <p class="break-anywhere"><strong>Recommended fix:</strong> {{ $cluster['recommended_fix'] ?? '' }}</p>
            <p class="break-anywhere"><strong>Notes:</strong> {{ $cluster['ai_notes'] ?? '' }}</p>
        @empty
            <p>No clusters were identified for this analysis.</p>
        @endforelse
    </section>
@endsection
