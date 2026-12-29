'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { execFile, spawnSync } = require('node:child_process');
const { promisify } = require('node:util');
const { chromium } = require('playwright');
const { createProxy } = require('../lighthouseProxy');
const { resolvePublicUrl } = require('../urlSafety');
const lighthouseCli = path.join(__dirname, '..', '..', 'node_modules', 'lighthouse', 'cli', 'index.js');

function listen(server) {
    return new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
}

function close(server) {
    return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

function proxyRequest(port, url) {
    return new Promise((resolve, reject) => {
        const request = http.get({ host: '127.0.0.1', port, path: url }, (response) => {
            let body = '';
            response.on('data', (chunk) => { body += chunk; });
            response.on('end', () => resolve({ status: response.statusCode, body }));
        });
        request.on('error', reject);
    });
}

function proxyConnect(port, authority) {
    return new Promise((resolve, reject) => {
        const request = http.request({
            host: '127.0.0.1',
            port,
            method: 'CONNECT',
            path: authority,
        });
        request.on('connect', (response, socket) => {
            socket.destroy();
            resolve(response.statusCode);
        });
        request.on('error', reject);
        request.end();
    });
}

describe('Lighthouse network proxy', () => {
    let origin;
    let proxy;
    let originPort;
    let proxyPort;
    let requests;
    let redirectTarget;

    beforeEach(async () => {
        requests = [];
        redirectTarget = null;
        origin = http.createServer((request, response) => {
            requests.push(request.url);
            if (request.url === '/redirect' && redirectTarget) {
                response.writeHead(302, { location: redirectTarget }).end();
                return;
            }
            response.setHeader('content-type', 'text/html');
            response.end('safe origin');
        });
        await listen(origin);
        originPort = origin.address().port;

        proxy = createProxy(async (url) => {
            if (!['safe.example', 'cdn.example'].includes(new URL(url).hostname)) {
                throw new Error('Forbidden destination');
            }
            return { hostname: 'safe.example', address: '127.0.0.1', family: 4 };
        });
        await listen(proxy);
        proxyPort = proxy.address().port;
    });

    afterEach(async () => {
        await close(proxy);
        await close(origin);
    });

    test('connects allowed HTTP requests to the pinned address', async () => {
        await expect(proxyRequest(proxyPort, `http://safe.example:${originPort}/page`))
            .resolves.toEqual({ status: 200, body: 'safe origin' });
        expect(requests).toEqual(['/page']);
    });

    test('allows independently resolved public subresource hosts', async () => {
        await expect(proxyRequest(proxyPort, `http://cdn.example:${originPort}/asset`))
            .resolves.toEqual({ status: 200, body: 'safe origin' });
        expect(requests).toEqual(['/asset']);
    });

    test('confines a development proxy to the exact origin while TLS checks are relaxed', async () => {
        await close(proxy);
        const resolve = jest.fn(async () => ({ hostname: 'safe.example', address: '127.0.0.1', family: 4 }));
        proxy = createProxy(resolve, `http://safe.example:${originPort}`);
        await listen(proxy);
        proxyPort = proxy.address().port;

        await expect(proxyRequest(proxyPort, `http://safe.example:${originPort}/page`))
            .resolves.toMatchObject({ status: 200 });
        await expect(proxyRequest(proxyPort, `http://cdn.example:${originPort}/asset`))
            .resolves.toMatchObject({ status: 403 });
        await expect(proxyRequest(proxyPort, `http://safe.example:${originPort + 1}/page`))
            .resolves.toMatchObject({ status: 403 });
        await expect(proxyConnect(proxyPort, `safe.example:${originPort}`)).resolves.toBe(403);
        expect(resolve).toHaveBeenCalledTimes(1);
        expect(requests).toEqual(['/page']);
    });

    test.each([
        'http://127.0.0.1/',
        'http://169.254.169.254/',
        'http://other.example/',
        'http://safe.example@127.0.0.1/',
    ])('blocks HTTP requests to %s', async (url) => {
        await expect(proxyRequest(proxyPort, url)).resolves.toMatchObject({ status: 403 });
        expect(requests).toEqual([]);
    });

    test('rejects unsafe CONNECT destinations', async () => {
        await expect(proxyConnect(proxyPort, `safe.example:${originPort}`)).resolves.toBe(200);
        await expect(proxyConnect(proxyPort, '127.0.0.1:80')).resolves.toBe(403);
        await expect(proxyConnect(proxyPort, 'safe.example@127.0.0.1:80')).resolves.toBe(403);
    });

    test('refuses private targets before opening a proxy', () => {
        const result = spawnSync(process.execPath, [
            require.resolve('../lighthouseProxy'),
            'http://127.0.0.1',
            '10',
        ], { encoding: 'utf8' });

        expect(result.status).toBe(1);
        expect(result.stdout).toBe('');
        expect(result.stderr).toContain('private, reserved, or invalid');
    });

    test('rechecks DNS and rejects a rebinding before opening a connection', async () => {
        let lookups = 0;
        const protectedProxy = createProxy((url) => resolvePublicUrl(url, async () => {
            lookups++;
            return [{ address: '127.0.0.1', family: 4 }];
        }));
        await listen(protectedProxy);

        try {
            await expect(proxyRequest(protectedProxy.address().port, 'http://rebound.example/'))
                .resolves.toMatchObject({ status: 403 });
            await expect(proxyConnect(protectedProxy.address().port, 'rebound.example:443'))
                .resolves.toBe(403);
            expect(lookups).toBe(2);
            expect(requests).toEqual([]);
        } finally {
            await close(protectedProxy);
        }
    });

    (fs.existsSync(chromium.executablePath()) ? test : test.skip)(
        'blocks browser navigation to loopback without bypassing the proxy',
        async () => {
            let privateRequests = 0;
            const privateServer = http.createServer((_request, response) => {
                privateRequests++;
                response.end('private');
            });
            await listen(privateServer);
            redirectTarget = `http://127.0.0.1:${privateServer.address().port}/`;

            const browser = await chromium.launch({
                headless: true,
                args: [
                    '--no-sandbox',
                    '--disable-quic',
                    '--disable-background-networking',
                    '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
                    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
                    `--proxy-server=http://127.0.0.1:${proxyPort}`,
                    '--proxy-bypass-list=<-loopback>',
                ],
            });

            try {
                const page = await browser.newPage();
                const allowed = await page.goto(`http://safe.example:${originPort}/page`);
                expect(allowed.status()).toBe(200);
                const redirected = await page.goto(`http://safe.example:${originPort}/redirect`);
                expect(redirected.status()).toBe(403);
                const denied = await page.goto(`http://127.0.0.1:${privateServer.address().port}/`);
                expect(denied.status()).toBe(403);
                const deniedIpv6 = await page.goto('http://[::1]/');
                expect(deniedIpv6.status()).toBe(403);
                const deniedMetadata = await page.goto('http://169.254.169.254/');
                expect(deniedMetadata.status()).toBe(403);
                expect(privateRequests).toBe(0);
            } finally {
                await browser.close();
                await close(privateServer);
            }
        },
        30000,
    );

    (fs.existsSync(chromium.executablePath()) && fs.existsSync(lighthouseCli) ? test : test.skip)(
        'runs the Lighthouse CLI with the network guard enabled',
        async () => {
            const args = [
                lighthouseCli,
                `http://safe.example:${originPort}/page`,
                '--output=json',
                '--output-path=stdout',
                '--quiet',
                '--only-categories=accessibility',
                `--chrome-path=${chromium.executablePath()}`,
                '--chrome-flags=--headless --no-sandbox --disable-gpu --disable-quic --disable-background-networking --force-webrtc-ip-handling-policy=disable_non_proxied_udp --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1" --proxy-server=http://127.0.0.1:'
                    + proxyPort + ' --proxy-bypass-list=<-loopback>',
            ];
            const { stdout } = await promisify(execFile)(process.execPath, args, {
                timeout: 60000,
                maxBuffer: 10 * 1024 * 1024,
            });

            expect(JSON.parse(stdout).categories.accessibility).toBeDefined();
            expect(requests).toContain('/page');
        },
        70000,
    );
});
