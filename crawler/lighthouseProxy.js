'use strict';

const http = require('node:http');
const net = require('node:net');
const { isAllowedLocalUrl, resolvePublicUrl } = require('./urlSafety');

function createProxy(resolve = resolvePublicUrl, allowedOrigin = null) {
    const server = http.createServer(async (request, response) => {
        let target;
        let resolution;
        try {
            target = new URL(request.url);
            if (target.protocol !== 'http:' || (allowedOrigin && target.origin !== allowedOrigin)) {
                throw new Error('Forbidden destination');
            }
            resolution = await resolve(target.href);
        } catch {
            response.writeHead(403).end();
            return;
        }

        const headers = { ...request.headers, host: target.host };
        delete headers['proxy-authorization'];
        delete headers['proxy-connection'];
        const upstream = http.request({
            host: resolution.address,
            family: resolution.family,
            port: target.port || 80,
            method: request.method,
            path: target.pathname + target.search,
            headers,
            agent: false,
        }, (upstreamResponse) => {
            response.writeHead(upstreamResponse.statusCode, upstreamResponse.headers);
            upstreamResponse.on('error', () => response.destroy());
            upstreamResponse.pipe(response);
        });
        upstream.on('error', () => response.destroy());
        request.on('error', () => upstream.destroy());
        response.on('close', () => upstream.destroy());
        request.pipe(upstream);
    });

    server.on('connect', async (request, client, head) => {
        const authority = /^(\[[^\]]+\]|[^:/?#@\s]+):([0-9]{1,5})$/.exec(request.url);
        const port = authority ? Number(authority[2]) : 0;
        if (!authority || port < 1 || port > 65535) {
            client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
            return;
        }

        let resolution;
        try {
            const target = new URL(`https://${request.url}`);
            if (allowedOrigin && target.origin !== allowedOrigin) {
                throw new Error('Forbidden destination');
            }
            resolution = await resolve(target.href);
        } catch {
            client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
            return;
        }

        const upstream = net.connect({ host: resolution.address, family: resolution.family, port });
        upstream.on('connect', () => {
            client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
            if (head.length) {
                upstream.write(head);
            }
            client.pipe(upstream);
            upstream.pipe(client);
        });
        upstream.on('error', () => client.destroy());
        client.on('error', () => upstream.destroy());
        client.on('close', () => upstream.destroy());
        upstream.on('close', () => client.destroy());
    });

    return server;
}

async function main() {
    await resolvePublicUrl(process.argv[2]);
    const timeout = Number(process.argv[3]);
    if (!Number.isInteger(timeout) || timeout < 1) {
        throw new Error('Invalid proxy timeout.');
    }

    const server = createProxy(resolvePublicUrl, isAllowedLocalUrl(process.argv[2]) ? new URL(process.argv[2]).origin : null);
    server.on('error', (error) => {
        process.stderr.write(`Lighthouse network proxy failed: ${error.message}\n`);
        process.exit(1);
    });
    server.listen(0, '127.0.0.1', () => {
        process.stdout.write(`${server.address().port}\n`);
    });
    setTimeout(() => process.exit(1), (timeout + 10) * 1000).unref();
}

if (require.main === module) {
    main().catch((error) => {
        process.stderr.write(`Lighthouse network proxy failed: ${error.message}\n`);
        process.exit(1);
    });
}

module.exports = { createProxy };
