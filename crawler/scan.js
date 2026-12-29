'use strict';

const { chromium } = require('playwright');
const config = require('./config');
const { normaliseUrl, isSameDomain, extractLinks, extractPdfLinks, fetchRobotsTxt, isAllowedByRobots, discoverSitemapUrls } = require('./crawlUtils');
const { auditPage } = require('./pageAuditor');
const { configureAuth, contextOptionsForAuth, originsMatch, redactData, redactSecrets } = require('./authenticator');
const { executeJourneyAction } = require('./journeyActions');
const { guardJourneyNavigation } = require('./journeyGuard');
const { guardPublicNetwork, isAllowedLocalUrl, resolvePublicUrl } = require('./urlSafety');

let activeAuth = null;
let activeSensitiveValues = [];

function redactMessage(message) {
    return redactSecrets(message, activeAuth, activeSensitiveValues);
}

/**
 * Log to stderr only — stdout is reserved for the JSON payload consumed by
 * Laravel's CrawlerRunner.
 *
 * @param {'info'|'warn'|'error'} level
 * @param {string} message
 */
function log(level, message) {
    const levels = { silent: 0, error: 1, warn: 2, info: 3 };
    if (levels[level] <= levels[config.logLevel]) {
        process.stderr.write(`[${level.toUpperCase()}] ${redactMessage(message)}\n`);
    }
}

/**
 * Parse CLI args:
 *   node scan.js <url> [--max-pages N] [--wcag-version wcag21|wcag22]
 *                      [--include PATTERN]... [--exclude PATTERN]...
 *
 * Legacy positional args (url depth pages) are still accepted for backward
 * compatibility with existing callers that pass them positionally.
 */
function parseArgs() {
    const args = process.argv.slice(2);

    if (!args[0]) {
        process.stderr.write('Usage: node scan.js <url> [--max-pages N] [--wcag-version wcag21|wcag22] [--include PATTERN]... [--exclude PATTERN]...\n');
        process.exit(1);
    }

    const url = args[0];
    let maxPages = config.maxPages;
    let maxDepth = config.maxDepth;
    let discoverSitemap = true;
    let wcagVersion = 'wcag22';
    const includePatterns = [];
    const excludePatterns = [];
    const urlList = [];
    let authStdin = false;
    let journeyStdin = false;

    for (let i = 1; i < args.length; i++) {
        const arg = args[i];
        if (arg === '--max-pages' && args[i + 1]) {
            maxPages = parseInt(args[++i], 10);
        } else if (arg === '--max-depth' && args[i + 1]) {
            maxDepth = parseInt(args[++i], 10);
        } else if (arg === '--no-sitemap') {
            discoverSitemap = false;
        } else if (arg === '--wcag-version' && args[i + 1]) {
            wcagVersion = args[++i];
        } else if (arg === '--include' && args[i + 1]) {
            includePatterns.push(args[++i]);
        } else if (arg === '--exclude' && args[i + 1]) {
            excludePatterns.push(args[++i]);
        } else if (arg === '--urls' && args[i + 1]) {
            urlList.push(args[++i]);
        } else if (arg === '--auth-stdin') {
            authStdin = true;
        } else if (arg === '--journey-stdin') {
            journeyStdin = true;
        } else if (!arg.startsWith('--') && i === 1) {
            // Legacy positional depth
            maxDepth = parseInt(arg, 10);
        } else if (!arg.startsWith('--') && i === 2) {
            // Legacy positional max-pages
            maxPages = parseInt(arg, 10);
        }
    }

    return {
        baseUrl: normaliseUrl(url),
        maxDepth,
        maxPages,
        discoverSitemap,
        wcagVersion,
        includePatterns,
        excludePatterns,
        urlList,
        authStdin,
        journeyStdin,
    };
}

async function readAuthFromStdin() {
    let input = '';
    for await (const chunk of process.stdin) {
        input += chunk;
    }

    try {
        const auth = JSON.parse(input);
        if (!auth || typeof auth !== 'object' || Array.isArray(auth)) {
            throw new Error();
        }
        return auth;
    } catch {
        throw new Error('Authentication profile input is invalid.');
    }
}

/**
 * Returns true if the URL should be crawled given the include/exclude pattern lists.
 * - If includePatterns is non-empty, the URL must match at least one.
 * - If excludePatterns is non-empty, the URL must not match any.
 *
 * @param {string} url
 * @param {string[]} includePatterns
 * @param {string[]} excludePatterns
 * @returns {boolean}
 */
function matchesPatterns(url, includePatterns, excludePatterns) {
    if (includePatterns.length > 0) {
        const lowerUrl = url.toLowerCase();
        const included = includePatterns.some((p) => lowerUrl.includes(p.toLowerCase()));
        if (!included) return false;
    }

    if (excludePatterns.length > 0) {
        const lowerUrl = url.toLowerCase();
        const excluded = excludePatterns.some((p) => lowerUrl.includes(p.toLowerCase()));
        if (excluded) return false;
    }

    return true;
}

/**
 * Scans an explicit ordered list of URLs without crawling.
 * Each URL is visited in sequence; axe runs on each.
 * Returns the same { pages, pdfs: [] } shape as the BFS crawler.
 *
 * @param {{ urlList: string[], excludePatterns: string[], axeConfig: object, page: import('playwright').Page, authOrigin?: string|null }} opts
 * @returns {Promise<{pages: object[], pdfs: string[]}>}
 */
async function scanUrlList({ urlList, excludePatterns, axeConfig, page, authOrigin = null }) {
    const results = [];

    for (let i = 0; i < urlList.length; i++) {
        const normalisedUrl = normaliseUrl(urlList[i]);
        if (authOrigin && !originsMatch(authOrigin, normalisedUrl)) {
            log('warn', `Skipping journey step outside the authenticated origin ${normalisedUrl}`);
            results.push({ url: normalisedUrl, violations: [], error: true, httpStatus: null });
            continue;
        }

        if (!matchesPatterns(normalisedUrl, [], excludePatterns)) {
            log('warn', `Skipping excluded journey step ${normalisedUrl}`);
            results.push({ url: normalisedUrl, violations: [], error: true, httpStatus: null });
            continue;
        }
        log('info', `Scanning journey step [${i + 1}/${urlList.length}] ${normalisedUrl}`);

        if (i > 0 && config.requestDelayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, config.requestDelayMs));
        }

        try {
            const response = await executeJourneyAction(
                page,
                { action: 'visit', url: normalisedUrl },
                config.navigationTimeoutMs,
            );

            if (!response || response.status() >= 400) {
                log('warn', `Recording ${normalisedUrl} as failed — HTTP ${response?.status() ?? 'no response'}`);
                results.push({ url: normalisedUrl, violations: [], error: true, httpStatus: response?.status() ?? null });
                continue;
            }

            const pageResult = await auditPage(page, normalisedUrl, axeConfig, { redactMessage });
            results.push(pageResult);
            log('info', `Found ${pageResult.violations.length} axe, ${pageResult.screenReaderViolations.length} SR, ${pageResult.contentViolations.length} content, ${pageResult.keyboardViolations.length} keyboard, ${pageResult.interactiveViolations.length} interactive issue(s) on ${normalisedUrl}`);
        } catch (pageError) {
            log('error', `Error scanning ${normalisedUrl}: ${pageError.message}`);
        }
    }

    return { pages: results, pdfs: [] };
}

function validateActionJourney(steps, baseUrl, excludePatterns) {
    if (!Array.isArray(steps) || steps.length === 0 || steps[0]?.action !== 'visit') {
        throw new Error('An interactive journey must start with a visit.');
    }

    let hasAuditedStep = false;
    const actions = new Set(['visit', 'click', 'fill', 'select', 'check', 'press', 'submit', 'wait_for']);
    const valueActions = new Set(['fill', 'select', 'press']);
    const keys = new Set();

    for (const step of steps) {
        if (
            !step
            || typeof step !== 'object'
            || Array.isArray(step)
            || typeof step.key !== 'string'
            || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(step.key)
            || keys.has(step.key.toLowerCase())
            || !Number.isSafeInteger(step.position)
            || step.position < 0
            || step.position > 65535
            || typeof step.label !== 'string'
            || step.label.trim() === ''
            || !actions.has(step.action)
            || typeof step.auditAfter !== 'boolean'
            || typeof step.isSensitive !== 'boolean'
            || !Number.isSafeInteger(step.timeoutMs)
            || step.timeoutMs < 1000
            || step.timeoutMs > 60000
        ) {
            throw new Error('Interactive journey configuration is invalid.');
        }

        keys.add(step.key.toLowerCase());
        hasAuditedStep ||= step.auditAfter;

        if (step.action === 'visit') {
            if (
                typeof step.url !== 'string'
                || !originsMatch(baseUrl, step.url)
                || !matchesPatterns(step.url, [], excludePatterns)
            ) {
                throw new Error('Interactive journey visits must use an allowed property URL.');
            }
        } else if (typeof step.selector !== 'string' || step.selector.trim() === '') {
            throw new Error('Interactive journey action configuration is invalid.');
        }

        if (valueActions.has(step.action) && typeof step.value !== 'string') {
            throw new Error('Interactive journey action configuration is invalid.');
        }
        if (
            (step.action === 'select' || step.action === 'press')
            && step.value.trim() === ''
        ) {
            throw new Error('Interactive journey action configuration is invalid.');
        }
        if (step.action === 'check' && step.value != null && !['true', 'false'].includes(step.value)) {
            throw new Error('Interactive journey action configuration is invalid.');
        }
    }

    if (!hasAuditedStep) {
        throw new Error('At least one interactive journey step must be audited.');
    }
}

async function scanActionJourney({ steps, page, guard, baseUrl, excludePatterns, axeConfig, shouldAbort }) {
    validateActionJourney(steps, baseUrl, excludePatterns);
    const results = [];

    for (const [index, step] of steps.entries()) {
        if (shouldAbort()) {
            throw new Error('Interactive journey exceeded its time budget.');
        }

        guard.assertAllowed();

        let response;
        try {
            response = await executeJourneyAction(page, step, step.timeoutMs);
        } catch {
            guard.assertAllowed();
            throw new Error(`Interactive journey step ${index + 1} (${step.action}) failed.`);
        }

        guard.assertAllowed();
        if (shouldAbort()) {
            throw new Error('Interactive journey exceeded its time budget.');
        }
        if (step.action === 'visit' && (!response || response.status() >= 400)) {
            throw new Error(`Interactive journey step ${index + 1} could not load the page.`);
        }
        if (!originsMatch(baseUrl, page.url()) || !matchesPatterns(page.url(), [], excludePatterns)) {
            throw new Error('Interactive journey left the allowed property URL.');
        }

        if (step.auditAfter) {
            let result;
            try {
                result = await auditPage(page, page.url(), axeConfig, {
                    skipInteractive: index < steps.length - 1,
                    redactMessage,
                });
            } catch {
                guard.assertAllowed();
                throw new Error(`Interactive journey audit failed at step ${index + 1}.`);
            }

            guard.assertAllowed();
            if (!originsMatch(baseUrl, page.url()) || !matchesPatterns(page.url(), [], excludePatterns)) {
                throw new Error('Interactive journey left the allowed property URL.');
            }
            if (shouldAbort()) {
                throw new Error('Interactive journey exceeded its time budget.');
            }
            results.push({
                ...result,
                journeyStep: { key: step.key, position: step.position, label: step.label },
            });
        }
    }

    return { pages: results, pdfs: [] };
}

/**
 * Main crawler entry point.
 */
async function scan() {
    const { baseUrl, maxDepth, maxPages, discoverSitemap, wcagVersion, includePatterns, excludePatterns, urlList, authStdin, journeyStdin } = parseArgs();
    if (authStdin && journeyStdin) {
        throw new Error('Crawler input options are invalid.');
    }
    const input = authStdin || journeyStdin ? await readAuthFromStdin() : null;
    activeAuth = journeyStdin ? input.auth ?? null : input;
    const journeySteps = journeyStdin ? input.steps : null;
    activeSensitiveValues = Array.isArray(journeySteps)
        ? journeySteps.filter((step) => step?.isSensitive && typeof step.value === 'string').map((step) => step.value)
        : [];
    if (journeyStdin) {
        validateActionJourney(journeySteps, baseUrl, excludePatterns);
    }

    log('info', `Starting scan: ${baseUrl} (maxDepth=${maxDepth}, maxPages=${maxPages}, wcag=${wcagVersion})`);

    // Self-termination guard for Windows: the PHP Process facade cannot reliably
    // kill Chromium child processes via SIGKILL.  We set our own timer at 85 % of
    // the configured PHP-side timeout so Node exits cleanly and outputs whatever
    // partial results it has before PHP gives up.
    let abortScan = false;
    const selfExitTimer = setTimeout(() => {
        process.stderr.write(`[WARN] Scan reached time budget (${config.scanTimeoutMs}ms) — stopping with partial results\n`);
        abortScan = true;
    }, config.scanTimeoutMs);
    // unref so the timer never prevents Node from exiting on its own.
    selfExitTimer.unref();

    // Keep WCAG 2.2 opt-out when an older standard is explicitly requested.
    const axeConfig = { ...config.axe };
    const tags = config.axe.runOnly.values.filter(
        (tag) => wcagVersion === 'wcag22' || !tag.startsWith('wcag22'),
    );
    axeConfig.runOnly = { type: 'tag', values: tags };

    const baseResolution = await resolvePublicUrl(baseUrl);
    const resolverRules = baseResolution.literal
        ? ['MAP * ~NOTFOUND']
        : [
            `MAP ${baseResolution.hostname} ${baseResolution.family === 6 ? `[${baseResolution.address}]` : baseResolution.address}`,
            'MAP * ~NOTFOUND',
        ];
    const resolverArgs = [`--host-resolver-rules=${resolverRules.join(', ')}`];
    const browser = await chromium.launch({
        ...config.playwright,
        args: [...config.playwright.args, ...resolverArgs],
    });
    let context;
    let networkGuard;

    /** @type {Set<string>} */
    const visited = new Set();

    /** @type {Array<{url: string, depth: number}>} */
    const queue = [{ url: baseUrl, depth: 0 }];

    /** @type {Array<{url: string, violations: object[]}>} */
    const results = [];

    /** @type {Set<string>} Deduplicated set of PDF URLs discovered during the crawl. */
    const discoveredPdfs = new Set();

    try {
        const localScan = isAllowedLocalUrl(baseUrl);
        const contextOptions = {
            ...contextOptionsForAuth(activeAuth, baseUrl),
            ...(localScan ? { ignoreHTTPSErrors: true } : {}),
            ...(journeyStdin || localScan ? { serviceWorkers: 'block' } : {}),
        };
        context = await browser.newContext(contextOptions);
        networkGuard = await guardPublicNetwork(context, baseResolution.hostname);
        const page = await context.newPage();
        page.setDefaultNavigationTimeout(config.navigationTimeoutMs);
        page.setDefaultTimeout(config.pageTimeoutMs);
        const guard = journeyStdin
            ? await guardJourneyNavigation(context, page, baseUrl, excludePatterns)
            : null;
        try {
            await configureAuth(context, page, activeAuth, baseUrl);
        } catch (error) {
            guard?.assertAllowed();
            throw error;
        }
        guard?.assertAllowed();

        if (journeyStdin) {
            const output = await scanActionJourney({
                steps: journeySteps,
                page,
                guard,
                baseUrl,
                excludePatterns,
                axeConfig,
                shouldAbort: () => abortScan,
            });
            process.stdout.write(JSON.stringify(redactData(output, activeAuth, activeSensitiveValues)));
            process.exitCode = 0;
            return;
        }

        if (urlList.length > 0) {
            log('info', `Journey mode: scanning ${urlList.length} URL(s) in order`);
            const output = await scanUrlList({
                urlList,
                excludePatterns,
                axeConfig,
                page,
                authOrigin: activeAuth ? baseUrl : null,
            });
            process.stdout.write(JSON.stringify(redactData(output, activeAuth)));
            process.exitCode = 0;
            return;
        }

        const robotsTxt = await fetchRobotsTxt(baseUrl);
        log('info', robotsTxt ? 'Loaded robots.txt' : 'No robots.txt found — all paths allowed');

        if (discoverSitemap && queue.length < maxPages) {
            const queuedUrls = new Set(queue.map(({ url }) => normaliseUrl(url)));
            const { urls, errors } = await discoverSitemapUrls(
                baseUrl,
                robotsTxt,
                maxPages - queue.length,
                (url) =>
                    !queuedUrls.has(url) &&
                    isSameDomain(baseUrl, url) &&
                    (!activeAuth || originsMatch(baseUrl, url)) &&
                    isAllowedByRobots(robotsTxt, url) &&
                    matchesPatterns(url, includePatterns, excludePatterns),
            );
            for (const error of errors) {
                log('warn', `Sitemap discovery failed: ${error}`);
            }

            for (const sitemapUrl of urls) {
                const normalisedUrl = normaliseUrl(sitemapUrl);
                if (
                    queuedUrls.has(normalisedUrl) ||
                    !isSameDomain(baseUrl, normalisedUrl) ||
                    (activeAuth && !originsMatch(baseUrl, normalisedUrl)) ||
                    !isAllowedByRobots(robotsTxt, normalisedUrl) ||
                    !matchesPatterns(normalisedUrl, includePatterns, excludePatterns)
                ) {
                    continue;
                }
                if (visited.size + queue.length >= maxPages) {
                    break;
                }

                queue.push({ url: normalisedUrl, depth: 0 });
                queuedUrls.add(normalisedUrl);
            }
        }

        while (queue.length > 0 && visited.size < maxPages && !abortScan) {
            const { url, depth } = queue.shift();
            const normalisedUrl = normaliseUrl(url);

            if (visited.has(normalisedUrl)) {
                continue;
            }

            visited.add(normalisedUrl);
            log('info', `Scanning [${visited.size}/${maxPages}] depth=${depth} ${normalisedUrl}`);

            // Rate-limit: wait between requests to avoid hammering the target.
            if (visited.size > 1 && config.requestDelayMs > 0) {
                await new Promise((resolve) => setTimeout(resolve, config.requestDelayMs));
            }

            try {
                const response = await page.goto(normalisedUrl, {
                    waitUntil: 'domcontentloaded',
                    timeout: config.navigationTimeoutMs,
                });

                if (!response || response.status() >= 400) {
                    log('warn', `Recording ${normalisedUrl} as failed — HTTP ${response?.status() ?? 'no response'}`);
                    results.push({ url: normalisedUrl, violations: [], error: true, httpStatus: response?.status() ?? null });
                    continue;
                }

                const pageResult = await auditPage(page, normalisedUrl, axeConfig, { redactMessage });
                results.push(pageResult);
                log('info', `Found ${pageResult.violations.length} axe, ${pageResult.screenReaderViolations.length} SR, ${pageResult.contentViolations.length} content, ${pageResult.keyboardViolations.length} keyboard, ${pageResult.interactiveViolations.length} interactive issue(s) on ${normalisedUrl}`);

                if (depth < maxDepth) {
                    const links = await extractLinks(page, baseUrl);
                    const pdfLinks = await extractPdfLinks(page, baseUrl);

                    for (const pdf of pdfLinks) {
                        if (!activeAuth || originsMatch(baseUrl, pdf)) {
                            discoveredPdfs.add(pdf);
                        }
                    }

                    for (const link of links) {
                        if (
                            !visited.has(link) &&
                            isSameDomain(baseUrl, link) &&
                            (!activeAuth || originsMatch(baseUrl, link)) &&
                            isAllowedByRobots(robotsTxt, link) &&
                            visited.size + queue.length < maxPages &&
                            matchesPatterns(link, includePatterns, excludePatterns)
                        ) {
                            queue.push({ url: link, depth: depth + 1 });
                        }
                    }
                }
            } catch (pageError) {
                log('error', `Error scanning ${normalisedUrl}: ${pageError.message}`);
            }
        }
    } finally {
        clearTimeout(selfExitTimer);
        if (networkGuard) {
            await networkGuard.dispose();
        }
        if (context) {
            await context.close();
        }
        await browser.close();
    }
    process.stdout.write(JSON.stringify(redactData({ pages: results, pdfs: [...discoveredPdfs] }, activeAuth)));
    process.exitCode = 0;
}

module.exports = { scan, scanUrlList, scanActionJourney, validateActionJourney, log, parseArgs };

if (require.main === module) {
    scan().catch((error) => {
        process.stderr.write(`[FATAL] ${redactMessage(error.message)}\n${redactMessage(error.stack || '')}\n`);
        process.exit(1);
    });
}
