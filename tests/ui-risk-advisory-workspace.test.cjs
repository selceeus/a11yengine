const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('risk priorities preserve repeated issue IDs and row identity when sorted', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { RiskPriorityPanel } from './resources/js/components/RiskPriorityPanel';
                createRoot(document.getElementById('root')).render(
                    <RiskPriorityPanel propertyId={1} />
                );
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        alias: { '@': path.join(root, 'resources/js') },
        bundle: true,
        write: false,
        format: 'iife',
    });
    const priorities = [
        { issue_id: 705, rank: 1, title: 'First recommendation', risk_reduction_score: 90 },
        { issue_id: 705, rank: 1, title: 'Second recommendation', risk_reduction_score: 30 },
        { issue_id: 706, rank: 3, title: 'Third recommendation', risk_reduction_score: 60 },
        { issue_id: 705, rank: 4, title: 'Fourth recommendation', risk_reduction_score: 10 },
    ].map((item) => ({
        ...item,
        rule_key: 'color-contrast',
        severity: 'serious',
        ease_of_remediation: 'easy',
        user_impact: 'high',
        compliance_importance: 'high',
        affected_pages: 1,
        affected_page_urls: ['https://example.test/'],
        quick_win: false,
        rationale: 'Improve access to content.',
    }));
    const server = http.createServer((request, response) => {
        if (request.url === '/api/properties/1/risk-advisory') {
            response.setHeader('Content-Type', 'application/json');
            response.end(JSON.stringify({
                id: 42,
                status: 'completed',
                priorities,
                total_recommendations: priorities.length,
                issues_analyzed: 2,
                generated_at: null,
                error_message: null,
            }));
            return;
        }
        response.setHeader('Content-Type', 'text/html');
        response.end(`<div id="root"></div><script>${bundle.outputFiles[0].text}</script>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        const errors = [];
        page.on('console', (message) => {
            if (message.type() === 'error') errors.push(message.text());
        });
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const rows = page.locator('tbody tr');
        await rows.nth(3).waitFor();
        assert.equal(await page.locator('ol li').count(), 3);
        assert.deepEqual(await rows.locator('th p').allTextContents(),
            priorities.map((item) => item.title));
        await page.evaluate(() => {
            window.originalPriorityRows = Array.from(document.querySelectorAll('tbody tr'))
                .map((row) => ({ row, title: row.querySelector('th p').textContent }));
        });

        const sortButton = page.getByRole('button', { name: 'Risk Reduction' });
        for (const expected of [
            ['Fourth recommendation', 'Second recommendation', 'Third recommendation', 'First recommendation'],
            ['First recommendation', 'Third recommendation', 'Second recommendation', 'Fourth recommendation'],
        ]) {
            await sortButton.focus();
            await page.keyboard.press('Enter');
            assert.deepEqual(await rows.locator('th p').allTextContents(), expected);
            assert.equal(await sortButton.evaluate((button) => button === document.activeElement), true);
            assert.equal(await page.evaluate(() =>
                window.originalPriorityRows.every(({ row, title }) =>
                    Array.from(document.querySelectorAll('tbody tr'))
                        .find((candidate) => candidate.querySelector('th p').textContent === title) === row),
            ), true);
            assert.equal(await page.locator('ol li').count(), 3);
        }
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});

test('risk advisory property workspace filters and switches the selected property', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Index from './resources/js/pages/risk-advisory/index';
                createRoot(document.getElementById('root')).render(
                    <Index properties={[
                        {id: 1, name: 'Alpha Property', base_url: 'https://alpha.example', latestAdvisory: {id: 101, status: 'pending', total_recommendations: 0, issues_analyzed: 0, generated_at: null, error_message: null}},
                        {id: 2, name: 'Beta Property', base_url: 'https://beta.example', latestAdvisory: null},
                        {id: 3, name: 'Gamma Property', base_url: 'https://gamma.example', latestAdvisory: {id: 301, status: 'processing', total_recommendations: 0, issues_analyzed: 0, generated_at: null, error_message: null}},
                        {id: 4, name: 'Delta Property', base_url: 'https://delta.example', latestAdvisory: {id: 401, status: 'completed', total_recommendations: 0, issues_analyzed: 0, generated_at: null, error_message: null}},
                        {id: 5, name: 'Epsilon Property', base_url: 'https://epsilon.example', latestAdvisory: {id: 501, status: 'failed', total_recommendations: 0, issues_analyzed: 0, generated_at: null, error_message: null}},
                    ]} />
                );
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        alias: { '@': path.join(root, 'resources/js') },
        bundle: true,
        write: false,
        format: 'iife',
        plugins: [
            {
                name: 'risk-advisory-page-stubs',
                setup(build) {
                    build.onResolve(
                        {
                            filter: /^(@inertiajs\/react|@\/actions\/App\/Http\/Controllers\/PropertyController|@\/components\/RiskPriorityPanel|@\/components\/charts\/PriorityRiskMap|@\/layouts\/app-layout)$/,
                        },
                        (args) => ({
                            path: args.path,
                            namespace: 'risk-advisory-stubs',
                        }),
                    );
                    build.onLoad(
                        { filter: /.*/, namespace: 'risk-advisory-stubs' },
                        ({ path: importPath }) => {
                            const modules = {
                                '@inertiajs/react': `
                                    import React from 'react';
                                    export const Head = () => null;
                                    export const Link = ({ href, children, ...props }) =>
                                        <a href={href} {...props}>{children}</a>;
                                `,
                                '@/actions/App/Http/Controllers/PropertyController': `
                                    export const show = (id) => ({ url: '/properties/' + id });
                                    export const create = () => ({ url: '/properties/create' });
                                `,
                                '@/components/RiskPriorityPanel': `
                                    import React from 'react';
                                    export function RiskPriorityPanel({ propertyId, onPrioritiesChange }) {
                                        React.useEffect(() => {
                                            if (propertyId === 2) {
                                                window.priorityUpdateCount = (window.priorityUpdateCount || 0) + 1;
                                                onPrioritiesChange([{ title: 'Property 2 only priority' }]);
                                            }
                                        }, [onPrioritiesChange, propertyId]);
                                        return <div><h3>Risk Priorities</h3><p>Advisory for property {propertyId}</p></div>;
                                    }
                                `,
                                '@/components/charts/PriorityRiskMap': `
                                    import React from 'react';
                                    export function PriorityRiskMap({ siteId, priorityItems }) {
                                        const priorities = priorityItems.map((item) => item.title).join(', ');
                                        return <p>Map for property {siteId}{priorities ? ': ' + priorities : ''}</p>;
                                    }
                                `,
                                '@/layouts/app-layout': `
                                    import React from 'react';
                                    export default function AppLayout({ children }) {
                                        return <div>{children}</div>;
                                    }
                                `,
                            };

                            return {
                                contents: modules[importPath],
                                loader: 'tsx',
                                resolveDir: root,
                            };
                        },
                    );
                },
            },
        ],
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
            viewport: { width: 1280, height: 900 },
        });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}`);

        const propertySearch = page.getByRole('searchbox', {
            name: 'Find a property',
        });
        const statusFilter = page.getByLabel('Filter by advisory status');
        await page.getByRole('heading', { name: 'Alpha Property' }).waitFor();
        await page.getByText('Advisory for property 1').waitFor();

        await propertySearch.fill('beta.example');
        await page
            .getByRole('status')
            .filter({
                hasText: '1 property found for search “beta.example”. Showing Beta Property.',
            })
            .waitFor();
        await page.getByRole('button', { name: /Beta Property/ }).waitFor();
        assert.equal(
            await page.getByRole('button', { name: /Alpha Property/ }).count(),
            0,
        );
        await page.getByRole('heading', { name: 'Beta Property' }).waitFor();
        await page.getByText('Advisory for property 2').waitFor();
        const priorityUpdateCount = await page.evaluate(() => window.priorityUpdateCount);
        assert.ok(priorityUpdateCount > 0);
        await page.waitForTimeout(100);
        assert.equal(await page.evaluate(() => window.priorityUpdateCount), priorityUpdateCount);

        await propertySearch.fill('');
        await page.getByRole('status').filter({
            hasText: 'Search cleared. 5 properties found. Showing Alpha Property.',
        }).waitFor();
        await page.getByRole('heading', { name: 'Alpha Property' }).waitFor();
        await propertySearch.fill('beta.example');
        await page.getByRole('button', { name: /Beta Property/ }).waitFor();

        await statusFilter.selectOption('failed');
        await propertySearch.fill('does-not-exist');
        await page.getByText('No properties match the current filters.').waitFor();
        assert.equal(
            await page.getByText('No properties match the current filters.').count(),
            1,
        );
        await page.getByRole('button', { name: 'Clear all filters' }).waitFor();
        await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
        assert.equal(await propertySearch.inputValue(), '');
        assert.equal(await statusFilter.inputValue(), 'all');
        assert.equal(await propertySearch.evaluate((element) => document.activeElement === element), true);
        await page.getByRole('status').filter({
            hasText: 'Filters cleared. 5 properties found. Showing Alpha Property.',
        }).waitFor();

        const betaPropertyButton = page.getByRole('button', {
            name: /Beta Property/,
        });
        await betaPropertyButton.focus();
        await page.keyboard.press('Enter');
        assert.equal(
            await betaPropertyButton.getAttribute('aria-pressed'),
            'true',
        );

        await page.getByRole('tab', { name: 'Page risk map' }).click();
        await page.getByText('Map for property 2: Property 2 only priority').waitFor();
        await betaPropertyButton.click();
        await page.getByText('Map for property 2: Property 2 only priority').waitFor();
        await page.getByRole('tab', { name: 'Risk priorities' }).click();
        await page.getByText('Advisory for property 2').waitFor();

        for (const [status, propertyName] of [
            ['pending', 'Alpha Property'],
            ['processing', 'Gamma Property'],
            ['completed', 'Delta Property'],
            ['failed', 'Epsilon Property'],
            ['not-generated', 'Beta Property'],
        ]) {
            const label = status === 'not-generated' ? 'Not generated' : status[0].toUpperCase() + status.slice(1);
            await statusFilter.selectOption(status);
            await page.getByRole('button', { name: new RegExp(propertyName) }).waitFor();
            assert.equal(await page.getByRole('button', { name: /Property/ }).count(), 1);
            await page.getByRole('status').filter({
                hasText: `1 property found for advisory status ${label}. Showing ${propertyName}.`,
            }).waitFor();
            if (status === 'pending') {
                await page.getByRole('tab', { name: 'Page risk map' }).click();
                const selectedMap = page.getByText('Map for property 1');
                await selectedMap.waitFor();
                assert.equal(await selectedMap.textContent(), 'Map for property 1');
                await page.getByRole('tab', { name: 'Risk priorities' }).click();
            }
        }

        await statusFilter.selectOption('all');
        await page.getByRole('status').filter({
            hasText: 'Advisory status filter cleared. 5 properties found. Showing Beta Property.',
        }).waitFor();
        await statusFilter.selectOption('not-generated');
        await propertySearch.fill('beta.example');
        await page.getByRole('button', { name: /Beta Property/ }).waitFor();
        await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
        assert.equal(await propertySearch.inputValue(), '');
        assert.equal(await statusFilter.inputValue(), 'all');
        await page.getByRole('heading', { name: 'Beta Property' }).waitFor();
        await page.getByRole('tab', { name: 'Page risk map' }).click();
        await page.getByText('Map for property 2: Property 2 only priority').waitFor();
        await page.getByRole('tab', { name: 'Risk priorities' }).click();

        await page.getByRole('heading', { name: 'Beta Property' }).waitFor();

        await page.setViewportSize({ width: 320, height: 700 });
        const statusBounds = await statusFilter.boundingBox();
        assert.ok(statusBounds.x + statusBounds.width <= 320);
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
