const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('risk trend views match their tables and exclude zero raw scores from log plots', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { OrgRiskTrendsChart } from './resources/js/components/charts/OrgRiskTrendsChart';
                import { PropertyRiskTrendsChart } from './resources/js/components/charts/PropertyRiskTrendsChart';
                const point = {
                    date: '2025-01-02',
                    risk_score: 0,
                    open_issues: 2,
                    trend: {
                        risk_index: 65,
                        risk_band: 'High',
                        risk_index_unavailable_reason: null,
                        raw_score: 0,
                        audited_page_count: 2,
                        audited_property_count: 1,
                        persistence_count: 3,
                        severity_breakdown: {critical: 1, high: 1, medium: 0, low: 0},
                        new_issues: 1,
                        resolved_issues: 2,
                        net_issue_delta_30d: -1,
                        metrics_available: true,
                    },
                };
                const definition = {
                    formula: 'round(100 × points per page ÷ (points per page + 5))',
                    scale_min: 0,
                    scale_max: 100,
                };
                window.fetch = async (url) => new Response(JSON.stringify(
                    url.includes('/organizations/') ? {
                        organizations: [{
                            id: 1,
                            name: 'Example organisation',
                            series: [point],
                            risk_index_change_30d: {
                                current_index: 65,
                                previous_index: 50,
                                change_points: 15,
                                change_percent: 30,
                                current_date: '2025-02-01',
                                comparison_date: '2025-01-02',
                                comparison_days: 30,
                            },
                        }],
                        days: [point.date],
                        all_time: false,
                        trend_definition: definition,
                    } : {
                        series: [point],
                        days: [point.date],
                        all_time: false,
                        has_data: true,
                        risk_index_change_30d: {
                            current_index: 65,
                            previous_index: 50,
                            change_points: 15,
                            change_percent: 30,
                            current_date: '2025-02-01',
                            comparison_date: '2025-01-02',
                            comparison_days: 30,
                        },
                        trend_definition: definition,
                    }
                ), {status: 200, headers: {'Content-Type': 'application/json'}});
                createRoot(document.getElementById('root')).render(<>
                    <section id="organization"><OrgRiskTrendsChart agencyId={1} organizationId={1} /></section>
                    <section id="property"><PropertyRiskTrendsChart propertyId={2} /></section>
                </>);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [
            {
                name: 'capture-risk-trend-chart',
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
                                const capture = (props) => <div role={props.role}
                                    aria-label={props['aria-label']}
                                    data-chart={JSON.stringify({
                                        data: props.data,
                                        y: props.options?.scales?.y,
                                        x: props.options?.scales?.x,
                                    })}>chart</div>;
                                export const Line = capture;
                                export const Bar = capture;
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
        const page = await browser.newPage();
        await page.goto(`http://127.0.0.1:${server.address().port}`);

        for (const context of ['organization', 'property']) {
            const section = page.locator(`#${context}`);
            const indexName =
                context === 'organization'
                    ? 'Organisation risk index'
                    : 'Property risk index';
            const indexChart = section.getByRole('img', {
                name: `${indexName} – line chart`,
            });
            await indexChart.waitFor();
            assert.equal(
                await section.getByText(/Severity points: Critical 4/).count(),
                0,
            );
            if (context === 'organization') {
                await section.getByText(/Risk index comparison/).waitFor();
            }
            await section
                .getByText(
                    /up 15 points \(30%\) since 2025-01-02 \(30 days earlier\)\./,
                )
                .waitFor();
            await section
                .getByText(`View ${indexName.toLowerCase()} data table`, {
                    exact: true,
                })
                .click();
            const indexTable = section.getByRole('table', {
                name: indexName,
            });
            assert.deepEqual(
                await indexTable.locator('tbody td').allTextContents(),
                context === 'organization'
                    ? [
                          'Example organisation',
                          '2025-01-02',
                          '65',
                          'High',
                          '1',
                          '2',
                          '3',
                      ]
                    : ['2025-01-02', '65', 'High', '2', '3'],
            );

            await section.getByText('Severity', { exact: true }).click();
            const severityChart = section.getByRole('img', {
                name: /severity breakdown.*stacked bar chart/i,
            });
            await severityChart.waitFor();
            const severityData = JSON.parse(
                await severityChart.getAttribute('data-chart'),
            );
            assert.deepEqual(
                severityData.data.datasets.map((dataset) => dataset.label),
                ['Critical', 'High', 'Medium', 'Low'],
            );
            assert.ok(
                severityData.data.datasets.every(
                    (dataset) => dataset.stack === 'severity',
                ),
            );
            assert.deepEqual(
                await section
                    .getByRole('table')
                    .locator('tbody td')
                    .allTextContents(),
                context === 'organization'
                    ? ['2025-01-02', '1', '1', '0', '0', '2']
                    : ['2025-01-02', '1', '1', '0', '0', '2'],
            );

            await section.getByText('New & resolved', { exact: true }).click();
            assert.deepEqual(
                await section
                    .getByRole('table')
                    .locator('tbody td')
                    .allTextContents(),
                context === 'organization'
                    ? ['2025-01-02', '1', '2', '-1']
                    : ['2025-01-02', '1', '2', '-1'],
            );
        }

        const property = page.locator('#property');
        await property.getByText('Raw score', { exact: true }).click();
        const rawChart = property.getByRole('img', {
            name: 'Property raw weighted risk score – line chart',
        });
        await rawChart.waitFor();
        const rawData = JSON.parse(await rawChart.getAttribute('data-chart'));
        assert.equal(rawData.y.type, 'logarithmic');
        assert.deepEqual(rawData.data.datasets[0].data, [null]);
        assert.deepEqual(
            await property
                .getByRole('table', {
                    name: 'Property raw weighted risk score',
                })
                .locator('tbody td')
                .allTextContents(),
            ['2025-01-02', '0', 'Excluded: zero'],
        );
        assert.match(
            await property
                .locator('p')
                .allTextContents()
                .then((items) => items.join(' ')),
            /Zero values are excluded from the plot and retained in this table/,
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
