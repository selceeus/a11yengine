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
