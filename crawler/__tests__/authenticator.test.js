'use strict';

const {
    configureAuth,
    contextOptionsForAuth,
    originsMatch,
    redactData,
    redactSecrets,
} = require('../authenticator');

const baseUrl = 'https://example.com';

function makeRoute(url, headers = {}) {
    return {
        request: () => ({
            url: () => url,
            headers: () => headers,
        }),
        fallback: jest.fn().mockResolvedValue(undefined),
    };
}

function makeContext() {
    let routeHandler;

    return {
        route: jest.fn(async (_pattern, handler) => {
            routeHandler = handler;
        }),
        addCookies: jest.fn().mockResolvedValue(undefined),
        get routeHandler() {
            return routeHandler;
        },
    };
}

describe('contextOptionsForAuth', () => {
    test('scopes HTTP Basic credentials to the property origin', () => {
        expect(contextOptionsForAuth({
            type: 'basic',
            config: { username: 'scanner', password: 'secret' },
        }, baseUrl)).toEqual({
            httpCredentials: {
                username: 'scanner',
                password: 'secret',
                origin: baseUrl,
            },
        });
    });

    test('loads only the property origin storage and defers cookies for origin scoping', () => {
        const options = contextOptionsForAuth({
            type: 'storage_state',
            config: {
                storage_state: {
                    cookies: [
                        { name: 'session', value: 'secret', domain: '.example.com', path: '/' },
                        { name: 'other', value: 'secret', domain: 'other.example', path: '/' },
                    ],
                    origins: [
                        { origin: baseUrl, localStorage: [{ name: 'token', value: 'local-secret' }] },
                        { origin: 'https://example.com:8443', localStorage: [] },
                    ],
                },
            },
        }, baseUrl);

        expect(options.storageState.cookies).toEqual([]);
        expect(options.storageState.origins).toHaveLength(1);
        expect(options.storageState.origins[0].origin).toBe(baseUrl);
    });
});

describe('configureAuth', () => {
    test('adds configured headers only to the exact origin and strips them from cross-origin redirects', async () => {
        const context = makeContext();
        await configureAuth(context, {}, {
            type: 'header',
            config: { headers: { 'X-Access-Key': 'secret' } },
        }, baseUrl);

        const sameOriginRoute = makeRoute(`${baseUrl}/private`, { accept: 'text/html' });
        await context.routeHandler(sameOriginRoute);
        expect(sameOriginRoute.fallback).toHaveBeenCalledWith({
            headers: { accept: 'text/html', 'x-access-key': 'secret' },
        });

        const redirectedRoute = makeRoute('https://example.com:8443/private', {
            accept: 'text/html',
            cookie: 'session=secret',
            'x-access-key': 'secret',
        });
        await context.routeHandler(redirectedRoute);
        expect(redirectedRoute.fallback).toHaveBeenCalledWith({
            headers: { accept: 'text/html' },
        });
    });

    test('scopes cookie authentication and strips cookies from other origins', async () => {
        const context = makeContext();
        await configureAuth(context, {}, {
            type: 'cookie',
            config: { cookies: [{ name: 'session', value: 'secret' }] },
        }, baseUrl);

        expect(context.addCookies).toHaveBeenCalledWith([
            { name: 'session', value: 'secret', url: `${baseUrl}/` },
        ]);

        const request = makeRoute('https://example.com:8443/private', {
            accept: 'text/html',
            cookie: 'session=secret',
        });
        await context.routeHandler(request);
        expect(request.fallback).toHaveBeenCalledWith({ headers: { accept: 'text/html' } });
    });

    test('converts storage-state cookies to host-only cookies for the property origin', async () => {
        const context = makeContext();
        await configureAuth(context, {}, {
            type: 'storage_state',
            config: {
                storage_state: {
                    cookies: [
                        {
                            name: 'session',
                            value: 'secret',
                            domain: '.example.com',
                            path: '/app',
                            expires: -1,
                            httpOnly: true,
                            secure: true,
                            sameSite: 'Lax',
                        },
                        {
                            name: 'other',
                            value: 'secret',
                            domain: 'other.example',
                            path: '/',
                        },
                    ],
                    origins: [],
                },
            },
        }, baseUrl);

        expect(context.addCookies).toHaveBeenCalledWith([
            {
                name: 'session',
                value: 'secret',
                url: `${baseUrl}/app`,
                expires: -1,
                httpOnly: true,
                secure: true,
                sameSite: 'Lax',
            },
        ]);

        const request = makeRoute('https://example.com:8443/private', {
            cookie: 'session=secret',
        });
        await context.routeHandler(request);
        expect(request.fallback).toHaveBeenCalledWith({ headers: {} });
    });

    test('rejects form login URLs outside the property origin', async () => {
        const context = makeContext();
        const page = { goto: jest.fn() };

        await expect(configureAuth(context, page, {
            type: 'form_login',
            config: { login_url: 'https://example.com:8443/login' },
        }, baseUrl)).rejects.toThrow('property origin');

        expect(page.goto).not.toHaveBeenCalled();
    });
});

describe('origin and secret helpers', () => {
    test('treats explicit default ports as the same origin but rejects other ports', () => {
        expect(originsMatch(baseUrl, 'https://example.com:443/login')).toBe(true);
        expect(originsMatch(baseUrl, 'https://example.com:8443/login')).toBe(false);
    });

    test('redacts secrets from all supported credential sources', () => {
        const auth = {
            config: {
                username: 'scanner',
                password: 'basic-secret',
                headers: { authorization: 'header-secret' },
                cookies: [{ value: 'cookie-secret' }],
                storage_state: { origins: [{ localStorage: [{ name: 'token', value: 'storage-secret' }] }] },
            },
        };

        expect(redactSecrets(
            'scanner basic-secret header-secret cookie-secret storage-secret',
            auth,
        )).toBe('[REDACTED] [REDACTED] [REDACTED] [REDACTED] [REDACTED]');
    });

    test('redacts escaped, URL-encoded and HTML-encoded values without damaging journey identities', () => {
        const secret = `value "&/`;
        const result = redactData({
            journeyStep: { key: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', label: secret },
            visibleText: `${secret} ${encodeURIComponent(secret)} value &quot;&amp;/`,
            html: `<input value="value &quot;&amp;/">`,
        }, null, [secret]);

        expect(result.journeyStep.key).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
        expect(result.journeyStep.label).toBe('[REDACTED]');
        expect(result.visibleText).toBe('[REDACTED] [REDACTED] [REDACTED]');
        expect(result.html).toBe('<input value="[REDACTED]">');
    });
});
