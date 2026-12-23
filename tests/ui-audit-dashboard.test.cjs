const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('audit dashboard charts completed scan totals with accessible filters, missing data and retry', async () => {
    const root = path.resolve(__dirname, '..');
    const manifest = JSON.parse(
        fs.readFileSync(
            path.join(root, 'public', 'build', 'manifest.json'),
            'utf8',
        ),
    );
    const cssFiles = manifest['resources/js/app.tsx'].css;
    assert.ok(cssFiles.length > 0);
    const css = cssFiles
        .map((asset) =>
            fs.readFileSync(
                path.join(root, 'public', 'build', ...asset.split('/')),
                'utf8',
            ),
        )
        .join('\n');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { Chart } from 'chart.js';
                import './resources/js/lib/chartSetup';
                import Dashboard from './resources/js/pages/audits/dashboard';
                const properties = [{id: 1, name: 'Alpha'}, {id: 2, name: 'Beta'}];
                const audits = {data: [{
                    id: 1, title: 'Recent audit', status: 'completed',
                    generated_at: '2026-12-20T12:00:00Z', property: properties[0]
                }], current_page: 1, last_page: 1, next_page_url: null, prev_page_url: null};
                window.requests = [];
                window.chartValues = () => Chart.getChart(document.querySelector('canvas')).data.datasets[0].data;
                window.chartDateLabels = () => Chart.getChart(document.querySelector('canvas')).scales.x.ticks.map(tick => tick.label);
                window.fetch = (url, options) => new Promise((resolve) => {
                    window.requests.push({url, signal: options.signal, resolve});
                });
                window.finish = (index, history, status = 200, allTime = false) => {
                    window.requests[index].resolve(new Response(JSON.stringify({
                        history: [{id: 999, title: 'Legacy audit', finding_count: 999,
                            generated_at: '2026-12-20T12:00:00Z'}],
                        all_time: !allTime,
                        scan_history: history, scan_history_all_time: allTime
                    }), {status}));
                };
                const app = createRoot(document.getElementById('root'));
                window.renderDashboard = (propertyId = null, empty = false) => app.render(
                    <Dashboard properties={properties} selectedPropertyId={propertyId}
                        audits={empty ? {...audits, data: []} : audits} />
                );
                window.renderDashboard();
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
        plugins: [
            {
                name: 'audit-dashboard-shell',
                setup(build) {
                    build.onResolve(
                        {
                            filter: /^(@inertiajs\/react|@\/layouts\/app-layout)$/,
                        },
                        ({ path: name }) => ({
                            path: name,
                            namespace: 'test-shell',
                        }),
                    );
                    build.onLoad(
                        { filter: /.*/, namespace: 'test-shell' },
                        ({ path: name }) => ({
                            loader: 'tsx',
                            resolveDir: root,
                            contents:
                                name === '@inertiajs/react'
                                    ? "import React from 'react'; export const Head = () => null; export const Link = ({children, ...props}) => <a {...props}>{children}</a>; export const router = {get: (url, query) => window.renderDashboard(query.property_id ? Number(query.property_id) : null)};"
                                    : "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }",
                        }),
                    );
                },
            },
        ],
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(
            `<html lang="en"><head><title>Audit dashboard</title><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`,
        );
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({
            viewport: { width: 320, height: 900 },
            locale: 'en-US',
        });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        await page.waitForFunction(() => window.requests.length === 1);
        assert.match(
            await page.evaluate(() => window.requests[0].url),
            /properties\/1\/audits\/trend\?scan_history_range=all$/,
        );
        await page
            .getByRole('heading', {
                name: 'Scan Finding Count History - Alpha',
            })
            .waitFor();

        const point = (id, count, completedAt) => ({
            id,
            finding_count: count,
            completed_at:
                completedAt ??
                `2026-12-${String(10 + id).padStart(2, '0')}T12:00:00Z`,
        });
        const chartPoint = (point) => ({
            x: Date.parse(point.completed_at),
            y: point.finding_count,
        });
        const initialHistory = [
            point(1, null, '2026-06-22T12:00:00Z'),
            point(2, 0, '2026-06-23T12:00:00Z'),
            point(3, 24),
        ];
        await page.evaluate(
            (history) => window.finish(0, history, 200, true),
            initialHistory,
        );
        const chart = page.getByRole('img', {
            name: 'Scan finding counts - all available history - line chart',
        });
        await chart.waitFor();
        assert.deepEqual(
            await page.evaluate(() => window.chartValues()),
            initialHistory.map(chartPoint),
        );
        const dateLabels = await page.evaluate(() => window.chartDateLabels());
        assert.ok(dateLabels.some((label) => /\bJun\b/.test(label)));
        assert.ok(dateLabels.some((label) => /\bDec\b/.test(label)));
        assert.equal(
            await page
                .getByRole('button', { name: 'All history', exact: true })
                .getAttribute('aria-pressed'),
            'true',
        );
        const chartBounds = await chart.boundingBox();
        assert.ok(chartBounds.width > 0 && chartBounds.width <= 320);
        assert.ok(chartBounds.height > 0);
        await page
            .getByRole('status')
            .filter({
                hasText: '2 completed scans have recorded finding counts.',
            })
            .waitFor();
        await page
            .getByText(
                'View scan finding counts - all available history data table',
                { exact: true },
            )
            .click();
        const table = page.getByRole('table', {
            name: 'Scan finding counts - all available history',
            exact: true,
        });
        await table
            .getByRole('row', { name: /Scan #1 .* Unavailable/ })
            .waitFor();
        await table.getByRole('row', { name: /Scan #2 .* 0$/ }).waitFor();
        await table.getByRole('row', { name: /Scan #3 .* 24$/ }).waitFor();
        assert.equal(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= window.innerWidth,
            ),
            true,
        );

        await page.getByRole('button', { name: '7 days', exact: true }).focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => window.requests.length === 2);
        await page.getByRole('button', { name: 'Beta', exact: true }).click();
        await page.waitForFunction(() => window.requests.length === 3);
        assert.equal(
            await page.evaluate(() => window.requests[1].signal.aborted),
            true,
        );
        assert.match(
            await page.evaluate(() => window.requests[2].url),
            /properties\/2\/audits\/trend\?scan_history_range=all$/,
        );
        await page.evaluate(
            (history) => window.finish(2, history, 200, true),
            [point(4, 0)],
        );
        await page
            .getByRole('heading', { name: 'Scan Finding Count History - Beta' })
            .waitFor();
        await page
            .getByRole('status')
            .filter({
                hasText: '1 completed scan has a recorded finding count.',
            })
            .waitFor();
        await page.getByRole('img').waitFor();
        assert.deepEqual(await page.evaluate(() => window.chartValues()), [
            chartPoint(point(4, 0)),
        ]);
        await page.evaluate(
            (history) => window.finish(1, history),
            [point(5, 999)],
        );
        assert.equal(await page.getByText('999', { exact: true }).count(), 0);

        const ninetyDays = page.getByRole('button', {
            name: '90 days',
            exact: true,
        });
        await ninetyDays.click();
        await page.waitForFunction(() => window.requests.length === 4);
        await page.evaluate(() => window.finish(3, [], 500));
        await page
            .getByRole('alert')
            .filter({ hasText: 'Failed to load scan finding counts.' })
            .waitFor();
        await page
            .getByRole('button', { name: 'Retry finding counts' })
            .focus();
        await page.keyboard.press('Enter');
        assert.equal(
            await ninetyDays.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
        await page.waitForFunction(() => window.requests.length === 5);
        await page.evaluate(
            (history) => window.finish(4, history, 200, true),
            [point(6, 12), point(7, 6)],
        );
        await page
            .getByRole('img', {
                name: 'Scan finding counts - all available history - line chart',
            })
            .waitFor();
        assert.deepEqual(await page.evaluate(() => window.chartValues()), [
            { x: Date.parse(point(6, 12).completed_at), y: 12 },
            { x: Date.parse(point(7, 6).completed_at), y: 6 },
        ]);
        assert.equal(await ninetyDays.getAttribute('aria-pressed'), 'true');

        await page.getByRole('button', { name: '7 days', exact: true }).click();
        await page.waitForFunction(() => window.requests.length === 6);
        await page.evaluate(
            (history) => window.finish(5, history, 200, true),
            [point(6, null)],
        );
        await page
            .getByText(
                'No recorded finding counts are available for this period.',
            )
            .waitFor();
        await page
            .getByRole('status')
            .filter({ hasText: 'Showing all available history.' })
            .waitFor();
        assert.equal(await page.getByRole('img').count(), 0);

        await page.evaluate(() => window.renderDashboard(null, true));
        await page.waitForFunction(() => window.requests.length === 7);
        await page.evaluate(
            (history) => window.finish(6, history, 200, true),
            [point(8, 10)],
        );
        await page.getByText('No completed audits found.').waitFor();
        await page
            .getByRole('heading', {
                name: 'Scan Finding Count History - Alpha',
            })
            .waitFor();
        await page.getByRole('img').waitFor();
        assert.deepEqual(await page.evaluate(() => window.chartValues()), [
            chartPoint(point(8, 10)),
        ]);

        await page
            .getByRole('button', { name: '90 days', exact: true })
            .click();
        await page.waitForFunction(() => window.requests.length === 8);
        await page.evaluate(() => window.finish(7, []));
        await page
            .getByText(
                'No recorded finding counts are available for this period.',
            )
            .waitFor();
        assert.equal(await page.getByRole('table').count(), 0);

        await page
            .getByRole('button', { name: '30 days', exact: true })
            .click();
        await page.waitForFunction(() => window.requests.length === 9);
        assert.match(
            await page.evaluate(() => window.requests[8].url),
            /properties\/1\/audits\/trend\?days=30$/,
        );
        await page.evaluate(
            (history) => window.finish(8, history),
            [point(9, 1669)],
        );
        await page
            .getByRole('img', {
                name: 'Scan finding counts in the last 30 days - line chart',
            })
            .waitFor();
        assert.deepEqual(
            await page.evaluate(() => window.chartValues()),
            [1669],
        );

        const allHistory = page.getByRole('button', {
            name: 'All history',
            exact: true,
        });
        await allHistory.focus();
        await page.keyboard.press('Space');
        await page.waitForFunction(() => window.requests.length === 10);
        assert.match(
            await page.evaluate(() => window.requests[9].url),
            /properties\/1\/audits\/trend\?scan_history_range=all$/,
        );
        const fullHistory = [
            point(10, 0, '2026-06-23T12:00:00Z'),
            point(11, 1669, '2026-12-23T12:00:00Z'),
        ];
        await page.evaluate(
            (history) => window.finish(9, history, 200, true),
            fullHistory,
        );
        await page
            .getByRole('img', {
                name: 'Scan finding counts - all available history - line chart',
            })
            .waitFor();
        assert.deepEqual(
            await page.evaluate(() => window.chartValues()),
            fullHistory.map(chartPoint),
        );
        assert.equal(await allHistory.getAttribute('aria-pressed'), 'true');
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
});
