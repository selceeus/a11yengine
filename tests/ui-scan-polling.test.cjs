const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('scan polling, submission, focus and access review actions', async (t) => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React, { useState } from 'react';
                import { createRoot } from 'react-dom/client';
                import ScanIndex from './resources/js/pages/scans/index';
                import ScanShow from './resources/js/pages/scans/show';
                import PropertyShow from './resources/js/pages/properties/show';
                import ReviewShow from './resources/js/pages/settings/access-reviews/show';

                const property = {id: 1, name: 'Example', base_url: 'https://example.test', status: 'active', organization: null, max_pages: 30, discover_sitemap: false};
                const scanPage = {id: 9, url: 'https://example.test/page', status: 'completed', violations_count: 2};
                const severities = ['critical', 'serious', 'moderate', 'minor', 'info'].map((severity) => ({severity, count: 2}));
                const initial = {
                    scan: {id: 2, status: 'running', pages_scanned: 1, pages_discovered: 1, total_violations: 2,
                        error_message: null, started_at: null, completed_at: null, created_at: '2025-01-02T00:00:00Z',
                        target_url: null, scan_journey: null, property, scan_pages: [scanPage]},
                    severityBreakdown: [], topRules: {}, screenReaderResults: [], lighthouseResults: [],
                    delta: null, experiencePillars: null, pdfDocuments: [], pdfScannerAvailable: true,
                };
                const completed = {
                    ...initial,
                    scan: {...initial.scan, status: 'completed'},
                    severityBreakdown: severities,
                    delta: {new_count: 3, resolved_count: 1, risk_trend: null, lighthouse_accessibility_delta: null, experience_score_delta: null},
                    experiencePillars: {experience_score: 83, accessibility_score: 80, performance_score: 80, best_practices_score: 80, seo_score: 80},
                    pdfDocuments: [{id: 5, url: 'https://example.test/file.pdf', filename: 'file.pdf', status: 'completed', violation_count: 4, scanned_at: null}],
                };
                window.fetch = async (url) => new Response(JSON.stringify(url.includes('/journeys')
                    ? [{id: 7, name: 'Checkout', steps_count: 2, fingerprint: 'reviewed-fingerprint', has_actions: false, actions_approved: false,
                        steps: [{label: 'Home', action: 'visit'}, {label: 'Cart', action: 'visit'}]}]
                    : {severityBreakdown: severities, lighthouseAverages: null, pdfStats: {total: 0, violations: 0}, screenReaderViolations: 0}), {status: 200});
                window.calls = [];
                window.polls = {};
                window.pollEvents = [];
                function Details({status}) {
                    const [props, setProps] = useState(status === 'completed' ? completed : {...initial, scan: {...initial.scan, status}});
                    window.finishScan = (missing = false, status = 'completed') => {
                        const next = {...completed, scan: {...completed.scan, status, scan_pages: missing ? [] : completed.scan.scan_pages}};
                        const only = window.polls.details.request.only;
                        setProps((current) => ({...current, ...Object.fromEntries(only.map((key) => [key, next[key]]))}));
                    };
                    return <ScanShow {...props} />;
                }
                const scans = ['pending', 'running', 'completed', 'failed'].map((status, index) => ({...initial.scan, id: index + 10, status, canDelete: false}));
                const remoteProperty = {id: 20, name: 'Remote Archive', base_url: 'https://remote.test'};
                const remoteScan = {...initial.scan, id: 99, status: 'completed', property: remoteProperty, canDelete: false};
                function IndexPage() {
                    const [currentScans, setCurrentScans] = useState(scans);
                    const [filters, setFilters] = useState({search: '', property: 'all', status: 'all'});
                    const [total, setTotal] = useState(null);
                    const [pagination, setPagination] = useState(null);
                    window.updateIndexTotal = setTotal;
                    window.updateIndexPagination = setPagination;
                    window.updateIndexScans = (limit) => setCurrentScans(scans.slice(0, limit));
                    window.applyIndexFilters = (query) => {
                        const next = {search: '', property: 'all', status: 'all', ...query};
                        setFilters(next);
                        setCurrentScans([...scans, remoteScan].filter((scan) =>
                            (next.status === 'all' || scan.status === next.status)
                            && (next.property === 'all' || String(scan.property.id) === next.property)
                            && (!next.search || scan.property.name.toLowerCase().includes(next.search.toLowerCase()))
                        ));
                    };
                    return <ScanIndex properties={[property, remoteProperty]} filters={filters}
                        propertyPagination={pagination ?? {
                            total: new Set(currentScans.map(scan => scan.property.id)).size,
                            current_page: 1, last_page: 1, prev_page_url: null, next_page_url: null
                        }}
                        scans={{data: currentScans, total: total ?? currentScans.length}} />;
                }
                function App({name, status}) {
                    window.currentPage = name;
                    if (name === 'details') return <Details status={status} />;
                    if (name === 'index') return <IndexPage />;
                    if (name === 'property') return <PropertyShow property={property} recentScans={scans}
                        lighthouseAverages={null} severityBreakdown={severities} topRules={{}} scheduledScan={null}
                        latestExperienceScore={null} experienceScoreDelta={null} />;
                    return <ReviewShow review={{id: 4, period: '2025 Q1', status: 'pending', due_at: '2025-01-01', completed_at: null}}
                        users={[{id: 8, name: 'Test User', email: 'test@example.test', two_factor_confirmed_at: null, roles: []}]} />;
                }
                const app = createRoot(document.getElementById('root'));
                window.mount = (name, status = 'running') => app.render(<App key={name + status} name={name} status={status} />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [
            {
                name: 'mock-app-shell',
                setup(build) {
                    build.onResolve({ filter: /^@inertiajs\/react$/ }, () => ({
                        path: 'inertia',
                        namespace: 'test',
                    }));
                    build.onResolve(
                        { filter: /^@\/layouts\/app-layout$/ },
                        () => ({ path: 'layout', namespace: 'test' }),
                    );
                    build.onResolve(
                        {
                            filter: /^@\/components\/(charts\/|IssueClusterPanel|RiskPriorityPanel|ContentAuditPanel)/,
                        },
                        () => ({ path: 'panels', namespace: 'test' }),
                    );
                    build.onLoad(
                        { filter: /.*/, namespace: 'test' },
                        (args) => {
                            if (args.path === 'layout')
                                return {
                                    contents:
                                        "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }",
                                    loader: 'jsx',
                                    resolveDir: root,
                                };
                            if (args.path === 'panels')
                                return {
                                    contents:
                                        'export const PropertyScanActivityChart = () => null; export const PropertyRiskTrendsChart = () => null; export const IssueClusterPanel = () => null; export const RiskPriorityPanel = () => null; export const ContentAuditPanel = () => null;',
                                    loader: 'js',
                                    resolveDir: root,
                                };
                            return {
                                contents: `
                            import React, {useRef, useState} from 'react';
                            export const Head = () => null;
                            export const Link = ({children, href, ...props}) => <a href={href} {...props}>{children}</a>;
                            export const router = {
                                get: (url, query, options) => {
                                    window.calls.push({url, data: query, preserveState: options?.preserveState, preserveScroll: options?.preserveScroll});
                                    options?.onStart?.();
                                    if (window.failIndexFilters) {
                                        options?.onError?.({search: 'Unable to filter scans. Please try again.'});
                                        return;
                                    }
                                    window.applyIndexFilters(query);
                                },
                                post: (url, data) => window.calls.push({url, data}),
                                delete: (url) => window.calls.push({url}),
                                visit: (url) => window.calls.push({url}),
                            };
                            export function usePoll(interval, request, options) {
                                const name = window.currentPage;
                                const controls = useRef({
                                    start: () => window.pollEvents.push(name + ':start'),
                                    stop: () => window.pollEvents.push(name + ':stop'),
                                });
                                window.polls[window.currentPage] = {interval, request, options};
                                return controls.current;
                            }
                            export function useForm(initial = {}) {
                                const [data, update] = useState(initial);
                                const transformRef = useRef((value) => value);
                                const setData = (key, value) => update((old) => {
                                    if (typeof key === 'function') return key(old);
                                    if (typeof key === 'object') return key;
                                    const keys = key.split('.');
                                    const next = {...old};
                                    let target = next;
                                    let source = old;
                                    for (const part of keys.slice(0, -1)) {
                                        target[part] = {...source[part]};
                                        target = target[part];
                                        source = source[part];
                                    }
                                    target[keys[keys.length - 1]] = value;
                                    return next;
                                });
                                return {data, setData, transform: (callback) => {transformRef.current = callback;},
                                    post: (url) => window.calls.push({url, data: transformRef.current(data)}),
                                    clearErrors() {}, delete() {}, processing: false, errors: {}};
                            }
                        `,
                                loader: 'jsx',
                                resolveDir: root,
                            };
                        },
                    );
                },
            },
        ],
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(
            `<div id="root"></div><script>${bundle.outputFiles[0].text}</script>`,
        );
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}`);

        await t.test('shows property pagination separately from the number of scans', async () => {
            await page.evaluate(() => window.mount('index'));
            await page.getByRole('heading', { name: 'Scans', exact: true }).waitFor();
            await page.evaluate(() => {
                window.updateIndexTotal(80);
                window.updateIndexPagination({
                    total: 26, current_page: 1, last_page: 2,
                    prev_page_url: null, next_page_url: '/scans?status=completed&page=2',
                });
            });
            const pagination = page.getByRole('navigation', { name: 'Scan properties pagination' });
            await pagination.waitFor();
            assert.match(await pagination.textContent(), /Property page 1 of 2/);
            assert.equal(await pagination.getByRole('link', { name: 'Previous' }).count(), 0);
            const next = pagination.getByRole('link', { name: 'Next' });
            assert.equal(await next.getAttribute('href'), '/scans?status=completed&page=2');
            await next.focus();
            assert.equal(await next.evaluate(element => element === document.activeElement), true);
            assert.match(await page.locator('main').textContent(), /26 properties with matching scans/);
            await page.evaluate(() => {
                window.updateIndexTotal(null);
                window.updateIndexPagination(null);
            });
            await pagination.waitFor({ state: 'hidden' });
        });

        await t.test(
            'polls all completed scan data and preserves focused page link',
            async () => {
                await page.evaluate(() => window.mount('details'));
                const activeLink = page.getByRole('link', {
                    name: 'https://example.test/page',
                });
                await activeLink.focus();
                await page.waitForFunction(() =>
                    window.pollEvents.includes('details:start'),
                );
                const poll = await page.evaluate(() => window.polls.details);
                assert.deepEqual(poll.options, { autoStart: false });
                assert.deepEqual(poll.request.only, [
                    'scan',
                    'severityBreakdown',
                    'topRules',
                    'screenReaderResults',
                    'lighthouseResults',
                    'delta',
                    'experiencePillars',
                    'pdfDocuments',
                    'pdfScannerAvailable',
                ]);
                await page.evaluate(() => window.finishScan());
                await page
                    .getByRole('button', { name: 'Accessibility Audit' })
                    .waitFor();
                await page.waitForFunction(() =>
                    window.pollEvents.includes('details:stop'),
                );
                assert.equal(
                    await activeLink.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
                assert.equal(
                    await page
                        .getByRole('heading', {
                            name: 'WCAG Violations',
                            level: 2,
                        })
                        .count(),
                    1,
                );
                assert.equal(
                    await page
                        .getByRole('heading', {
                            name: 'Experience Score',
                            level: 2,
                        })
                        .count(),
                    1,
                );
                assert.equal(
                    await page
                        .getByRole('heading', {
                            name: 'Lighthouse Averages',
                            level: 2,
                        })
                        .count(),
                    1,
                );
                assert.match(
                    await page.locator('main').innerText(),
                    /Changes vs. previous scan/,
                );
                assert.match(await page.locator('main').innerText(), /83/);
                assert.match(
                    await page.locator('main').innerText(),
                    /PDF violations:\s+4/,
                );
                await page
                    .getByRole('button', { name: 'Accessibility Audit' })
                    .click();
                assert.deepEqual(
                    (await page.evaluate(() => window.calls)).at(-1).data,
                    { property_id: 1, scan_ids: [2] },
                );
                assert.deepEqual(errors, []);
            },
        );

        await t.test(
            'focus falls back to heading when completed page is absent and does not steal focus otherwise',
            async () => {
                await page.evaluate(() => window.mount('review'));
                await page.getByRole('button', { name: 'Revoke' }).waitFor();
                await page.evaluate(() => window.mount('details'));
                await page
                    .getByRole('link', { name: 'https://example.test/page' })
                    .focus();
                await page.evaluate(() => window.finishScan(true));
                const heading = page.getByRole('heading', {
                    name: 'Example',
                    level: 1,
                });
                await page
                    .getByRole('button', { name: 'Accessibility Audit' })
                    .waitFor();
                assert.equal(
                    await heading.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
                await page.evaluate(() => window.mount('review'));
                await page.getByRole('button', { name: 'Revoke' }).waitFor();
                await page.evaluate(() => window.mount('details'));
                const back = page.getByRole('link', {
                    name: '← Back to scans',
                });
                await back.focus();
                await page.evaluate(() => window.finishScan());
                await page
                    .getByRole('button', { name: 'Accessibility Audit' })
                    .waitFor();
                assert.equal(
                    await back.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
            },
        );

        await t.test('failed scan restores focus to the heading', async () => {
            await page.evaluate(() => window.mount('review'));
            await page.getByRole('button', { name: 'Revoke' }).waitFor();
            await page.evaluate(() => window.mount('details'));
            await page
                .getByRole('link', { name: 'https://example.test/page' })
                .focus();
            await page.evaluate(() => window.finishScan(false, 'failed'));
            await page.getByText('failed', { exact: true }).waitFor();
            assert.equal(
                await page
                    .getByRole('heading', { name: 'Example', level: 1 })
                    .evaluate((element) => element === document.activeElement),
                true,
            );
        });

        await t.test('filters scans by property and status while retaining polling', async () => {
            await page.evaluate(() => window.mount('index'));
            await page.getByRole('heading', { name: 'Scans', exact: true }).waitFor();
            await page.evaluate(() => window.updateIndexScans(3));
            await page.waitForTimeout(650);
            assert.equal(await page.locator('p[role="status"]').textContent(), '');
            await page.evaluate(() => window.updateIndexScans(4));
            await page.getByRole('combobox', { name: 'Filter scans by status' }).click();
            await page.getByRole('option', { name: 'Completed', exact: true }).click();
            await page.getByRole('combobox', { name: 'Filter scans by property' }).click();
            await page.getByRole('option', { name: 'Example', exact: true }).click();
            await page.getByRole('status').filter({ hasText: '1 scan found.' }).waitFor();
            assert.equal(await page.getByRole('row').filter({ hasText: 'completed' }).count(), 1);
            assert.equal(await page.getByRole('row').filter({ hasText: 'running' }).count(), 0);

            const search = page.getByRole('searchbox', { name: 'Search properties' });
            await search.fill('no matching property');
            await page.getByText('No scans match your filters.').waitFor();
            await page.getByRole('button', { name: 'Clear filters' }).click();
            assert.equal(await search.evaluate((element) => element === document.activeElement), true);
            await page.getByRole('status').filter({ hasText: 'All filters cleared.' }).waitFor();
            assert.equal(await page.getByRole('row').filter({ hasText: 'running' }).count(), 1);
            assert.ok((await page.evaluate(() => window.pollEvents)).includes('index:start'));
        });

        await t.test('requests older scans outside the loaded page and announces the server total', async () => {
            await page.evaluate(() => window.mount('review'));
            await page.getByRole('heading', { name: /Access review/i }).waitFor();
            await page.evaluate(() => window.mount('index'));
            await page.getByRole('heading', { name: 'Scans', exact: true }).waitFor();
            assert.equal(await page.getByRole('button', { name: /Remote Archive/ }).count(), 0);

            const search = page.getByRole('searchbox', { name: 'Search properties' });
            await search.fill('Remote');
            await page.getByRole('button', { name: /Remote Archive/ }).waitFor();
            const request = (await page.evaluate(() => window.calls)).at(-1);
            assert.deepEqual(request.data, {search: 'Remote'});
            assert.equal(request.preserveState, true);
            assert.equal(request.preserveScroll, true);
            assert.equal(await search.evaluate((element) => element === document.activeElement), true);

            await page.evaluate(() => window.updateIndexTotal(40));
            await page.getByRole('status').filter({ hasText: '40 scans found.' }).waitFor();
            assert.equal(await page.getByRole('row').filter({ hasText: 'completed' }).count(), 1);

            await page.evaluate(() => {window.failIndexFilters = true;});
            await search.fill('Remote Archive');
            await page.getByRole('alert').filter({hasText: 'Unable to filter scans.'}).waitFor();
            assert.equal(await page.getByRole('row').filter({ hasText: 'completed' }).count(), 1);
            await page.evaluate(() => {window.failIndexFilters = false;});
            await search.fill('Remote');
            await page.waitForFunction(() => document.querySelector('p[role="alert"]').textContent === '');
            await page.evaluate(() => window.mount('review'));
            await page.getByRole('heading', { name: /Access review/i }).waitFor();
        });

        await t.test(
            'scan form transforms payload for each scan mode',
            async () => {
                await page.evaluate(() => {
                    window.calls = [];
                    window.mount('index');
                });
                const runScanButton = page.getByRole('button', {
                    name: 'Run Scan',
                });
                await page.setViewportSize({ width: 320, height: 720 });
                await runScanButton.click();
                const scanDialog = page.getByRole('dialog');
                await scanDialog
                    .getByRole('heading', { name: 'Run a new scan' })
                    .waitFor();
                await scanDialog
                    .getByRole('status')
                    .filter({ hasText: 'Select a property to enable Start scan.' })
                    .waitFor();
                const dialogBounds = await scanDialog.boundingBox();
                assert.ok(dialogBounds);
                assert.ok(dialogBounds.x >= 0);
                assert.ok(dialogBounds.x + dialogBounds.width <= 320);
                const maxPagesControl = scanDialog.getByLabel('Maximum pages');
                const sitemapControl = scanDialog.getByLabel(
                    'Discover pages from sitemap.xml',
                );
                for (const control of [maxPagesControl, sitemapControl]) {
                    const bounds = await control.boundingBox();
                    assert.ok(bounds);
                    assert.ok(bounds.x >= 0);
                    assert.ok(bounds.x + bounds.width <= 320);
                }
                await maxPagesControl.focus();
                await page.keyboard.press('Tab');
                assert.equal(
                    await sitemapControl.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
                await page.keyboard.press('Space');
                assert.equal(await sitemapControl.isChecked(), false);
                await page.keyboard.press('Escape');
                await scanDialog.waitFor({ state: 'detached' });
                assert.equal(
                    await runScanButton.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
                await page.setViewportSize({ width: 1280, height: 720 });
                await runScanButton.click();
                await scanDialog
                    .getByRole('combobox', {
                    name: 'Property (required)',
                        exact: true,
                    })
                    .click();
                await page.getByRole('option', { name: 'Example' }).click();
                const maxPages = scanDialog.getByLabel('Maximum pages');
                assert.equal(await maxPages.inputValue(), '30');
                await maxPages.fill('75');
                const sitemapToggle = scanDialog.getByLabel(
                    'Discover pages from sitemap.xml',
                );
                assert.equal(await sitemapToggle.isChecked(), false);
                await sitemapToggle.check();
                await scanDialog
                    .getByRole('button', { name: 'Start scan' })
                    .click();
                await scanDialog.getByLabel('Single page').check();
                await page
                    .getByLabel('Page URL')
                    .fill('https://example.test/page');
                await scanDialog
                    .getByRole('button', { name: 'Start scan' })
                    .click();
                await scanDialog.getByLabel('User journey').check();
                await scanDialog
                    .getByRole('combobox', { name: 'Journey' })
                    .click();
                await page.getByRole('option', { name: /Checkout/ }).click();
                await scanDialog
                    .getByRole('button', { name: 'Start scan' })
                    .click();
                await scanDialog.getByLabel('Full site').check();
                await scanDialog
                    .getByRole('button', { name: 'Start scan' })
                    .click();
                assert.deepEqual(
                    (await page.evaluate(() => window.calls)).map(
                        (call) => call.data,
                    ),
                    [
                        {
                            property_id: '1',
                            scan_config: {
                                max_pages: '75',
                                discover_sitemap: true,
                            },
                        },
                        {
                            property_id: '1',
                            target_url: 'https://example.test/page',
                        },
                        {
                            property_id: '1',
                            scan_journey_id: '7',
                            journey_fingerprint: 'reviewed-fingerprint',
                            actions_acknowledged: false,
                        },
                        {
                            property_id: '1',
                            scan_config: {
                                max_pages: '75',
                                discover_sitemap: true,
                            },
                        },
                    ],
                );
                assert.deepEqual(
                    (await page.evaluate(() => window.polls.index)).request
                        .only,
                    ['scans', 'propertyPagination'],
                );
                assert.ok(
                    (await page.evaluate(() => window.pollEvents)).includes(
                        'index:start',
                    ),
                );
            },
        );

        await t.test('property poll refreshes its scan summaries', async () => {
            await page.evaluate(() => window.mount('property'));
            await page
                .getByRole('heading', { name: 'Example', level: 1 })
                .waitFor();
            const poll = await page.evaluate(() => window.polls.property);
            assert.deepEqual(poll.options, { autoStart: false });
            assert.deepEqual(poll.request.only, [
                'recentScans',
                'lighthouseAverages',
                'severityBreakdown',
                'topRules',
                'latestExperienceScore',
                'experienceScoreDelta',
            ]);
            assert.ok(
                (await page.evaluate(() => window.pollEvents)).includes(
                    'property:start',
                ),
            );
        });

        await t.test(
            'all scan badges retain their variants and details-only running indicator',
            async () => {
                const variants = {
                    pending: 'text-foreground',
                    running: 'bg-secondary',
                    completed: 'bg-primary',
                    failed: 'bg-destructive',
                };
                for (const [status, variant] of Object.entries(variants)) {
                    await page.evaluate(
                        (value) => window.mount('details', value),
                        status,
                    );
                    const badge = page
                        .locator('[data-slot="badge"].capitalize')
                        .first();
                    await badge.waitFor();
                    await page.waitForFunction(
                        (value) =>
                            document
                                .querySelector('[data-slot="badge"].capitalize')
                                ?.textContent.trim() === value,
                        status,
                    );
                    assert.equal(
                        await badge.evaluate(
                            (element, expected) =>
                                element.classList.contains(expected),
                            variant,
                        ),
                        true,
                    );
                    assert.equal(
                        await badge.locator('.animate-pulse').count(),
                        status === 'running' ? 1 : 0,
                    );
                }
                for (const name of ['index', 'property']) {
                    await page.evaluate((value) => window.mount(value), name);
                    await page
                        .getByRole('heading', {
                            name: name === 'index' ? 'Scans' : 'Example',
                            level: 1,
                        })
                        .waitFor();
                    for (const [status, variant] of Object.entries(variants)) {
                        const badge = page
                            .locator('[data-slot="badge"]')
                            .filter({
                                hasText: new RegExp('^' + status + '$'),
                            });
                        assert.equal(await badge.count(), 1);
                        assert.equal(
                            await badge.evaluate(
                                (element, expected) =>
                                    element.classList.contains(expected),
                                variant,
                            ),
                            true,
                        );
                        assert.equal(
                            await badge.locator('.animate-pulse').count(),
                            0,
                        );
                        assert.equal(
                            await badge.evaluate((element) =>
                                element.classList.contains('capitalize'),
                            ),
                            false,
                        );
                    }
                }
            },
        );

        await t.test(
            'severity colours remain consistent across scan and property views',
            async () => {
                const colours = {
                    critical: 'bg-red-500',
                    serious: 'bg-orange-500',
                    moderate: 'bg-yellow-500',
                    minor: 'bg-blue-400',
                    info: 'bg-slate-400',
                };
                async function assertColours(container) {
                    for (const [severity, colour] of Object.entries(colours)) {
                        const row = container
                            .getByText(severity, { exact: true })
                            .locator('..')
                            .locator('..');
                        assert.equal(
                            await row.locator('.' + colour).count(),
                            1,
                        );
                    }
                }
                await page.evaluate(() => window.mount('details', 'completed'));
                await page
                    .getByRole('heading', { name: 'WCAG Violations', level: 2 })
                    .waitFor();
                await assertColours(page.locator('main'));
                await page.evaluate(() => window.mount('property'));
                await page
                    .getByRole('heading', {
                        name: 'Violations by Severity (Avg)',
                    })
                    .waitFor();
                await assertColours(page.locator('main'));
                await page.evaluate(() => window.mount('index'));
                const completedRow = page
                    .getByRole('row')
                    .filter({ hasText: 'completed' });
                await completedRow
                    .getByRole('button', { name: 'Overview' })
                    .click();
                const dialog = page.getByRole('dialog');
                await dialog
                    .getByRole('heading', {
                        name: 'WCAG Violations by Severity',
                    })
                    .waitFor();
                await assertColours(dialog);
                await page.keyboard.press('Escape');
            },
        );

        await t.test(
            'revoke requires native confirmation and never calls confirm action',
            async () => {
                await page.evaluate(() => {
                    window.calls = [];
                    window.mount('review');
                    window.confirm = () => false;
                });
                await page.getByRole('button', { name: 'Revoke' }).click();
                assert.deepEqual(await page.evaluate(() => window.calls), []);
                await page.evaluate(() => {
                    window.confirm = () => true;
                });
                await page.getByRole('button', { name: 'Revoke' }).click();
                await page
                    .getByRole('button', { name: 'Confirm', exact: true })
                    .click();
                assert.deepEqual(
                    (await page.evaluate(() => window.calls)).map(
                        (call) => call.url,
                    ),
                    [
                        '/settings/access-reviews/4/users/8/revoke',
                        '/settings/access-reviews/4/users/8/confirm',
                    ],
                );
            },
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
