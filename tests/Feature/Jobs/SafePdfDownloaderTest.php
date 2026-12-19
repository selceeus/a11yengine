<?php

use App\Services\IpSafetyChecker;
use App\Services\SafePdfDownloader;

class PdfDownloadTransportDouble extends SafePdfDownloader
{
    public array $options = [];

    public array $headers = ["HTTP/1.1 200 OK\r\n"];

    public array $chunks = ['%PDF-1.7 test document'];

    public int $status = 200;

    public int $connections = 0;

    public ?string $requestedUrl = null;

    protected function transfer(string $url, array $options): int
    {
        $this->connections++;
        $this->requestedUrl = $url;
        $this->options = $options;
        $handle = curl_init();

        try {
            foreach ($this->headers as $header) {
                if (strlen($header) !== $options[CURLOPT_HEADERFUNCTION]($handle, $header)) {
                    return 0;
                }
            }

            foreach ($this->chunks as $chunk) {
                if (strlen($chunk) !== $options[CURLOPT_WRITEFUNCTION]($handle, $chunk)) {
                    return 0;
                }
            }

            return $this->status;
        } finally {
            curl_close($handle);
        }
    }
}

beforeEach(function (): void {
    $this->checker = Mockery::mock(IpSafetyChecker::class);
    $this->checker->shouldReceive('resolvePublicAddress')->with('https://example.com/report.pdf')
        ->andReturn(['host' => 'example.com', 'port' => 443, 'address' => '93.184.216.34', 'literal' => false])
        ->byDefault();
    $this->downloader = new PdfDownloadTransportDouble($this->checker);
});

it('downloads PDF bytes with bounded resources and pins DNS without changing the TLS hostname', function (): void {
    $this->checker->shouldReceive('resolvePublicAddress')->once()->andReturn(
        ['host' => 'example.com', 'port' => 443, 'address' => '93.184.216.34', 'literal' => false],
    );

    expect($this->downloader->download('https://example.com/report.pdf'))->toBe('%PDF-1.7 test document')
        ->and($this->downloader->requestedUrl)->toBe('https://example.com/report.pdf')
        ->and($this->downloader->connections)->toBe(1);

    $options = $this->downloader->options;
    expect($options[CURLOPT_RESOLVE])->toBe(['example.com:443:93.184.216.34'])
        ->and($options[CURLOPT_PROXY])->toBe('')
        ->and($options[CURLOPT_FOLLOWLOCATION])->toBeFalse()
        ->and($options[CURLOPT_MAXREDIRS])->toBe(0)
        ->and($options[CURLOPT_PROTOCOLS])->toBe(CURLPROTO_HTTP | CURLPROTO_HTTPS)
        ->and($options[CURLOPT_CONNECTTIMEOUT])->toBe(5)
        ->and($options[CURLOPT_TIMEOUT])->toBe(20)
        ->and($options[CURLOPT_LOW_SPEED_LIMIT])->toBe(1024)
        ->and($options[CURLOPT_LOW_SPEED_TIME])->toBe(10)
        ->and($options[CURLOPT_SSL_VERIFYPEER])->toBeTrue()
        ->and($options[CURLOPT_SSL_VERIFYHOST])->toBe(2)
        ->and($options[CURLOPT_HTTP_CONTENT_DECODING])->toBeFalse();
});

it('blocks private and reserved literal destinations before connecting', function (string $host): void {
    $downloader = new PdfDownloadTransportDouble(new IpSafetyChecker);

    expect(fn () => $downloader->download("http://{$host}/report.pdf"))->toThrow(RuntimeException::class)
        ->and($downloader->connections)->toBe(0);
})->with([
    '127.0.0.1', '10.0.0.1', '172.16.0.1', '192.168.1.1', '169.254.169.254',
    '0.0.0.0', '100.64.0.1', '198.18.0.1', '224.0.0.1', '192.0.2.1',
    '[::1]', '[fc00::1]', '[fe80::1]', '[::ffff:127.0.0.1]',
    '[::ffff:8.8.8.8]', '[2002:0808:0808::1]', '[2001:db8::1]',
]);

it('blocks malformed URLs, non-http schemes and credentials before resolving', function (string $url): void {
    $this->checker->shouldNotReceive('resolvePublicAddress');

    expect(fn () => $this->downloader->download($url))->toThrow(RuntimeException::class)
        ->and($this->downloader->connections)->toBe(0);
})->with([
    'file:///etc/passwd', 'ftp://example.com/report.pdf', 'gopher://example.com/report.pdf',
    'https://user:password@example.com/report.pdf', 'https://user@example.com/report.pdf',
    'https://example.com\\@127.0.0.1/report.pdf', "https://example.com/\r\nreport.pdf", 'not a URL',
    'http://2130706433/report.pdf', 'http://0177.0.0.1/report.pdf', 'http://0x7f000001/report.pdf',
    'http://127.1/report.pdf',
]);

it('fails closed when DNS is unresolved or contains unsafe answers', function (): void {
    $this->checker->shouldReceive('resolvePublicAddress')->once()->andReturnNull();

    expect(fn () => $this->downloader->download('https://example.com/report.pdf'))
        ->toThrow(RuntimeException::class, 'SSRF protection')
        ->and($this->downloader->connections)->toBe(0);
});

it('rejects unsafe selected addresses even if the shared checker accepts them', function (string $address): void {
    $this->checker->shouldReceive('resolvePublicAddress')->once()->andReturn(
        ['host' => 'example.com', 'port' => 443, 'address' => $address, 'literal' => false],
    );

    expect(fn () => $this->downloader->download('https://example.com/report.pdf'))
        ->toThrow(RuntimeException::class, 'SSRF protection')
        ->and($this->downloader->connections)->toBe(0);
})->with(['100.64.0.1', '198.19.0.1', '224.0.0.1', '192.0.0.8', '192.88.99.1']);

it('allows public literal IPv4 and IPv6 destinations', function (string $host): void {
    $downloader = new PdfDownloadTransportDouble(new IpSafetyChecker);

    expect($downloader->download("https://{$host}/report.pdf"))->toBe('%PDF-1.7 test document')
        ->and($downloader->connections)->toBe(1);
})->with(['8.8.8.8', '[2606:4700:4700::1111]']);

it('rejects every redirect without opening another connection', function (int $status, string $destination): void {
    $this->downloader->headers = ["HTTP/1.1 {$status} Redirect\r\n", "Location: {$destination}\r\n"];
    $this->downloader->status = $status;

    expect(fn () => $this->downloader->download('https://example.com/report.pdf'))
        ->toThrow(RuntimeException::class, 'redirects')
        ->and($this->downloader->connections)->toBe(1);
})->with([301, 302, 303, 307, 308])->with([
    'http://127.0.0.1/secret', 'http://169.254.169.254/latest/meta-data/',
    'https://example.com/next.pdf', 'https://public.example/next.pdf',
]);

it('rejects oversized declared bodies before reading them', function (): void {
    $this->downloader->headers[] = 'Content-Length: '.(SafePdfDownloader::MAX_BYTES + 1)."\r\n";

    expect(fn () => $this->downloader->download('https://example.com/report.pdf'))
        ->toThrow(RuntimeException::class, '20 MiB size limit');
});

it('enforces the actual byte limit without trusting content length', function (): void {
    $this->downloader->headers[] = "Content-Length: 1\r\n";
    $this->downloader->chunks = ['%PDF-'.str_repeat('x', SafePdfDownloader::MAX_BYTES - 5), 'x'];

    expect(fn () => $this->downloader->download('https://example.com/report.pdf'))
        ->toThrow(RuntimeException::class, '20 MiB size limit');
});

it('allows a PDF exactly at the size limit', function (): void {
    $this->downloader->chunks = ['%PDF-'.str_repeat('x', SafePdfDownloader::MAX_BYTES - 5)];

    expect(strlen($this->downloader->download('https://example.com/report.pdf')))->toBe(SafePdfDownloader::MAX_BYTES);
});

it('accepts a PDF header after leading bytes', function (): void {
    $this->downloader->chunks = ["\r\n%PDF-1.7 document"];

    expect($this->downloader->download('https://example.com/report.pdf'))->toBe("\r\n%PDF-1.7 document");
});

it('limits response headers and rejects compressed responses', function (string $header, string $message): void {
    $this->downloader->headers[] = $header;

    expect(fn () => $this->downloader->download('https://example.com/report.pdf'))->toThrow(RuntimeException::class, $message);
})->with([
    [str_repeat('x', 65537), 'headers exceed'],
    ["Content-Encoding: gzip\r\n", 'unsupported content encoding'],
]);

it('rejects failed, partial, empty and non-PDF downloads', function (int $status, string $body): void {
    $this->downloader->status = $status;
    $this->downloader->chunks = [$body];

    expect(fn () => $this->downloader->download('https://example.com/report.pdf'))->toThrow(RuntimeException::class);
})->with([[0, '%PDF-1.7'], [206, '%PDF-1.7'], [204, ''], [200, ''], [200, '<html>not a PDF</html>']]);

it('rejects oversized URLs before resolving', function (): void {
    $this->checker->shouldNotReceive('resolvePublicAddress');

    expect(fn () => $this->downloader->download('https://example.com/'.str_repeat('x', 8192)))
        ->toThrow(RuntimeException::class)
        ->and($this->downloader->connections)->toBe(0);
});
