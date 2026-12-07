@extends('pdf.layout')

@section('title', 'Accessibility Conformance Report — '.$report->product_name)
@section('heading', 'Accessibility Conformance Report: '.$report->product_name)
@section('subtitle', 'WCAG 2.2'.($report->product_version ? ' · Version '.$report->product_version : ''))

@section('content')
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
        <div class="table-wrap" role="region" tabindex="0" aria-labelledby="conformance-reports-table-1-caption">
            <table>
                <caption id="conformance-reports-table-1-caption">Conformance outcomes and remarks for each success criterion</caption>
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
                        @php
                            $remarks = collect([
                                $criterion->remarks,
                                $criterion->issue_count > 0
                                    ? "Automated evidence: {$criterion->issue_count} active issue(s) across {$criterion->affected_page_count} page(s)."
                                    : null,
                            ])->filter()->implode("\n\n");
                        @endphp
                        <tr>
                            <th scope="row">{{ $criterion->criterion }} — {{ $criterion->title }}</th>
                            <td>{{ $criterion->level }}</td>
                            <td>{{ ucwords(str_replace('_', ' ', $criterion->conformance->value)) }}</td>
                            <td class="remarks">{{ $remarks }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    </section>

    <section aria-labelledby="notice-heading">
        <h2 id="notice-heading">About this report</h2>
        <p class="notice">
            Automated findings are evidence, not proof of conformance. This ACR-style report requires human review and is
            not an independent certification or an official VPAT® template.
        </p>
    </section>
@endsection
