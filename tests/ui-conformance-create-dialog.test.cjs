const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('conformance report dialog and filters remain usable', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React, { useEffect, useState } from 'react';
                import { createRoot } from 'react-dom/client';
                import Index from './resources/js/pages/conformance-reports/index';
                function App() {
                    const [filters, setFilters] = useState({search: '', property_id: '', status: ''});
                    const [reports, setReports] = useState({data: [], total: 0, current_page: 1, last_page: 2, next_page_url: '/?page=2', prev_page_url: null});
                    window.updateReports = (query) => {
                        const {page = '1', ...filters} = query;
                        const currentPage = Number(page);
                        setFilters({search: '', property_id: '', status: '', ...filters});
                        setReports((current) => ({...current, total: 0, current_page: currentPage, next_page_url: currentPage === 1 ? '/?page=2' : null, prev_page_url: currentPage === 2 ? '/?page=1' : null}));
                    };
                    window.nextPage = () => setReports((current) => ({...current, current_page: 2, next_page_url: null, prev_page_url: '/?page=1'}));
                    useEffect(() => {
                        const restore = () => window.updateReports(Object.fromEntries(new URLSearchParams(location.search)));
                        window.addEventListener('popstate', restore);
                        return () => window.removeEventListener('popstate', restore);
                    }, []);
                    return <Index today="2026-01-01" filters={filters}
                        properties={[{id: 1, name: 'Main site', base_url: 'https://example.com'}]}
                        reports={reports} />;
                }
                createRoot(document.getElementById('root')).render(<App />);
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
                            filter: /^@\/actions\/App\/Http\/Controllers\/ConformanceReportController$/,
                        },
                        () => ({ path: 'route', namespace: 'test' }),
                    );
                    build.onLoad(
                        { filter: /.*/, namespace: 'test' },
                        (args) => {
                            if (args.path === 'layout')
                                return {
                                    contents:
                                        "import React from 'react'; export default function Layout({children}) { return <>{children}</>; }",
                                    loader: 'jsx',
                                    resolveDir: root,
                                };
                            if (args.path === 'route')
                                return {
                                    contents:
                                        'const route = {url: () => "/"}; export default {index: route, store: route, show: route};',
                                    loader: 'js',
                                };
                            return {
                                loader: 'jsx',
                                resolveDir: root,
                                contents: `
                            import React, { useState } from 'react';
                            export const Head = () => null;
                            export const Link = ({children, href, onClick, ...props}) => <a href={href} {...props} onClick={(event) => { onClick?.(event); event.preventDefault(); window.nextPage(); }}>{children}</a>;
                            window.filterRequests = [];
                            export const router = {get(url, query, options) {
                                window.filterRequests.push(query);
                                let cancelled = false;
                                const timer = setTimeout(() => {
                                    if (cancelled) return;
                                    const params = new URLSearchParams(query).toString();
                                    history.pushState({}, '', params ? '?' + params : '/');
                                    window.updateReports(query);
                                    options.onSuccess({props: {filters: {search: '', property_id: '', status: '', ...query}}});
                                    options.onFinish();
                                }, window.nextDelay || 10);
                                window.nextDelay = 0;
                                options.onCancelToken({cancel() { cancelled = true; clearTimeout(timer); options.onFinish(); }});
                            }};
                            export function useForm(initial) {
                                const [data, setData] = useState(initial);
                                return {data, setData: (key, value) => setData((current) => ({...current, [key]: value})), post() {}, transform() {}, processing: false, errors: {}};
                            }
                        `,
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
        await page.goto(`http://127.0.0.1:${server.address().port}`);

        assert.equal(
            await page.getByLabel('Product or service name').count(),
            0,
        );

        const trigger = page.getByRole('button', {
            name: 'Create a report',
            exact: true,
        });
        await trigger.focus();
        await page.keyboard.press('Enter');

        const dialog = page.getByRole('dialog', { name: 'Create a report' });
        await dialog.waitFor();
        assert.match(await dialog.getAttribute('aria-describedby'), /\S/);
        await dialog.getByLabel('Product or service name').waitFor();
        await dialog
            .getByRole('button', { name: 'Create draft report' })
            .waitFor();

        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.waitForFunction(
            () =>
                document.activeElement?.textContent?.trim() ===
                'Create a report',
        );

        await trigger.click();
        await dialog.waitFor();
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(
            await trigger.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );

        await page.getByLabel('Search reports').fill('Missing product');
        await page.waitForTimeout(100);
        assert.equal(
            await page.evaluate(() => window.filterRequests.length),
            0,
        );
        await page.waitForFunction(() => window.filterRequests.length === 1);
        await page
            .getByText('No conformance reports match your filters.')
            .waitFor();
        const status = page.getByRole('status').last();
        await page
            .getByText('0 reports found. Filters: search: Missing product.')
            .waitFor();
        assert.equal(
            await page
                .getByLabel('Search reports')
                .evaluate((element) => element === document.activeElement),
            true,
        );

        await page.getByLabel('Property', { exact: true }).click();
        await page.getByRole('option', { name: 'Main site' }).click();
        await page.waitForFunction(() => window.filterRequests.length === 2);
        await page
            .getByText(
                '0 reports found. Filters: search: Missing product; property: Main site.',
            )
            .waitFor();
        await page.getByLabel('Status', { exact: true }).click();
        await page.getByRole('option', { name: 'Published' }).click();
        await page.waitForFunction(() => window.filterRequests.length === 3);
        await page
            .getByText(
                '0 reports found. Filters: search: Missing product; property: Main site; status: published.',
            )
            .waitFor();
        assert.deepEqual(await page.evaluate(() => window.filterRequests[2]), {
            search: 'Missing product',
            property_id: '1',
            status: 'published',
        });
        assert.match(await status.textContent(), /status: published/);

        await page.getByLabel('Search reports').fill('Pending search');
        await page.goBack();
        await page.waitForFunction(
            () =>
                !document
                    .querySelector('#report-status')
                    ?.textContent.includes('Published'),
        );
        assert.equal(
            await page.getByLabel('Search reports').inputValue(),
            'Missing product',
        );
        assert.match(
            await page.getByLabel('Property', { exact: true }).textContent(),
            /Main site/,
        );
        await page
            .getByText(
                '0 reports found. Filters: search: Missing product; property: Main site.',
            )
            .waitFor();
        await page.waitForTimeout(450);
        assert.equal(
            await page.evaluate(() => window.filterRequests.length),
            3,
        );

        await page.evaluate(() => {
            window.nextDelay = 800;
        });
        await page.getByLabel('Status', { exact: true }).click();
        await page.getByRole('option', { name: 'Draft' }).click();
        await page.waitForFunction(() => window.filterRequests.length === 4);
        await page.getByLabel('Search reports').fill('New search');
        await page.waitForFunction(() => window.filterRequests.length === 5);
        await page
            .getByText(
                '0 reports found. Filters: search: New search; property: Main site; status: draft.',
            )
            .waitFor();
        await page.waitForTimeout(500);
        assert.equal(
            await page.getByLabel('Search reports').inputValue(),
            'New search',
        );
        assert.deepEqual(await page.evaluate(() => window.filterRequests[4]), {
            search: 'New search',
            property_id: '1',
            status: 'draft',
        });

        await page.getByLabel('Search reports').fill('Unsent search');
        await page.getByRole('link', { name: 'Next reports' }).click();
        await page.getByText('Page 2 of 2').waitFor();
        assert.equal(
            await page.getByLabel('Search reports').inputValue(),
            'New search',
        );
        await page.waitForTimeout(450);
        assert.equal(
            await page.evaluate(() => window.filterRequests.length),
            5,
        );

        await page.evaluate(() => {
            history.pushState(
                {},
                '',
                '/?page=1&search=New+search&property_id=1&status=draft',
            );
            window.dispatchEvent(new PopStateEvent('popstate'));
        });
        await page.getByText('Page 1 of 2').waitFor();
        assert.equal(
            await page
                .getByRole('heading', {
                    name: 'Accessibility Conformance Reports',
                })
                .evaluate((element) => element === document.activeElement),
            true,
        );

        await page.getByLabel('Search reports').fill('Unsent search');
        await page.getByRole('button', { name: 'Clear filters' }).click();
        await page.getByText('No conformance reports yet.').waitFor();
        assert.deepEqual(
            await page.evaluate(() => window.filterRequests[5]),
            {},
        );
        await page.waitForTimeout(450);
        assert.equal(
            await page.evaluate(() => window.filterRequests.length),
            6,
        );
        await page.getByText('0 reports found. All reports.').waitFor();
        assert.equal(await page.getByLabel('Search reports').inputValue(), '');
        assert.match(
            await page.getByLabel('Property', { exact: true }).textContent(),
            /All properties/,
        );
        assert.match(
            await page.getByLabel('Status', { exact: true }).textContent(),
            /All statuses/,
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
