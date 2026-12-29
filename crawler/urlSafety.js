'use strict';

const dns = require('node:dns').promises;
const net = require('node:net');

const nonPublicIpv4 = new net.BlockList();
[
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.0.2.0', 24],
    ['192.88.99.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['198.51.100.0', 24],
    ['203.0.113.0', 24],
    ['224.0.0.0', 4],
    ['240.0.0.0', 4],
].forEach(([address, prefix]) => nonPublicIpv4.addSubnet(address, prefix, 'ipv4'));

const globalIpv6 = new net.BlockList();
globalIpv6.addSubnet('2000::', 3, 'ipv6');

const nonPublicIpv6 = new net.BlockList();
[
    ['2001::', 23],
    ['2001:db8::', 32],
    ['2002::', 16],
].forEach(([address, prefix]) => nonPublicIpv6.addSubnet(address, prefix, 'ipv6'));

function isPublicAddress(address, family = net.isIP(address)) {
    if (family === 4) {
        return !nonPublicIpv4.check(address, 'ipv4');
    }

    return family === 6
        && globalIpv6.check(address, 'ipv6')
        && !nonPublicIpv6.check(address, 'ipv6');
}

async function lookupHost(hostname) {
    return dns.lookup(hostname, { all: true, verbatim: true });
}

function isAllowedLocalUrl(rawUrl) {
    if (process.env.A11YENGINE_CRAWLER_ENVIRONMENT !== 'local' || !process.env.A11YENGINE_CRAWLER_LOCAL_ORIGIN) {
        return false;
    }

    const url = new URL(rawUrl);
    const origin = new URL(process.env.A11YENGINE_CRAWLER_LOCAL_ORIGIN);
    if (!['http:', 'https:'].includes(origin.protocol) || !origin.hostname.endsWith('.local')
        || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
        throw new Error('The configured local crawler origin must be an HTTP(S) .local origin without a path or credentials.');
    }

    return url.origin === origin.origin;
}

async function resolvePublicUrl(rawUrl, lookup = lookupHost) {
    let url;
    try {
        url = new URL(rawUrl);
    } catch {
        throw new Error('URL is invalid.');
    }

    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
        throw new Error('URL scheme or credentials are not allowed.');
    }

    const hostname = url.hostname.replace(/^\[|\]$/g, '');
    const literalFamily = net.isIP(hostname);
    const addresses = literalFamily
        ? [{ address: hostname, family: literalFamily }]
        : await lookup(hostname);

    const localUrl = isAllowedLocalUrl(url);
    const localLoopback = localUrl && addresses.every(({ address, family }) =>
        (family === 4 && address === '127.0.0.1') || (family === 6 && address === '::1'));

    if (!addresses.length || (localUrl && !localLoopback)
        || (!localLoopback && addresses.some(({ address, family }) => !isPublicAddress(address, family)))) {
        throw new Error('URL resolves to a private, reserved, or invalid address.');
    }

    const selected = addresses.find(({ family }) => family === 4) ?? addresses[0];

    return {
        hostname,
        address: selected.address,
        family: selected.family,
        literal: literalFamily !== 0,
    };
}

function pinnedLookup(resolution) {
    return (hostname, options, callback) => {
        if (hostname.toLowerCase() !== resolution.hostname.toLowerCase()) {
            callback(new Error('Unexpected DNS lookup host.'));
            return;
        }

        const answer = { address: resolution.address, family: resolution.family };
        if (options && options.all) {
            callback(null, [answer]);
            return;
        }

        callback(null, answer.address, answer.family);
    };
}

async function guardPublicNetwork(context, allowedHostname, lookup = lookupHost) {
    const localOrigin = process.env.A11YENGINE_CRAWLER_LOCAL_ORIGIN;
    const localScan = localOrigin && isAllowedLocalUrl(localOrigin)
        && new URL(localOrigin).hostname.toLowerCase() === allowedHostname.toLowerCase();
    const handleRoute = async (route) => {
        const rawUrl = route.request().url();
        if (/^(?:about:|blob:|data:)/i.test(rawUrl)) {
            await route.fallback();
            return;
        }

        try {
            if (localScan && !isAllowedLocalUrl(rawUrl)) {
                throw new Error('Local development requests must stay on the approved origin.');
            }
            const hostname = new URL(rawUrl).hostname.replace(/^\[|\]$/g, '');
            if (hostname.toLowerCase() !== allowedHostname.toLowerCase() && !net.isIP(hostname)) {
                throw new Error('Cross-host requests are not allowed.');
            }

            await resolvePublicUrl(rawUrl, lookup);
            await route.fallback();
        } catch {
            await route.abort('blockedbyclient');
        }
    };

    await context.route('**/*', handleRoute);

    return {
        async dispose() {
            await context.unroute('**/*', handleRoute);
        },
    };
}

module.exports = {
    guardPublicNetwork,
    isAllowedLocalUrl,
    isPublicAddress,
    pinnedLookup,
    resolvePublicUrl,
};
