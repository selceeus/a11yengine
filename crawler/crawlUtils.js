'use strict';

const http = require('http');
const https = require('https');
const { isAllowedLocalUrl, pinnedLookup, resolvePublicUrl } = require('./urlSafety');

const MAX_SITEMAP_DOCUMENTS = 20;
const MAX_SITEMAP_BYTES = 50 * 1024 * 1024;
const SITEMAP_DISCOVERY_TIMEOUT_MS = 15000;

/**
 * Fetch the robots.txt for a base URL. Returns the raw text or an empty
 * string if the file is missing / unreachable.
 *
 * @param {string} baseUrl
 * @returns {Promise<string>}
 */
async function fetchRobotsTxt(baseUrl) {
    try {
        const { protocol, hostname, port } = new URL(baseUrl);
        const robotsUrl = `${protocol}//${hostname}${port ? ':' + port : ''}/robots.txt`;
        const resolution = await resolvePublicUrl(robotsUrl);
        const lib = protocol === 'https:' ? https : http;

        return await new Promise((resolve) => {
            const req = lib.get(robotsUrl, {
                timeout: 5000,
                lookup: pinnedLookup(resolution),
                ...(isAllowedLocalUrl(robotsUrl) ? { rejectUnauthorized: false } : {}),
            }, (res) => {
                if (res.statusCode !== 200) {
                    res.resume();
                    resolve('');
                    return;
                }

                let body = '';
                res.on('data', (chunk) => (body += chunk));
                res.on('end', () => resolve(body));
            });

            req.on('error', () => resolve(''));
            req.on('timeout', () => {
                req.destroy();
                resolve('');
            });
        });
    } catch {
        return '';
    }
}

function sitemapDocumentUrl(baseUrl, rawUrl) {
    try {
        const url = new URL(rawUrl, baseUrl);
        const base = new URL(baseUrl);

        if (
            !['http:', 'https:'].includes(url.protocol) ||
            url.origin !== base.origin ||
            url.username ||
            url.password
        ) {
            return null;
        }

        url.hash = '';
        return normaliseUrl(url.toString());
    } catch {
        return null;
    }
}

function sitemapPageUrl(baseUrl, sitemapUrl, rawUrl) {
    try {
        const url = new URL(rawUrl, sitemapUrl);

        if (
            !['http:', 'https:'].includes(url.protocol) ||
            !isSameDomain(baseUrl, url.toString()) ||
            url.username ||
            url.password ||
            /\.pdf$/i.test(url.pathname)
        ) {
            return null;
        }

        url.hash = '';
        return normaliseUrl(url.toString());
    } catch {
        return null;
    }
}

function parseSitemapXml(xml) {
    const root = xml.match(/<\s*(?:[\w.-]+:)?(sitemapindex|urlset)\b/i);
    if (!root) {
        return { type: null, locations: [] };
    }

    const locations = Array.from(
        xml.matchAll(/<\s*(?:[\w.-]+:)?loc\b[^>]*>([\s\S]*?)<\s*\/\s*(?:[\w.-]+:)?loc\s*>/gi),
        (match) => match[1].trim().replace(
            /&(amp|lt|gt|quot|apos);/g,
            (entity) => ({
                '&amp;': '&',
                '&lt;': '<',
                '&gt;': '>',
                '&quot;': '"',
                '&apos;': "'",
            })[entity],
        ),
    ).filter(Boolean);

    return { type: root[1].toLowerCase(), locations };
}

async function readSitemapBody(response) {
    const contentLength = Number(response.headers?.get?.('content-length') ?? response.headers?.['content-length']);
    if (Number.isFinite(contentLength) && contentLength > MAX_SITEMAP_BYTES) {
        throw new Error('Sitemap exceeds the size limit.');
    }

    const bodyStream = response.body ?? response;
    if (!bodyStream?.getReader && !bodyStream?.[Symbol.asyncIterator]) {
        const body = await response.text();
        if (Buffer.byteLength(body, 'utf8') > MAX_SITEMAP_BYTES) {
            throw new Error('Sitemap exceeds the size limit.');
        }
        return body;
    }

    const chunks = [];
    let byteLength = 0;

    if (bodyStream.getReader) {
        const reader = bodyStream.getReader();
        while (true) {
            const { done, value } = await reader.read();
            if (done) {
                break;
            }

            byteLength += value.byteLength;
            if (byteLength > MAX_SITEMAP_BYTES) {
                await reader.cancel();
                throw new Error('Sitemap exceeds the size limit.');
            }
            chunks.push(Buffer.from(value));
        }
    } else {
        for await (const chunk of bodyStream) {
            const buffer = Buffer.from(chunk);
            byteLength += buffer.byteLength;
            if (byteLength > MAX_SITEMAP_BYTES) {
                bodyStream.destroy?.();
                throw new Error('Sitemap exceeds the size limit.');
            }
            chunks.push(buffer);
        }
    }

    return Buffer.concat(chunks).toString('utf8');
}

async function fetchSitemapResponse(url, { timeoutMs = 8000 } = {}) {
    const resolution = await resolvePublicUrl(url);
    const parsedUrl = new URL(url);
    const lib = parsedUrl.protocol === 'https:' ? https : http;

    return new Promise((resolve, reject) => {
        const request = lib.get(url, {
            timeout: timeoutMs,
            lookup: pinnedLookup(resolution),
            ...(isAllowedLocalUrl(url) ? { rejectUnauthorized: false } : {}),
        }, resolve);

        request.on('timeout', () => request.destroy(new Error('Sitemap request timed out.')));
        request.on('error', reject);
    });
}

/**
 * Discover same-host page URLs from robots.txt sitemap directives and sitemap.xml.
 *
 * @param {string} baseUrl
 * @param {string} robotsTxt
 * @param {number} maxUrls
 * @param {(url: string) => boolean} [shouldIncludeUrl]
 * @returns {Promise<{urls: string[], errors: string[]}>}
 */
async function discoverSitemapUrls(baseUrl, robotsTxt, maxUrls, shouldIncludeUrl = () => true, fetcher = fetchSitemapResponse) {
    if (maxUrls <= 0) {
        return { urls: [], errors: [] };
    }

    const fallbackUrl = sitemapDocumentUrl(baseUrl, '/sitemap.xml');
    if (!fallbackUrl) {
        return { urls: [], errors: ['Could not determine a same-origin sitemap URL.'] };
    }

    const sitemapQueue = [];
    const queuedSitemaps = new Set();
    const sitemapBaseUrl = new URL('/', baseUrl).toString();
    for (const line of robotsTxt.split(/\r?\n/)) {
        const directive = line.match(/^\s*sitemap\s*:\s*(.*?)\s*$/i);
        if (directive?.[1]) {
            const sitemapUrl = sitemapDocumentUrl(sitemapBaseUrl, directive[1]);
            if (
                sitemapUrl &&
                !queuedSitemaps.has(sitemapUrl) &&
                sitemapQueue.length < MAX_SITEMAP_DOCUMENTS - 1
            ) {
                sitemapQueue.push(sitemapUrl);
                queuedSitemaps.add(sitemapUrl);
            }
        }
    }
    if (!queuedSitemaps.has(fallbackUrl)) {
        sitemapQueue.push(fallbackUrl);
        queuedSitemaps.add(fallbackUrl);
    }
    const visitedSitemaps = new Set();
    const discoveredUrls = new Set();
    const errors = [];
    const deadline = Date.now() + SITEMAP_DISCOVERY_TIMEOUT_MS;
    let documentsFetched = 0;

    while (
        sitemapQueue.length > 0 &&
        discoveredUrls.size < maxUrls &&
        documentsFetched < MAX_SITEMAP_DOCUMENTS &&
        Date.now() < deadline
    ) {
        const sitemapUrl = sitemapQueue.shift();
        if (visitedSitemaps.has(sitemapUrl)) {
            continue;
        }
        visitedSitemaps.add(sitemapUrl);
        documentsFetched++;

        try {
            const response = await fetcher(sitemapUrl, {
                redirect: 'manual',
                timeoutMs: Math.max(1, Math.min(8000, deadline - Date.now())),
            });
            const statusCode = response.statusCode ?? (response.ok ? 200 : 500);
            if (statusCode < 200 || statusCode >= 300) {
                response.resume?.();
                continue;
            }

            const { type, locations } = parseSitemapXml(await readSitemapBody(response));
            if (type === 'sitemapindex') {
                for (const location of locations) {
                    const childSitemap = sitemapDocumentUrl(sitemapUrl, location);
                    if (
                        childSitemap &&
                        !queuedSitemaps.has(childSitemap) &&
                        !visitedSitemaps.has(childSitemap) &&
                        documentsFetched + sitemapQueue.length < MAX_SITEMAP_DOCUMENTS
                    ) {
                        sitemapQueue.push(childSitemap);
                        queuedSitemaps.add(childSitemap);
                    }
                }
            } else if (type === 'urlset') {
                for (const location of locations) {
                    const pageUrl = sitemapPageUrl(baseUrl, sitemapUrl, location);
                    if (pageUrl && shouldIncludeUrl(pageUrl)) {
                        discoveredUrls.add(pageUrl);
                    }
                    if (discoveredUrls.size >= maxUrls) {
                        break;
                    }
                }
            }
        } catch (error) {
            errors.push(
                `${sitemapUrl}: ${error instanceof Error ? error.message : String(error)}`,
            );
        }
    }

    if (sitemapQueue.length > 0 && Date.now() >= deadline) {
        errors.push('Sitemap discovery reached its time limit.');
    }

    return { urls: Array.from(discoveredUrls).slice(0, maxUrls), errors };
}

/**
 * Parse a robots.txt string and return whether the given URL path is
 * allowed for * (wildcard) user-agent crawlers.
 *
 * Rules are evaluated in order; the most specific matching rule wins.
 * An empty robots.txt (or parse error) allows everything.
 *
 * @param {string} robotsTxt
 * @param {string} url
 * @returns {boolean}
 */
function isAllowedByRobots(robotsTxt, url) {
    if (!robotsTxt) {
        return true;
    }

    let path;
    try {
        path = new URL(url).pathname;
    } catch {
        return true;
    }

    const lines = robotsTxt.split(/\r?\n/);
    let inScope = false;
    let bestMatch = { length: -1, allowed: true };

    for (const raw of lines) {
        const line = raw.trim();

        if (line.startsWith('#') || line === '') {
            continue;
        }

        const [field, ...rest] = line.split(':');
        const value = rest.join(':').trim();

        if (field.toLowerCase() === 'user-agent') {
            inScope = value === '*';
            continue;
        }

        if (!inScope) {
            continue;
        }

        if (field.toLowerCase() === 'disallow' || field.toLowerCase() === 'allow') {
            if (!value) {
                continue; // Empty Disallow/Allow is a no-op per the spec
            }

            if (path.startsWith(value)) {
                if (value.length > bestMatch.length) {
                    bestMatch = {
                        length: value.length,
                        allowed: field.toLowerCase() === 'allow',
                    };
                }
            }
        }
    }

    return bestMatch.allowed;
}

/**
 * Normalise a URL string — strips fragment and trailing slash so that
 * functionally identical URLs are treated as the same page.
 *
 * @param {string} rawUrl
 * @returns {string}
 */
function normaliseUrl(rawUrl) {
    try {
        const url = new URL(rawUrl);
        url.hash = '';

        if (url.pathname !== '/' && url.pathname.endsWith('/')) {
            url.pathname = url.pathname.slice(0, -1);
        }

        return url.toString();
    } catch {
        return rawUrl;
    }
}

/**
 * Returns true when `candidateUrl` shares the same hostname as `baseUrl`.
 *
 * @param {string} baseUrl
 * @param {string} candidateUrl
 * @returns {boolean}
 */
function isSameDomain(baseUrl, candidateUrl) {
    try {
        return new URL(candidateUrl).hostname === new URL(baseUrl).hostname;
    } catch {
        return false;
    }
}

/**
 * Extract all unique, same-domain, http(s) href values from a Playwright page.
 *
 * @param {import('playwright').Page} page
 * @param {string} baseUrl
 * @returns {Promise<string[]>}
 */
async function extractLinks(page, baseUrl) {
    const hrefs = await page.$$eval('a[href]', (anchors) =>
        anchors.map((a) => a.href)
    );

    const seen = new Set();
    const links = [];

    for (const href of hrefs) {
        const normalised = normaliseUrl(href);

        if (
            !seen.has(normalised) &&
            isSameDomain(baseUrl, normalised) &&
            /^https?:\/\//i.test(normalised)
        ) {
            seen.add(normalised);
            links.push(normalised);
        }
    }

    return links;
}

/**
 * Extract all unique, same-domain PDF hrefs from a Playwright page.
 *
 * @param {import('playwright').Page} page
 * @param {string} baseUrl
 * @returns {Promise<string[]>}
 */
async function extractPdfLinks(page, baseUrl) {
    const hrefs = await page.$$eval('a[href]', (anchors) =>
        anchors.map((a) => a.href)
    );

    const seen = new Set();
    const links = [];

    for (const href of hrefs) {
        const normalised = normaliseUrl(href);

        if (
            !seen.has(normalised) &&
            isSameDomain(baseUrl, normalised) &&
            /^https?:\/\//i.test(normalised) &&
            /\.pdf(\?.*)?$/i.test(normalised)
        ) {
            seen.add(normalised);
            links.push(normalised);
        }
    }

    return links;
}

module.exports = {
    normaliseUrl,
    isSameDomain,
    extractLinks,
    extractPdfLinks,
    fetchRobotsTxt,
    isAllowedByRobots,
    discoverSitemapUrls,
};
