const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('scan activity adapters preserve chart data, accessibility and layouts', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { ScanActivityChart } from './resources/js/components/charts/ScanActivityChart';
                import { PropertyScanActivityChart } from './resources/js/components/charts/PropertyScanActivityChart';
                window.requests = [];
                window.fetch = (url, options) => new Promise((resolve) => {
                    window.requests.push({ url, options, resolve });
                });
                window.finishRequests = (history, failure) => {
                    for (const request of window.requests) {
                        request.resolve(new Response(JSON.stringify({
                            days: [
                                { date: '2025-01-01', scans: 1, violations: 4 },
                                { date: '2025-01-11', scans: 2, violations: 7 },
                            ],
                            generated_at: '2025-01-12',
                            all_time: history,
                            timezone: 'America/Chicago',
                        }), { status: failure ? 500 : 200 }));
                    }
                };
                const root = createRoot(document.getElementById('root'));
                window.unmountCharts = () => root.unmount();
                root.render(<>
                    <section id="agency"><ScanActivityChart agencyId={11} /></section>
                    <section id="organization"><ScanActivityChart agencyId={11} organizationId={22} /></section>
                    <section id="property"><PropertyScanActivityChart propertyId={33} /></section>
                </>);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [
            {
                name: 'capture-scan-chart',
                setup(build) {
                    build.onResolve({ filter: /^react-chartjs-2$/ }, () => ({
                        path: 'chart',
                        namespace: 'test-chart',
                    }));
                    build.onLoad(
                        { filter: /.*/, namespace: 'test-chart' },
                        () => ({
                            contents: `
                        import React from 'react';
                        export const Line = (props) => <div role={props.role} aria-label={props['aria-label']} aria-describedby={props['aria-describedby']}
                            style={props.style} data-chart={JSON.stringify({
                                data: props.data,
                                x: props.options.scales.x,
                                tooltip: props.options.plugins.tooltip.callbacks.label({dataIndex: 1}),
                                title: props.options.plugins.tooltip.callbacks.title?.([{dataIndex: 1}]),
                                responsive: props.options.responsive,
                                maintainAspectRatio: props.options.maintainAspectRatio,
                            })}>chart</div>;
                    `,
                            loader: 'jsx',
                            resolveDir: root,
                        }),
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
        const page = await browser.newPage({ timezoneId: 'America/Chicago' });
        const url = `http://127.0.0.1:${server.address().port}`;
        for (const history of [false, true]) {
            await page.goto(url);
            await page.waitForFunction(() => window.requests.length === 3);
            assert.deepEqual(
                await page.evaluate(() =>
                    window.requests.map(({ url, options }) => ({
                        url,
                        accept: options.headers.Accept,
                        hasSignal: options.signal instanceof AbortSignal,
                    })),
                ),
                [
                    {
                        url: '/api/agencies/11/scans/activity?timezone=America%2FChicago',
                        accept: 'application/json',
                        hasSignal: true,
                    },
                    {
                        url: '/api/organizations/22/scans/activity?timezone=America%2FChicago',
                        accept: 'application/json',
                        hasSignal: true,
                    },
                    {
                        url: '/api/properties/33/scans/activity?timezone=America%2FChicago',
                        accept: 'application/json',
                        hasSignal: true,
                    },
                ],
            );
            for (const context of ['agency', 'organization', 'property']) {
                assert.equal(
                    await page
                        .locator(`#${context} .h-48.w-full.rounded`)
                        .count(),
                    1,
                );
            }
            await page.evaluate(
                (history) => window.finishRequests(history, false),
                history,
            );
            for (const context of ['agency', 'organization', 'property']) {
                const property = context === 'property';
                const section = page.locator(`#${context}`);
                const caption = `${property ? 'Property scan activity' : 'Scan activity'}${history ? ' — all available history' : ''}`;
                const imageName = property
                    ? history
                        ? caption
                        : 'Scan activity over the last 30 days'
                    : `${caption} – line chart`;
                const image = section.getByRole('img', {
                    name: imageName,
                    exact: true,
                });
                await image.waitFor();
                assert.equal(
                    await image.locator('..').getAttribute('class'),
                    property ? 'h-40' : 'h-[180px]',
                );
                assert.equal(
                    await image.locator('../..').getAttribute('class'),
                    property ? 'flex flex-col' : 'w-full',
                );
                assert.equal(
                    await image.getAttribute('style'),
                    property ? 'height: 100%;' : null,
                );
                const chart = JSON.parse(
                    await image.getAttribute('data-chart'),
                );
                assert.equal(chart.responsive, true);
                assert.equal(chart.maintainAspectRatio, false);
                assert.deepEqual(chart.tooltip, ['Scans: 2', 'Violations: 7']);
                assert.equal(chart.title, history ? '2025-01-11' : undefined);
                assert.deepEqual(
                    chart.data.labels,
                    await page.evaluate(
                        (history) =>
                            ['2025-01-01', '2025-01-11'].map((date) =>
                                new Date(date + 'T00:00:00').toLocaleDateString(
                                    undefined,
                                    {
                                        month: 'short',
                                        day: 'numeric',
                                        ...(history && { year: 'numeric' }),
                                    },
                                ),
                            ),
                        history,
                    ),
                );
                const timestamps = await page.evaluate(() =>
                    ['2025-01-01', '2025-01-11'].map((date) =>
                        new Date(date + 'T00:00:00').getTime(),
                    ),
                );
                assert.deepEqual(
                    chart.data.datasets[0].data,
                    history
                        ? [
                              { x: timestamps[0], y: 1 },
                              { x: timestamps[1], y: 2 },
                          ]
                        : [1, 2],
                );
                assert.equal(chart.x.type, history ? 'linear' : undefined);
                if (history) {
                    assert.equal(chart.x.min, timestamps[0]);
                    assert.equal(chart.x.max, timestamps[1]);
                }
                assert.equal(
                    await section.locator('p').first().textContent(),
                    history
                        ? 'No scans in the last 30 days. Showing all available history: 3 completed scans'
                        : '3 completed scans in the last 30 days',
                );
                const descriptionId =
                    await image.getAttribute('aria-describedby');
                assert.equal(
                    await section
                        .locator(`[id="${descriptionId}"]`)
                        .textContent(),
                    'Dates shown in America/Chicago.',
                );
                const summary = section.locator('details > summary');
                assert.equal(
                    await summary.textContent(),
                    `View ${caption.toLowerCase()} (america/chicago) data table`,
                );
                await summary.focus();
                await summary.press('Enter');
                const table = section.getByRole('table', {
                    name: `${caption} (America/Chicago)`,
                });
                assert.equal(await table.isVisible(), true);
                assert.deepEqual(
                    await table.locator('th[scope="col"]').allTextContents(),
                    ['Date', 'Scans', 'Violations'],
                );
                assert.deepEqual(
                    await table.locator('tbody td').allTextContents(),
                    ['2025-01-01', '1', '4', '2025-01-11', '2', '7'],
                );
            }
            await page.evaluate(() => window.unmountCharts());
            assert.deepEqual(
                await page.evaluate(() =>
                    window.requests.map(
                        (request) => request.options.signal.aborted,
                    ),
                ),
                [true, true, true],
            );
        }
        await page.goto(url);
        await page.waitForFunction(() => window.requests.length === 3);
        await page.evaluate(() => window.finishRequests(false, true));
        for (const context of ['agency', 'organization', 'property']) {
            const alert = page.locator(`#${context}`).getByRole('alert');
            await alert.waitFor();
            assert.equal(
                await alert.textContent(),
                'Failed to load scan activity.',
            );
        }
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});

test('audit trend chart preserves its three-to-one aspect ratio at narrow widths', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import './resources/js/lib/chartSetup';
                import { AuditScoreTrendChart } from './resources/js/components/charts/AuditScoreTrendChart';
                window.fetch = async () => new Response(JSON.stringify({
                    history: [
                        {id: 1, title: 'First', overall_score: 70, generated_at: '2025-01-01T00:00:00'},
                        {id: 2, title: 'Second', overall_score: 80, generated_at: '2025-01-02T00:00:00'},
                    ],
                    audit_count: 2,
                    all_time: false,
                }), {status: 200, headers: {'Content-Type': 'application/json'}});
                createRoot(document.getElementById('root')).render(<AuditScoreTrendChart propertyId={1} />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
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
        const page = await browser.newPage({
            viewport: { width: 800, height: 600 },
        });
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const canvas = page.locator('canvas');
        await canvas.waitFor();
        for (const width of [800, 400]) {
            await page.setViewportSize({ width, height: 600 });
            await page.waitForFunction(() => {
                const canvas = document.querySelector('canvas');
                return (
                    canvas &&
                    Math.abs(
                        canvas.getBoundingClientRect().width /
                            canvas.getBoundingClientRect().height -
                            3,
                    ) < 0.02
                );
            });
        }
        assert.equal(
            await page
                .getByRole('table', {
                    name: 'Audit scores in the last 30 days',
                })
                .isVisible(),
            true,
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});

test('chart data tables expose the plotted values and tooltip details', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { OrgRiskTrendsChart } from './resources/js/components/charts/OrgRiskTrendsChart';
                import { PropertyRiskTrendsChart } from './resources/js/components/charts/PropertyRiskTrendsChart';
                import { ScanActivityChart } from './resources/js/components/charts/ScanActivityChart';
                import { PropertyScanActivityChart } from './resources/js/components/charts/PropertyScanActivityChart';
                import { AuditScoreTrendChart } from './resources/js/components/charts/AuditScoreTrendChart';
                import { AccessibilityRiskLandscapeBarChart } from './resources/js/components/charts/AccessibilityRiskLandscapeBarChart';
                import { PriorityRiskMap } from './resources/js/components/charts/PriorityRiskMap';
                import { IssueSeverityChart } from './resources/js/components/charts/IssueSeverityChart';
                const history = window.location.search.includes('history');
                const point = {
                    date: '2025-01-02',
                    risk_score: history ? 0 : 42,
                    open_issues: 5,
                    trend: {
                        risk_index: history ? 0 : 42,
                        risk_band: history ? 'Low' : 'Moderate',
                        risk_index_unavailable_reason: null,
                        raw_score: history ? 0 : 42,
                        audited_page_count: 2,
                        audited_property_count: 1,
                        persistence_count: 4,
                        severity_breakdown: {critical: 1, high: 1, medium: 0, low: 0},
                        new_issues: 1,
                        resolved_issues: 0,
                        net_issue_delta_30d: 1,
                        metrics_available: true,
                    },
                };
                const day = { date: '2025-01-02', scans: 3, violations: 7 };
                window.fetch = async (url) => new Response(JSON.stringify(
                    url.includes('/sites/2/risk-map') ? [
                        {url: 'https://example.test/priority', riskScore: 70, issueCount: 6, lighthouseAccessibility: 55},
                        {url: 'https://example.test/other', riskScore: 39, issueCount: 1, lighthouseAccessibility: 90}
                    ]
                    : url.includes('risk-map') ? [{url: 'https://example.test/page', riskScore: 80, issueCount: 6, lighthouseAccessibility: 55}]
                    : url.includes('issues/summary') ? {critical: 2, high: 1, medium: 1, low: 0, total: 4}
                    : url.includes('audits/trend') ? {history: [{id: 1, title: 'Historic audit', overall_score: 75, generated_at: '2025-01-02T00:00:00'}], audit_count: 1, all_time: history}
                    : url.includes('organizations/risk-trends') ? {organizations: [{id: 1, name: 'Example organisation', series: [point]}], all_time: history}
                    : url.includes('risk-trends') ? {series: [point], all_time: history, has_data: true}
                    : {days: [day], all_time: history}
                ), {status: 200, headers: {'Content-Type': 'application/json'}});
                createRoot(document.getElementById('root')).render(<>
                    <OrgRiskTrendsChart agencyId={1} />
                    <PropertyRiskTrendsChart propertyId={1} />
                    <ScanActivityChart agencyId={1} />
                    <PropertyScanActivityChart propertyId={1} />
                    <AuditScoreTrendChart propertyId={1} />
                    <AccessibilityRiskLandscapeBarChart siteId={1} />
                    <IssueSeverityChart agencyId={1} />
                    <PriorityRiskMap siteId={2} priorityItems={[
                        { rank: 8, risk_reduction_score: 9, affected_page_urls: ['https://example.test/priority'] },
                        { rank: 2, risk_reduction_score: 15, affected_page_urls: ['https://example.test/priority'] },
                    ]} />
                </>);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [
            {
                name: 'mock-chart-renderer',
                setup(build) {
                    build.onResolve({ filter: /^react-chartjs-2$/ }, () => ({
                        path: 'chart',
                        namespace: 'test-chart',
                    }));
                    build.onLoad(
                        { filter: /.*/, namespace: 'test-chart' },
                        () => ({
                            contents:
                                'import React from "react"; export const Line = (props) => <div data-chart={JSON.stringify({ data: props.data, x: props.options?.scales?.x })} />; export const Bar = Line;',
                            loader: 'jsx',
                            resolveDir: root,
                        }),
                    );
                },
            },
        ],
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
    });

    test('historical chart uses actual time intervals', async () => {
        const root = path.resolve(__dirname, '..');
        const bundle = await esbuild.build({
            stdin: {
                contents: `
                    import React from 'react';
                    import { createRoot } from 'react-dom/client';
                    import { Chart } from 'chart.js';
                    import './resources/js/lib/chartSetup';
                    import { PropertyRiskTrendsChart } from './resources/js/components/charts/PropertyRiskTrendsChart';
                    window.Chart = Chart;
                    window.fetch = async () => new Response(JSON.stringify({
                        all_time: true,
                        has_data: true,
                        series: ['2025-01-01', '2025-01-02', '2025-01-11'].map((date) => ({date, risk_score: 10, open_issues: 1, trend: {risk_index: 42, risk_band: 'Moderate', raw_score: 10, audited_page_count: 2, persistence_count: 3, severity_breakdown: {critical: 0, high: 1, medium: 0, low: 0}, new_issues: 1, resolved_issues: 0, net_issue_delta_30d: 1}})),
                    }), {status: 200, headers: {'Content-Type': 'application/json'}});
                    createRoot(document.getElementById('root')).render(<PropertyRiskTrendsChart propertyId={1} />);
                `,
                resolveDir: root,
                loader: 'tsx',
            },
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
            await page.goto(`http://127.0.0.1:${server.address().port}`);
            await page.locator('canvas').waitFor();
            const intervals = await page.evaluate(() => {
                const chart = window.Chart.getChart(
                    document.querySelector('canvas'),
                );
                const scale = chart.scales.x;
                const pixels = chart.data.datasets[0].data.map((point) =>
                    scale.getPixelForValue(point.x),
                );
                return [pixels[1] - pixels[0], pixels[2] - pixels[1]];
            });
            assert.ok(intervals[0] > 0);
            assert.ok(Math.abs(intervals[1] / intervals[0] - 9) < 0.01);
        } finally {
            if (browser) await browser.close();
            await new Promise((resolve, reject) =>
                server.close((error) => (error ? reject(error) : resolve())),
            );
        }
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
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const expectations = [
            [
                'Organisation risk index',
                [
                    'Example organisation',
                    '2025-01-02',
                    '42',
                    'Moderate',
                    '1',
                    '2',
                    '4',
                ],
            ],
            ['Property risk index', ['2025-01-02', '42', 'Moderate', '2', '4']],
            ['Scan activity', ['2025-01-02', '3', '7']],
            ['Property scan activity', ['2025-01-02', '3', '7']],
            [
                'Accessibility risk landscape',
                ['https://example.test/page', '80', '6', '55'],
            ],
            [
                'Priority risk by page',
                [
                    'https://example.test/priority',
                    '70',
                    'High',
                    '6',
                    '55',
                    '2',
                    '15',
                    'https://example.test/other',
                    '39',
                    'Low',
                    '1',
                    '90',
                    'Not a priority',
                    '—',
                ],
            ],
        ];
        for (const [caption, values] of expectations) {
            const summary = page.getByText(
                `View ${caption.toLowerCase()} data table`,
                { exact: true },
            );
            await summary.focus();
            await summary.press('Enter');
            const table = page.getByRole('table', { name: caption });
            assert.equal(await table.isVisible(), true);
            assert.deepEqual(
                await table.locator('tbody td').allTextContents(),
                values,
            );
            assert.ok(
                (await table.locator('thead th[scope="col"]').count()) > 0,
            );
        }
        const severity = page
            .getByRole('img', {
                name: 'Issues by severity – horizontal stacked bar chart',
            })
            .locator('..');
        assert.match(
            await severity
                .getByText('Critical', { exact: true })
                .locator('..')
                .textContent(),
            /Critical2\s*\(50%\)/,
        );
        assert.match(
            await severity
                .getByText('High', { exact: true })
                .locator('..')
                .textContent(),
            /High1\s*\(25%\)/,
        );

        await page.goto(`http://127.0.0.1:${server.address().port}/?history=1`);
        await page
            .getByText(
                'No data in the last 30 days. Showing all available history.',
            )
            .first()
            .waitFor();
        assert.equal(
            await page
                .getByText(
                    'No data in the last 30 days. Showing all available history.',
                )
                .count(),
            2,
        );
        assert.equal(
            await page
                .getByText(
                    'No scans in the last 30 days. Showing all available history: 3 completed scans',
                )
                .count(),
            2,
        );
        assert.equal(
            await page
                .locator('p:not(.sr-only)')
                .filter({
                    hasText:
                        'No audits in the last 30 days. Showing all available history.',
                })
                .count(),
            1,
        );
        assert.equal(
            await page
                .getByRole('table', {
                    name: 'Audit scores — all available history',
                })
                .isVisible(),
            true,
        );
        assert.deepEqual(
            await page
                .getByRole('table', {
                    name: 'Audit scores — all available history',
                })
                .locator('tbody td')
                .allTextContents(),
            ['Historic audit', '1/2/2025', '75/100'],
        );
        const historyCharts = await page
            .locator('[data-chart]')
            .evaluateAll((elements) =>
                elements
                    .map((element) =>
                        JSON.parse(element.getAttribute('data-chart')),
                    )
                    .filter((chart) => chart.x?.type === 'linear'),
            );
        assert.equal(historyCharts.length, 5);
        for (const chart of historyCharts) {
            const timestamp = new Date('2025-01-02T00:00:00').getTime();
            assert.equal(chart.data.datasets[0].data[0].x, timestamp);
            assert.equal(chart.x.min, timestamp - 12 * 60 * 60 * 1000);
            assert.equal(chart.x.max, timestamp + 12 * 60 * 60 * 1000);
        }
        for (const caption of [
            'Organisation risk index — all available history',
            'Property risk index — all available history',
            'Scan activity — all available history',
            'Property scan activity — all available history',
        ]) {
            await page
                .getByText(`View ${caption.toLowerCase()} data table`, {
                    exact: true,
                })
                .click();
            assert.equal(
                await page.getByRole('table', { name: caption }).isVisible(),
                true,
            );
        }
        assert.deepEqual(
            await page
                .getByRole('table', {
                    name: 'Property risk index — all available history',
                })
                .locator('tbody td')
                .allTextContents(),
            ['2025-01-02', '0', 'Low', '2', '4'],
        );
    } finally {
        if (browser) {
            await browser.close();
        }
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
