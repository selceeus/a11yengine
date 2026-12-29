'use strict';

const http = require('http');
const { Readable } = require('node:stream');

jest.mock('../urlSafety', () => ({
    isAllowedLocalUrl: jest.requireActual('../urlSafety').isAllowedLocalUrl,
    resolvePublicUrl: jest.fn(async (rawUrl) => ({
        hostname: new URL(rawUrl).hostname,
        address: '127.0.0.1',
        family: 4,
        literal: false,
    })),
    guardPublicNetwork: jest.fn().mockResolvedValue({ dispose: jest.fn().mockResolvedValue(undefined) }),
}));

jest.setTimeout(90000);

let server;
let baseUrl;

beforeAll(async () => {
    server = http.createServer((request, response) => {
        response.writeHead(200, { 'content-type': 'text/html' });
        response.end(`<!doctype html>
            <html lang="en"><head><title>Checkout fixture</title></head>
            <body>
                <main>
                    <h1>Checkout</h1>
                    <form id="checkout">
                        <label for="customer">Customer</label>
                        <input id="customer" name="customer">
                        <button type="submit">Continue</button>
                    </form>
                    <p id="result"></p>
                </main>
                <script>
                    document.querySelector('#checkout').addEventListener('submit', (event) => {
                        event.preventDefault();
                        const value = document.querySelector('#customer').value;
                        const html = value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
                        document.querySelector('#result').textContent =
                            value ? 'STATE_PRESERVED ' + value + ' ' + encodeURIComponent(value) + ' ' + html : 'STATE_LOST';
                    });
                </script>
            </body></html>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://localhost:${server.address().port}`;
});

afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
});

async function runCrawler(input) {
    const { scan } = require('../scan');
    const originalArgv = process.argv;
    const originalExitCode = process.exitCode;
    const originalStdin = Object.getOwnPropertyDescriptor(process, 'stdin');
    const stdout = [];
    const stderr = [];
    const stdoutWrite = jest.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
        stdout.push(String(chunk));
        return true;
    });
    const stderrWrite = jest.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
        stderr.push(String(chunk));
        return true;
    });

    process.argv = [process.execPath, 'scan.js', baseUrl, '--journey-stdin'];
    process.exitCode = undefined;
    Object.defineProperty(process, 'stdin', {
        configurable: true,
        value: Readable.from([JSON.stringify(input)]),
    });

    try {
        await scan();

        return { code: process.exitCode, stdout: stdout.join(''), stderr: stderr.join('') };
    } finally {
        stdoutWrite.mockRestore();
        stderrWrite.mockRestore();
        process.argv = originalArgv;
        process.exitCode = originalExitCode;
        if (originalStdin) {
            Object.defineProperty(process, 'stdin', originalStdin);
        }
    }
}

test('audits the live form state and redacts sensitive values from the crawler output', async () => {
    const secret = 'customer "A&B"';
    const step = (position, action, options) => ({
        key: `00000000-0000-4000-8000-00000000000${position + 1}`,
        position,
        label: `Step ${position + 1}`,
        action,
        auditAfter: true,
        isSensitive: false,
        timeoutMs: 10000,
        ...options,
    });
    const result = await runCrawler({
        auth: null,
        steps: [
            step(0, 'visit', { url: `${baseUrl}/form`, auditAfter: false }),
            step(1, 'fill', { selector: '#customer', value: secret, isSensitive: true }),
            step(2, 'submit', { selector: '#checkout' }),
        ],
    });

    expect(result.code).toBe(0);
    const output = JSON.parse(result.stdout);
    expect(output.pages).toHaveLength(2);
    expect(output.pages[0].journeyStep.position).toBe(1);
    expect(output.pages[0].interactiveSkipped).toBe(true);
    expect(output.pages[1].journeyStep.position).toBe(2);
    expect(output.pages[1].visibleText).toContain('STATE_PRESERVED');
    expect(output.pages[1].visibleText).not.toContain('STATE_LOST');
    expect(result.stdout).not.toContain(JSON.stringify(secret).slice(1, -1));
    expect(result.stdout).not.toContain(encodeURIComponent(secret));
    expect(result.stdout).not.toContain('customer &quot;A&amp;B&quot;');
    expect(result.stderr).not.toContain(secret);
});
