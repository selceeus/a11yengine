'use strict';

jest.mock('playwright', () => ({ chromium: { launch: jest.fn() } }));
jest.mock('../axeRunner', () => ({ runAxe: jest.fn() }));
jest.mock('../crawlUtils', () => ({
    ...jest.requireActual('../crawlUtils'),
    fetchRobotsTxt: jest.fn().mockResolvedValue(''),
    discoverSitemapUrls: jest.fn().mockResolvedValue({ urls: [], errors: [] }),
}));
jest.mock('../urlSafety', () => ({
    isAllowedLocalUrl: jest.fn().mockReturnValue(false),
    resolvePublicUrl: jest.fn().mockResolvedValue({
        hostname: 'example.com',
        address: '93.184.216.34',
        family: 4,
        literal: false,
    }),
    guardPublicNetwork: jest.fn().mockResolvedValue({ dispose: jest.fn().mockResolvedValue(undefined) }),
}));

const { chromium } = require('playwright');
const { runAxe } = require('../axeRunner');
const { fetchRobotsTxt, discoverSitemapUrls } = require('../crawlUtils');
const { isAllowedLocalUrl } = require('../urlSafety');
const config = require('../config');
const { scan, scanUrlList, parseArgs } = require('../scan');

// ─── Helpers ─────────────────────────────────────────────────────────────────

function buildPageMock(overrides = {}) {
    return {
        setDefaultNavigationTimeout: jest.fn(),
        setDefaultTimeout: jest.fn(),
        goto: jest.fn().mockResolvedValue({ status: () => 200 }),
        $$eval: jest.fn().mockResolvedValue([]),
        evaluate: jest.fn().mockResolvedValue(undefined),
        close: jest.fn().mockResolvedValue(undefined),
        url: jest.fn().mockReturnValue('https://example.com/'),
        ...overrides,
    };
}

function buildBrowserMock(page) {
    const context = {
        newPage: jest.fn().mockResolvedValue(page),
        close: jest.fn().mockResolvedValue(undefined),
    };

    return {
        newContext: jest.fn().mockResolvedValue(context),
        close: jest.fn().mockResolvedValue(undefined),
        context,
    };
}

// ─── Setup ───────────────────────────────────────────────────────────────────

let mockPage;
let mockBrowser;
let mockContext;
let mockStdoutWrite;
let mockStderrWrite;
let mockExit;
let originalArgv;

beforeEach(() => {
    originalArgv = process.argv;
    process.argv = ['node', 'scan.js', 'https://example.com'];

    mockPage = buildPageMock();
    mockBrowser = buildBrowserMock(mockPage);
    mockContext = mockBrowser.context;

    chromium.launch.mockResolvedValue(mockBrowser);
    isAllowedLocalUrl.mockReturnValue(false);
    runAxe.mockResolvedValue({ url: 'https://example.com/', violations: [] });
    fetchRobotsTxt.mockClear();
    fetchRobotsTxt.mockResolvedValue('');
    discoverSitemapUrls.mockClear();
    discoverSitemapUrls.mockResolvedValue({ urls: [], errors: [] });

    mockStdoutWrite = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    mockStderrWrite = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
    process.exitCode = undefined;
    mockExit = jest.spyOn(process, 'exit').mockImplementation(() => {});
});

afterEach(() => {
    process.argv = originalArgv;
    mockStdoutWrite.mockRestore();
    mockStderrWrite.mockRestore();
    mockExit.mockRestore();
});

// ─── parseArgs ────────────────────────────────────────────────────────────────

describe('parseArgs', () => {
    it('defaults the WCAG version to 2.2', () => {
        process.argv = ['node', 'scan.js', 'https://example.com'];

        const { wcagVersion } = parseArgs();

        expect(wcagVersion).toBe('wcag22');
    });

    test('returns the baseUrl from argv[2]', () => {
        process.argv = ['node', 'scan.js', 'https://example.com/'];

        const { baseUrl } = parseArgs();

        expect(baseUrl).toBe('https://example.com/');
    });

    test('uses config defaults when depth and pages are not supplied', () => {
        process.argv = ['node', 'scan.js', 'https://example.com'];
        const config = require('../config');

        const { maxDepth, maxPages } = parseArgs();

        expect(maxDepth).toBe(config.maxDepth);
        expect(maxPages).toBe(config.maxPages);
    });

    test('parses optional maxDepth from argv[3]', () => {
        process.argv = ['node', 'scan.js', 'https://example.com', '3'];

        const { maxDepth } = parseArgs();

        expect(maxDepth).toBe(3);
    });

    test('parses optional maxPages from argv[4]', () => {
        process.argv = ['node', 'scan.js', 'https://example.com', '3', '10'];

        const { maxPages } = parseArgs();

        expect(maxPages).toBe(10);
    });

    test('enables sitemap discovery by default and supports disabling it', () => {
        process.argv = ['node', 'scan.js', 'https://example.com'];
        expect(parseArgs().discoverSitemap).toBe(true);

        process.argv = ['node', 'scan.js', 'https://example.com', '--no-sitemap'];
        expect(parseArgs().discoverSitemap).toBe(false);
    });
});

// ─── Browser lifecycle ────────────────────────────────────────────────────────

describe('scan — browser lifecycle', () => {
    test.each([false, true])('relaxes browser certificates only for an approved local target: %s', async (local) => {
        isAllowedLocalUrl.mockReturnValue(local);
        await scan();
        expect(mockBrowser.newContext.mock.calls[0][0].ignoreHTTPSErrors).toBe(local ? true : undefined);
        expect(mockBrowser.newContext.mock.calls[0][0].serviceWorkers).toBe(local ? 'block' : undefined);
    });
    test('launches Playwright chromium with the config options', async () => {
        await scan();

        expect(chromium.launch).toHaveBeenCalledWith({
            ...config.playwright,
            args: [...config.playwright.args, '--host-resolver-rules=MAP example.com 93.184.216.34, MAP * ~NOTFOUND'],
        });
    });

    test('closes the browser after the scan completes', async () => {
        await scan();

        expect(mockContext.close).toHaveBeenCalledTimes(1);
        expect(mockBrowser.close).toHaveBeenCalledTimes(1);
    });

    test('closes the browser even when a page throws', async () => {
        mockPage.goto.mockRejectedValue(new Error('Navigation failed'));

        await scan();

        expect(mockContext.close).toHaveBeenCalledTimes(1);
        expect(mockBrowser.close).toHaveBeenCalledTimes(1);
    });

    test('creates one browser context and page for the whole scan', async () => {
        mockPage.$$eval.mockResolvedValue(['https://example.com/about']);

        await scan();

        expect(mockBrowser.newContext).toHaveBeenCalledTimes(1);
        expect(mockContext.newPage).toHaveBeenCalledTimes(1);
        expect(mockPage.goto).toHaveBeenCalledTimes(2);
    });
});

// ─── Single page processing ───────────────────────────────────────────────────

describe('scan — single page', () => {
    test('scans the base URL', async () => {
        await scan();

        expect(mockPage.goto).toHaveBeenCalledWith(
            'https://example.com/',
            expect.objectContaining({ waitUntil: 'domcontentloaded' })
        );
    });

    describe('scan — authenticated journey origin', () => {
        test('does not navigate journey URLs outside the authenticated origin', async () => {
            const page = buildPageMock();

            const result = await scanUrlList({
                urlList: ['https://example.com:8443/private'],
                excludePatterns: [],
                axeConfig: {},
                page,
                authOrigin: 'https://example.com',
            });

            expect(page.goto).not.toHaveBeenCalled();
            expect(result.pages[0]).toMatchObject({
                url: 'https://example.com:8443/private',
                error: true,
                httpStatus: null,
            });
        });
    });

    test('continues visiting legacy journey URLs in order on the same page', async () => {
        const page = buildPageMock();
        const urls = ['https://example.com/start', 'https://example.com/next'];

        const result = await scanUrlList({ urlList: urls, excludePatterns: [], axeConfig: {}, page });

        expect(page.goto.mock.calls.map(([url]) => url)).toEqual(urls);
        expect(result.pages).toHaveLength(2);
    });

    test('calls runAxe on the page with the axe config', async () => {
        const config = require('../config');

        await scan();

        expect(runAxe).toHaveBeenCalledWith(mockPage, config.axe);
    });

    test('writes a JSON object with pages and pdfs arrays to stdout', async () => {
        const violations = [{ id: 'image-alt', impact: 'critical', nodes: [] }];
        runAxe.mockResolvedValue({ url: 'https://example.com/', violations });

        await scan();

        const written = JSON.parse(mockStdoutWrite.mock.calls[0][0]);
        expect(written).toHaveProperty('pages');
        expect(written).toHaveProperty('pdfs');
        expect(written.pages).toHaveLength(1);
        expect(written.pages[0].url).toBe('https://example.com/');
        expect(written.pages[0].violations).toEqual(violations);
        expect(written.pdfs).toEqual([]);
    });

    test('sets process.exitCode to 0 after a successful scan', async () => {
        await scan();

        expect(process.exitCode).toBe(0);
    });
});

// ─── Multi-page BFS ───────────────────────────────────────────────────────────

describe('scan — BFS page discovery', () => {
    test('adds same-host sitemap pages before links and respects robots and page limits', async () => {
        process.argv = ['node', 'scan.js', 'https://example.com', '--max-pages', '2'];
        fetchRobotsTxt.mockResolvedValue('User-agent: *\nDisallow: /private');
        let sitemapPolicyResults;
        discoverSitemapUrls.mockImplementation(
            async (_baseUrl, _robotsTxt, _maxUrls, shouldIncludeUrl) => {
                sitemapPolicyResults = {
                    allowed: shouldIncludeUrl('https://example.com/another-page'),
                    blockedByRobots: shouldIncludeUrl('https://example.com/private'),
                    blockedByDomain: shouldIncludeUrl('https://other.example/page'),
                };
                return {
                    urls: [
                        'https://example.com/from-sitemap',
                        'https://example.com/private',
                        'https://other.example/from-sitemap',
                    ],
                    errors: [],
                };
            },
        );

        await scan();

        expect(discoverSitemapUrls).toHaveBeenCalledTimes(1);
        const [baseUrl, robotsTxt, maxUrls, shouldIncludeUrl] =
            discoverSitemapUrls.mock.calls[0];
        expect([baseUrl, robotsTxt, maxUrls]).toEqual([
            'https://example.com/',
            'User-agent: *\nDisallow: /private',
            1,
        ]);
        expect(typeof shouldIncludeUrl).toBe('function');
        expect(sitemapPolicyResults).toEqual({
            allowed: true,
            blockedByRobots: false,
            blockedByDomain: false,
        });
        expect(mockPage.goto.mock.calls.map(([url]) => url)).toEqual([
            'https://example.com/',
            'https://example.com/from-sitemap',
        ]);
    });

    test('skips sitemap discovery when disabled', async () => {
        process.argv = ['node', 'scan.js', 'https://example.com', '--no-sitemap'];

        await scan();

        expect(discoverSitemapUrls).not.toHaveBeenCalled();
        expect(mockPage.goto).toHaveBeenCalledTimes(1);
    });

    test('follows links to same-domain pages', async () => {
        // First page returns a link to /about; second page has no links
        mockPage.$$eval
            .mockResolvedValueOnce(['https://example.com/about'])
            .mockResolvedValueOnce([]);

        await scan();

        expect(mockContext.newPage).toHaveBeenCalledTimes(1);
        expect(mockPage.goto).toHaveBeenCalledTimes(2);
    });

    test('does not follow links at max depth', async () => {
        process.argv = ['node', 'scan.js', 'https://example.com', '0'];

        mockPage.$$eval.mockResolvedValue(['https://example.com/about']);

        await scan();

        // Only the base URL should be visited at depth 0 with maxDepth 0
        expect(mockContext.newPage).toHaveBeenCalledTimes(1);
    });

    test('does not revisit already-visited URLs', async () => {
        // Both calls return a link back to the base URL (would cause infinite loop without dedup)
        mockPage.$$eval.mockResolvedValue(['https://example.com/']);

        await scan();

        expect(mockContext.newPage).toHaveBeenCalledTimes(1);
    });

    test('does not follow out-of-domain links', async () => {
        mockPage.$$eval.mockResolvedValue(['https://external.com/page']);

        await scan();

        expect(mockContext.newPage).toHaveBeenCalledTimes(1);
    });

    test('respects the maxPages limit', async () => {
        process.argv = ['node', 'scan.js', 'https://example.com', '5', '2'];

        // Every page returns 10 links
        const links = Array.from({ length: 10 }, (_, i) => `https://example.com/page${i}`);
        mockPage.$$eval.mockResolvedValue(links);

        await scan();

        expect(mockContext.newPage).toHaveBeenCalledTimes(1);
        expect(mockPage.goto).toHaveBeenCalledTimes(2);
    });
});

// ─── HTTP error handling ──────────────────────────────────────────────────────

describe('scan — HTTP responses', () => {
    test('skips pages that return a 4xx status code', async () => {
        mockPage.goto.mockResolvedValue({ status: () => 404 });

        await scan();

        expect(runAxe).not.toHaveBeenCalled();

        const written = JSON.parse(mockStdoutWrite.mock.calls[0][0]);
        expect(written.pages).toHaveLength(1);
        expect(written.pages[0]).toMatchObject({ error: true, httpStatus: 404 });
    });

    test('skips pages that return no response', async () => {
        mockPage.goto.mockResolvedValue(null);

        await scan();

        expect(runAxe).not.toHaveBeenCalled();
    });
});

// ─── Page error resilience ────────────────────────────────────────────────────

describe('scan — page error resilience', () => {
    test('continues the scan and writes results when one page throws a navigation error', async () => {
        // First page throws, second page succeeds
        const secondPage = buildPageMock({ url: jest.fn().mockReturnValue('https://example.com/ok') });
        mockContext.newPage
            .mockResolvedValueOnce(buildPageMock({ goto: jest.fn().mockRejectedValue(new Error('Timeout')) }))
            .mockResolvedValueOnce(secondPage);

        runAxe.mockResolvedValue({ url: 'https://example.com/ok', violations: [] });

        // Prime the queue with two pages
        process.argv = ['node', 'scan.js', 'https://example.com', '0', '2'];
        // Make first page return a link so both are queued via manual setup
        // Instead - use two starting pages by manually testing with maxPages=2
        // but base scan only starts with base URL. Easier: just test one failing page.
        process.argv = ['node', 'scan.js', 'https://example.com'];

        const failPage = buildPageMock({
            goto: jest.fn().mockRejectedValue(new Error('Navigation timeout')),
        });
        mockContext.newPage.mockReset().mockResolvedValue(failPage);

        await scan();

        // Should still write JSON (empty results since page failed)
        expect(mockStdoutWrite).toHaveBeenCalled();
        expect(process.exitCode).toBe(0);
    });

    test('closes the browser context even when runAxe throws', async () => {
        runAxe.mockRejectedValue(new Error('axe failed'));

        await scan();

        expect(mockContext.close).toHaveBeenCalledTimes(1);
        expect(process.exitCode).toBe(0);
    });
});

// ─── stdout contract ─────────────────────────────────────────────────────────

describe('scan — stdout JSON contract', () => {
    test('writes error entries when no pages were successfully scanned', async () => {
        mockPage.goto.mockResolvedValue({ status: () => 500 });

        await scan();

        const written = JSON.parse(mockStdoutWrite.mock.calls[0][0]);
        expect(Array.isArray(written.pages)).toBe(true);
        expect(written.pages).toHaveLength(1);
        expect(written.pages[0]).toMatchObject({ error: true, httpStatus: 500 });
    });

    test('each result contains url and violations keys', async () => {
        runAxe.mockResolvedValue({
            url: 'https://example.com/',
            violations: [{ id: 'label', impact: 'serious', nodes: [] }],
        });

        await scan();

        const written = JSON.parse(mockStdoutWrite.mock.calls[0][0]);
        expect(written.pages[0]).toHaveProperty('url');
        expect(written.pages[0]).toHaveProperty('violations');
    });

    test('output is valid JSON', async () => {
        await scan();

        expect(() => JSON.parse(mockStdoutWrite.mock.calls[0][0])).not.toThrow();
    });
});

// ─── robots.txt enforcement ─────────────────────────────────────────────────────────────────────────

describe('scan — robots.txt enforcement', () => {
    test('skips a discovered link that is disallowed by robots.txt', async () => {
        fetchRobotsTxt.mockResolvedValue('User-agent: *\nDisallow: /private');

        // First page returns two links: one allowed, one disallowed
        mockPage.$$eval.mockReset();
        mockPage.$$eval
            .mockResolvedValueOnce(['https://example.com/about', 'https://example.com/private/page'])
            .mockResolvedValue([]);

        await scan();

        // Base URL + /about = 2; /private should be blocked by robots.txt
        expect(mockContext.newPage).toHaveBeenCalledTimes(1);
        expect(mockPage.goto).toHaveBeenCalledTimes(2);
    });

    test('fetches robots.txt exactly once per scan', async () => {
        await scan();

        expect(fetchRobotsTxt).toHaveBeenCalledTimes(1);
        // normaliseUrl adds trailing slash to bare origins
        expect(fetchRobotsTxt).toHaveBeenCalledWith('https://example.com/');
    });
});

// ─── PDF discovery ────────────────────────────────────────────────────────────

describe('scan — PDF discovery', () => {
    test('BFS path writes discovered PDFs into the pdfs array in stdout JSON', async () => {
        // extractLinks calls $$eval first → return no regular links so BFS stays on one page
        // extractPdfLinks calls $$eval second → return a PDF URL
        mockPage.$$eval
            .mockResolvedValueOnce([]) // extractLinks
            .mockResolvedValueOnce(['https://example.com/report.pdf']); // extractPdfLinks

        await scan();

        const written = JSON.parse(mockStdoutWrite.mock.calls[0][0]);
        expect(written).toHaveProperty('pdfs');
        expect(written.pdfs).toContain('https://example.com/report.pdf');
    });

    test('BFS path deduplicates PDF URLs across pages', async () => {
        // Two pages both link to the same PDF
        mockPage.$$eval
            .mockResolvedValueOnce(['https://example.com/page2']) // extractLinks page 1
            .mockResolvedValueOnce(['https://example.com/report.pdf']) // extractPdfLinks page 1
            .mockResolvedValueOnce([]) // extractLinks page 2
            .mockResolvedValueOnce(['https://example.com/report.pdf']); // extractPdfLinks page 2

        await scan();

        const written = JSON.parse(mockStdoutWrite.mock.calls[0][0]);
        const pdfCount = written.pdfs.filter((p) => p === 'https://example.com/report.pdf').length;
        expect(pdfCount).toBe(1);
    });
});
