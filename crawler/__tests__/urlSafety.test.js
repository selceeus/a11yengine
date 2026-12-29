'use strict';

const {
    guardPublicNetwork,
    isPublicAddress,
    pinnedLookup,
    resolvePublicUrl,
} = require('../urlSafety');

describe('isPublicAddress', () => {
    test.each([
        ['127.0.0.1', 4],
        ['10.0.0.1', 4],
        ['169.254.169.254', 4],
        ['::1', 6],
        ['fc00::1', 6],
        ['fe80::1', 6],
        ['::ffff:127.0.0.1', 6],
    ])('rejects non-public address %s', (address, family) => {
        expect(isPublicAddress(address, family)).toBe(false);
    });

    test('accepts a globally routable address', () => {
        expect(isPublicAddress('93.184.216.34', 4)).toBe(true);
    });
});

describe('resolvePublicUrl', () => {
    test('fails if any DNS answer is private', async () => {
        await expect(resolvePublicUrl('https://site.example', async () => [
            { address: '93.184.216.34', family: 4 },
            { address: '127.0.0.1', family: 4 },
        ])).rejects.toThrow('private, reserved, or invalid');
    });

    test('returns a pinned address for a public hostname', async () => {
        await expect(resolvePublicUrl('https://site.example', async () => [
            { address: '93.184.216.34', family: 4 },
        ])).resolves.toEqual({
            hostname: 'site.example',
            address: '93.184.216.34',
            family: 4,
            literal: false,
        });
    });

    test('pins the DNS lookup callback to the checked address', (done) => {
        const lookup = pinnedLookup({
            hostname: 'site.example',
            address: '93.184.216.34',
            family: 4,
        });

        lookup('site.example', {}, (error, address, family) => {
            expect(error).toBeNull();
            expect(address).toBe('93.184.216.34');
            expect(family).toBe(4);
            done();
        });
    });
});

describe('guardPublicNetwork', () => {
    test('aborts requests whose DNS answers include a private IP', async () => {
        let routeHandler;
        const context = {
            route: jest.fn(async (_pattern, handler) => {
                routeHandler = handler;
            }),
            unroute: jest.fn(),
        };
        const route = {
            request: () => ({ url: () => 'https://site.example/data' }),
            abort: jest.fn(),
            fallback: jest.fn(),
        };
        const guard = await guardPublicNetwork(context, 'site.example', async () => [
            { address: '10.0.0.4', family: 4 },
        ]);

        await routeHandler(route);

        expect(route.abort).toHaveBeenCalledWith('blockedbyclient');
        expect(route.fallback).not.toHaveBeenCalled();
        await guard.dispose();
    });

    describe('explicit local-development scan origin', () => {
        let environment;
        let origin;
        const lookup = async () => [{ address: '127.0.0.1', family: 4 }];

        beforeEach(() => {
            environment = process.env.A11YENGINE_CRAWLER_ENVIRONMENT;
            origin = process.env.A11YENGINE_CRAWLER_LOCAL_ORIGIN;
            process.env.A11YENGINE_CRAWLER_ENVIRONMENT = 'local';
            process.env.A11YENGINE_CRAWLER_LOCAL_ORIGIN = 'https://site.local';
        });

        afterEach(() => {
            if (environment === undefined) {
                delete process.env.A11YENGINE_CRAWLER_ENVIRONMENT;
            } else {
                process.env.A11YENGINE_CRAWLER_ENVIRONMENT = environment;
            }
            if (origin === undefined) {
                delete process.env.A11YENGINE_CRAWLER_LOCAL_ORIGIN;
            } else {
                process.env.A11YENGINE_CRAWLER_LOCAL_ORIGIN = origin;
            }
        });

        test.each([
            [{ address: '127.0.0.1', family: 4 }],
            [{ address: '::1', family: 6 }],
        ])('allows the exact origin on loopback without classifying loopback as public', async (address) => {
            const resolution = await resolvePublicUrl('https://SITE.local/page', async () => [address]);
            expect(resolution.address).toBe(address.address);
            expect(isPublicAddress(address.address, address.family)).toBe(false);
        });

        test.each(['production', 'testing', undefined])('rejects the exception in environment %s', async (value) => {
            if (value === undefined) {
                delete process.env.A11YENGINE_CRAWLER_ENVIRONMENT;
            } else {
                process.env.A11YENGINE_CRAWLER_ENVIRONMENT = value;
            }
            await expect(resolvePublicUrl('https://site.local', lookup)).rejects.toThrow('private, reserved, or invalid');
        });

        test('requires an explicit origin', async () => {
            delete process.env.A11YENGINE_CRAWLER_LOCAL_ORIGIN;
            await expect(resolvePublicUrl('https://site.local', lookup)).rejects.toThrow('private, reserved, or invalid');
        });

        test.each([
            'https://other.local',
            'http://site.local',
            'https://site.local:8443',
            'https://127.0.0.1',
            'https://[::1]',
        ])('rejects unapproved host, scheme or port: %s', async (url) => {
            await expect(resolvePublicUrl(url, lookup)).rejects.toThrow('private, reserved, or invalid');
        });

        test.each(['10.0.0.1', '169.254.169.254', '192.168.1.1', '127.0.0.2'])('never allows other private addresses: %s', async (address) => {
            await expect(resolvePublicUrl('https://site.local', async () => [{ address, family: 4 }]))
                .rejects.toThrow('private, reserved, or invalid');
        });

        test('rejects mixed public and loopback DNS answers', async () => {
            await expect(resolvePublicUrl('https://site.local', async () => [
                { address: '127.0.0.1', family: 4 },
                { address: '93.184.216.34', family: 4 },
            ])).rejects.toThrow('private, reserved, or invalid');
        });

        test('refuses a local development origin that resolves to a public address', async () => {
            await expect(resolvePublicUrl('https://site.local', async () => [
                { address: '93.184.216.34', family: 4 },
            ])).rejects.toThrow('private, reserved, or invalid');
        });

        test.each(['https://site.local/path', 'https://user:pass@site.local', 'https://site.example', 'file:///site.local'])
        ('fails explicitly for malformed local configuration: %s', async (value) => {
            process.env.A11YENGINE_CRAWLER_LOCAL_ORIGIN = value;
            await expect(resolvePublicUrl('https://site.local', lookup)).rejects.toThrow('configured local crawler origin');
        });

        test('guards local subresources and blocks a redirect to another loopback port', async () => {
            let handler;
            const context = {
                route: jest.fn(async (_pattern, callback) => { handler = callback; }),
                unroute: jest.fn(),
            };
            const allowed = {
                request: () => ({ url: () => 'https://site.local/wp-includes/style.css' }),
                fallback: jest.fn(),
                abort: jest.fn(),
            };
            const redirected = {
                request: () => ({ url: () => 'https://site.local:8443/admin' }),
                fallback: jest.fn(),
                abort: jest.fn(),
            };
            const guard = await guardPublicNetwork(context, 'site.local', lookup);
            await handler(allowed);
            await handler(redirected);
            expect(allowed.fallback).toHaveBeenCalledTimes(1);
            expect(allowed.abort).not.toHaveBeenCalled();
            expect(redirected.abort).toHaveBeenCalledWith('blockedbyclient');
            expect(redirected.fallback).not.toHaveBeenCalled();
            const external = {
                request: () => ({ url: () => 'https://93.184.216.34/asset' }),
                fallback: jest.fn(),
                abort: jest.fn(),
            };
            await handler(external);
            expect(external.abort).toHaveBeenCalledWith('blockedbyclient');
            expect(external.fallback).not.toHaveBeenCalled();
            await guard.dispose();
        });
    });

    test('aborts hostname requests outside the pinned scan host', async () => {
        let routeHandler;
        const context = {
            route: jest.fn(async (_pattern, handler) => {
                routeHandler = handler;
            }),
            unroute: jest.fn(),
        };
        const route = {
            request: () => ({ url: () => 'https://external.example/data' }),
            abort: jest.fn(),
            fallback: jest.fn(),
        };
        const lookup = jest.fn();
        const guard = await guardPublicNetwork(context, 'site.example', lookup);

        await routeHandler(route);

        expect(route.abort).toHaveBeenCalledWith('blockedbyclient');
        expect(lookup).not.toHaveBeenCalled();
        await guard.dispose();
    });
});
