@extends('pdf.layout')

@php
    $propertyName = $advisory->property?->name ?? 'All properties';
    $generatedAt = $advisory->generated_at ?? now();
    $priorities = $advisory->priorities ?? [];
@endphp

@section('title', 'Risk Advisory — '.$propertyName.' — '.$generatedAt->format('F j, Y'))
@section('heading', 'Risk Advisory: '.$propertyName)
@section('subtitle', 'Prioritized accessibility remediation plan')

@section('content')
    <section aria-labelledby="details-heading">
        <h2 id="details-heading">Report details</h2>
        <dl>
            <div>
                <dt>Property</dt>
                <dd>{{ $propertyName }}{{ $advisory->property?->base_url ? ' ('.$advisory->property->base_url.')' : '' }}</dd>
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
                <dt>Recommendations</dt>
                <dd>{{ $advisory->total_recommendations ?? 0 }}</dd>
            </div>
            <div>
                <dt>Issues analyzed</dt>
                <dd>{{ $advisory->issues_analyzed ?? 0 }}</dd>
            </div>
            <div>
                <dt>Quick wins</dt>
                <dd>{{ collect($priorities)->where('quick_win', true)->count() }}</dd>
            </div>
        </dl>
    </section>

    @if ($priorities)
        <section aria-labelledby="priorities-heading">
            <h2 id="priorities-heading">Prioritized recommendations</h2>
            <p>The risk reduction score runs from 0 to 100. A higher score means fixing the issue removes more risk.</p>
            <div class="table-wrap" role="region" tabindex="0" aria-labelledby="risk-advisory-table-1-caption">
                <table>
                    <caption id="risk-advisory-table-1-caption">Recommendations ordered by rank</caption>
                    <thead>
                        <tr>
                            <th scope="col">Rank</th>
                            <th scope="col">Recommendation</th>
                            <th scope="col">Rule</th>
                            <th scope="col">Severity</th>
                            <th scope="col">Risk reduction score</th>
                            <th scope="col">Effort</th>
                            <th scope="col">Affected pages</th>
                            <th scope="col">Rationale</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($priorities as $priority)
                            <tr>
                                <td>{{ $priority['rank'] ?? $loop->iteration }}</td>
                                <th scope="row">{{ $priority['title'] ?? $priority['rule_key'] ?? 'Recommendation '.$loop->iteration }}</th>
                                <td class="code break-anywhere">{{ $priority['rule_key'] ?? '' }}</td>
                                <td>{{ ucfirst($priority['severity'] ?? '') }}</td>
                                <td>{{ $priority['risk_reduction_score'] ?? '' }}</td>
                                <td>{{ ucfirst($priority['ease_of_remediation'] ?? '') }}{{ ! empty($priority['quick_win']) ? ' (quick win)' : '' }}</td>
                                <td>{{ $priority['affected_pages'] ?? '' }}</td>
                                <td>{{ $priority['rationale'] ?? '' }}</td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>
    @endif
@endsection

@section('footer', 'Risk Advisory — '.$propertyName.' — Generated '.$generatedAt->format('F j, Y'))
