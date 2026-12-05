'use strict';

const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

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
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
});

function runCrawler(input) {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [
            path.join(__dirname, '..', 'scan.js'),
            baseUrl,
            '--journey-stdin',
        ], { env: { ...process.env, CRAWLER_LOG_LEVEL: 'warn' } });
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (chunk) => { stdout += chunk; });
        child.stderr.on('data', (chunk) => { stderr += chunk; });
        child.on('error', reject);
        child.on('close', (code) => resolve({ code, stdout, stderr }));
        child.stdin.end(JSON.stringify(input));
    });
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
