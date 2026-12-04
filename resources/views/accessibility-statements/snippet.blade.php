<section>
    <h2>Accessibility statement for {{ $statement['property']['name'] }}</h2>
    @foreach (explode("\n", $statement['commitment']) as $paragraph)
        @if (filled(trim($paragraph)))
            <p>{{ trim($paragraph) }}</p>
        @endif
    @endforeach

    <h3>Conformance status</h3>
    <p>Our target is {{ $statement['standard'] }}.</p>
    <p>{{ $statement['conformance_description'] }}</p>
    @if ($statement['acr_evaluation_date'])
        <p>Latest ACR evaluation date: <time datetime="{{ $statement['acr_evaluation_date'] }}">{{ $statement['acr_evaluation_date'] }}</time></p>
    @endif

    <h3>Known limitations</h3>
    @if (filled($statement['known_limitations']))
        <ul>
            @foreach (explode("\n", $statement['known_limitations']) as $limitation)
                @if (filled(trim($limitation)))
                    <li>{{ trim($limitation) }}</li>
                @endif
            @endforeach
        </ul>
    @else
        <p>No limitations have been recorded in this statement.</p>
    @endif

    <h3>Feedback</h3>
    <p>Please contact us if you experience an accessibility barrier.</p>
    @if ($statement['feedback_email'])
        <p><a href="mailto:{{ $statement['feedback_email'] }}">{{ $statement['feedback_email'] }}</a></p>
    @endif
    @if ($statement['feedback_url'])
        <p><a href="{{ $statement['feedback_url'] }}">Accessibility feedback form</a></p>
    @endif

    <h3>Assessment</h3>
    @foreach (explode("\n", $statement['assessment_approach']) as $paragraph)
        @if (filled(trim($paragraph)))
            <p>{{ trim($paragraph) }}</p>
        @endif
    @endforeach
    <p>Assessment date: <time datetime="{{ $statement['assessment_date'] }}">{{ $statement['assessment_date'] }}</time></p>
    <p>Statement last updated: <time datetime="{{ $statement['updated_at'] }}">{{ $statement['updated_at'] }}</time></p>
</section>
