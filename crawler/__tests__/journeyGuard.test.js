'use strict';

const http = require('http');
const { chromium } = require('playwright');
const { configureAuth } = require('../authenticator');
const { guardJourneyNavigation } = require('../journeyGuard');

jest.setTimeout(30000);

let browser;
let source;
let other;
let baseUrl;
let otherUrl;
let sourceRequests;
let otherRequests;
let context;
let page;
let guard;

beforeAll(async () => {
    other = http.createServer((request, response) => {
        otherRequests.push(request.url);
        response.end('Other origin');
    });
    await new Promise((resolve) => other.listen(0, '127.0.0.1', resolve));
    otherUrl = `http://127.0.0.1:${other.address().port}`;

    source = http.createServer((request, response) => {
        sourceRequests.push({ url: request.url, headers: request.headers });
        if (request.url === '/same-redirect') {
            response.writeHead(302, { location: '/done' });
        } else if (request.url === '/other-redirect') {
            response.writeHead(302, { location: `${otherUrl}/destination` });
        } else if (request.url === '/post-redirect') {
            response.writeHead(307, { location: `${otherUrl}/destination` });
        } else if (request.url === '/excluded-redirect') {
            response.writeHead(302, { location: '/logout' });
        } else if (request.url === '/page') {
            response.setHeader('content-type', 'text/html');
            response.end(`
                <button id="popup" onclick="window.open('/other-redirect')">Open</button>
                <form action="/post-redirect" method="post"><input name="value" value="sensitive"><button id="submit">Submit</button></form>
            `);
            return;
        }
        response.end('OK');
    });
    await new Promise((resolve) => source.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${source.address().port}`;
    browser = await chromium.launch({ headless: true });
});

beforeEach(async () => {
    sourceRequests = [];
    otherRequests = [];
    context = await browser.newContext({ serviceWorkers: 'block' });
    page = await context.newPage();
    guard = await guardJourneyNavigation(context, page, baseUrl, ['logout']);
});

afterEach(async () => {
    await guard.dispose();
    await context.close();
});

afterAll(async () => {
    await browser.close();
    await new Promise((resolve) => source.close(resolve));
    await new Promise((resolve) => other.close(resolve));
});

test('allows same-origin redirects while preserving configured authentication headers', async () => {
    await configureAuth(context, page, {
        type: 'header',
        config: { headers: { 'X-Access-Key': 'test-header' } },
    }, baseUrl);

    await page.goto(`${baseUrl}/same-redirect`);
    guard.assertAllowed();

    expect(page.url()).toBe(`${baseUrl}/done`);
    expect(sourceRequests.find((request) => request.url === '/done').headers['x-access-key']).toBe('test-header');
});

test('blocks a cross-origin redirect before the destination is requested', async () => {
    await expect(page.goto(`${baseUrl}/other-redirect`)).rejects.toThrow();

    expect(() => guard.assertAllowed()).toThrow('outside the property origin');
    expect(otherRequests).toEqual([]);
});

test('blocks excluded redirect destinations before they are requested', async () => {
    await expect(page.goto(`${baseUrl}/excluded-redirect`)).rejects.toThrow();

    expect(() => guard.assertAllowed()).toThrow('excluded path');
    expect(sourceRequests.map((request) => request.url)).not.toContain('/logout');
});

test('blocks a cross-origin redirect before a form body can be forwarded', async () => {
    await page.goto(`${baseUrl}/page`);
    const requestFailed = page.waitForEvent('requestfailed', {
        predicate: (request) => request.url().includes('/post-redirect'),
    });
    await page.click('#submit').catch(() => {});
    await requestFailed;

    expect(() => guard.assertAllowed()).toThrow('outside the property origin');
    expect(otherRequests).toEqual([]);
});

test('blocks excluded redirect destinations for fetch requests', async () => {
    await page.goto(`${baseUrl}/page`);
    await page.evaluate(() => fetch('/excluded-redirect').catch(() => null));

    expect(() => guard.assertAllowed()).toThrow('excluded path');
    expect(sourceRequests.map((request) => request.url)).not.toContain('/logout');
});

test('blocks a cross-origin redirect from a same-origin iframe', async () => {
    await page.goto(`${baseUrl}/page`);
    const requestFailed = page.waitForEvent('requestfailed', {
        predicate: (request) => request.url().includes('/other-redirect'),
        timeout: 5000,
    });
    await page.evaluate(() => {
        const frame = document.createElement('iframe');
        frame.src = '/other-redirect';
        document.body.append(frame);
    });
    await requestFailed;

    expect(() => guard.assertAllowed()).toThrow('outside the property origin');
    expect(otherRequests).toEqual([]);
});

test('blocks popup navigation before a popup can follow a redirect', async () => {
    await configureAuth(context, page, {
        type: 'header',
        config: { headers: { 'X-Access-Key': 'test-header' } },
    }, baseUrl);
    await page.goto(`${baseUrl}/page`);
    const popupOpened = context.waitForEvent('page');
    await page.click('#popup');
    await popupOpened;

    expect(() => guard.assertAllowed()).toThrow('popups are not supported');
    expect(otherRequests).toEqual([]);
    expect(sourceRequests.map((request) => request.url)).not.toContain('/other-redirect');
});
