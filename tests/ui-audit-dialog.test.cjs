const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('audit filters update automatically, restore navigation, and preserve dialog focus', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Audits from './resources/js/pages/audits/index';
                const root = createRoot(document.getElementById('root'));
                window.renderAudits = (filters = {}, page = 1) => root.render(<Audits
                    audits={{data: [], total: 0, current_page: page, last_page: 2, prev_page_url: null, next_page_url: null}}
                    filters={{property_id: '', search: '', status: '', ...filters}}
                    properties={[{id: 1, name: 'Example property'}]} />);
                window.navigateAudits = (filters, page = 1) => {
                    window.dispatchEvent(new PopStateEvent('popstate'));
                    window.renderAudits(filters, page);
                    window.auditNavigate?.({detail: {page: {component: 'audits/index', props: {filters: {property_id: '', search: '', status: '', ...filters}}}}});
                };
                window.auditCalls = [];
                window.autoRespond = true;
                window.respondAudit = (index) => {
                    const {query, options} = window.auditCalls[index];
                    const filters = {property_id: '', search: '', status: '', ...query};
                    window.renderAudits(filters);
                    window.auditNavigate?.({detail: {page: {component: 'audits/index', props: {filters}}}});
                    options.onSuccess({props: {filters}});
                    options.onFinish();
                };
                window.renderAudits();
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
                    build.onLoad(
                        { filter: /.*/, namespace: 'test' },
                        (args) => ({
                            contents:
                                args.path === 'layout'
                                    ? "import React from 'react'; export default function Layout({children}) { return <>{children}</>; }"
                                    : "import React from 'react'; export const Head = () => null; export const Link = ({children}) => <>{children}</>; export const router = {on: (name, callback) => { window.auditNavigate = callback; return () => { window.auditNavigate = null; }; }, get: (url, query, options) => { window.auditCalls.push({url, query, options}); if (window.autoRespond) window.respondAudit(window.auditCalls.length - 1); }}; export const useForm = () => ({data: {property_id: '', title: ''}, setData() {}, post() {}, processing: false, errors: {}, reset() {}});",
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
        await page.getByText('No audits yet.', { exact: false }).waitFor();
        const search = page.getByRole('searchbox', { name: 'Search titles' });
        const status = page.getByRole('status');
        await search.fill('quarterly');
        await page.waitForTimeout(150);
        assert.equal(await page.evaluate(() => window.auditCalls.length), 0);
        await page.waitForFunction(() => window.auditCalls.length === 1);
        assert.deepEqual(
            await page.evaluate(() => window.auditCalls[0].query),
            {
                search: 'quarterly',
            },
        );
        await status.getByText('title: quarterly', { exact: false }).waitFor();
        await page.getByText('No audits match your filters.').waitFor();
        await page.getByLabel('Property', { exact: true }).click();
        await page.getByRole('option', { name: 'Example property' }).click();
        await page.waitForFunction(() => window.auditCalls.length === 2);
        assert.deepEqual(
            await page.evaluate(() => window.auditCalls[1].query),
            {
                property_id: '1',
                search: 'quarterly',
            },
        );
        await status
            .getByText('property: Example property', { exact: false })
            .waitFor();
        await search.fill('annual');
        await page.getByLabel('Status', { exact: true }).click();
        await page.getByRole('option', { name: 'Completed' }).click();
        await page.waitForFunction(() => window.auditCalls.length === 3);
        assert.deepEqual(
            await page.evaluate(() => window.auditCalls[2].query),
            {
                property_id: '1',
                search: 'annual',
                status: 'completed',
            },
        );
        await status.getByText('status: completed', { exact: false }).waitFor();
        await page.waitForTimeout(450);
        assert.equal(await page.evaluate(() => window.auditCalls.length), 3);

        await search.fill('not submitted');
        await page.getByRole('button', { name: 'Clear filters' }).click();
        await page.waitForFunction(() => window.auditCalls.length === 4);
        assert.deepEqual(
            await page.evaluate(() => window.auditCalls[3].query),
            {},
        );
        await page.getByText('No audits yet.', { exact: false }).waitFor();
        await status
            .getByText('No filters applied.', { exact: false })
            .waitFor();
        assert.equal(
            await search.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
        await page.waitForTimeout(450);
        assert.equal(await page.evaluate(() => window.auditCalls.length), 4);

        await search.fill('discarded');
        await page.evaluate(() =>
            window.navigateAudits({ search: 'restored', status: 'failed' }, 2),
        );
        await page.waitForFunction(
            () => document.querySelector('#audit-search').value === 'restored',
        );
        await status.getByText('status: failed', { exact: false }).waitFor();
        await status.getByText('Page 2 of 2', { exact: false }).waitFor();
        await page.waitForTimeout(450);
        assert.equal(await page.evaluate(() => window.auditCalls.length), 4);

        await page.evaluate(() =>
            window.navigateAudits({ search: 'forward', status: 'pending' }),
        );
        await page.waitForFunction(
            () => document.querySelector('#audit-search').value === 'forward',
        );
        await status.getByText('status: pending', { exact: false }).waitFor();
        await page.evaluate(() =>
            window.navigateAudits({ search: 'restored', status: 'failed' }, 2),
        );
        await page.waitForFunction(
            () => document.querySelector('#audit-search').value === 'restored',
        );

        await page.evaluate(() => {
            window.autoRespond = false;
        });
        await page.getByLabel('Property', { exact: true }).click();
        await page.getByRole('option', { name: 'Example property' }).click();
        await page.waitForFunction(() => window.auditCalls.length === 5);
        await search.fill('new typing');
        await page.evaluate(() => window.respondAudit(4));
        await page.waitForFunction(
            () =>
                document.querySelector('#audit-search').value === 'new typing',
        );
        await page.waitForFunction(() => window.auditCalls.length === 6);
        assert.deepEqual(
            await page.evaluate(() => window.auditCalls[5].query),
            {
                property_id: '1',
                search: 'new typing',
                status: 'failed',
            },
        );
        assert.equal(
            await page.evaluate(() => window.auditCalls[5].options.replace),
            true,
        );
        await page.evaluate(() => window.respondAudit(5));
        await status.getByText('title: new typing', { exact: false }).waitFor();

        await page.getByLabel('Status', { exact: true }).click();
        await page.getByRole('option', { name: 'Completed' }).click();
        await page.waitForFunction(() => window.auditCalls.length === 7);
        await search.fill('newer search');
        await page.waitForFunction(() => window.auditCalls.length === 8);
        await page.evaluate(() => window.respondAudit(6));
        await page.waitForFunction(
            () =>
                document.querySelector('#audit-search').value ===
                'newer search',
        );
        assert.deepEqual(
            await page.evaluate(() => window.auditCalls[7].query),
            {
                property_id: '1',
                search: 'newer search',
                status: 'completed',
            },
        );
        await page.evaluate(() => window.respondAudit(7));
        await status
            .getByText('title: newer search', { exact: false })
            .waitFor();

        const trigger = page.getByRole('button', { name: 'Generate audit' });
        await trigger.focus();
        await trigger.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Generate Audit' });
        await dialog.waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.waitForFunction(
            () =>
                document.activeElement?.textContent?.trim() ===
                'Generate audit',
        );
        assert.equal(
            await trigger.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
