const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('closing a scan overview restores focus and a late response does not reopen it', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Scans from './resources/js/pages/scans/index';
                window.fetch = () => new Promise((resolve) => {
                    window.resolveOverview = () => resolve(new Response(JSON.stringify({
                        severityBreakdown: [], lighthouseAverages: null,
                        pdfStats: {total: 0, violations: 0}, screenReaderViolations: 0
                    }), {status: 200}));
                });
                const property = {id: 1, name: 'Example', base_url: 'https://example.test'};
                createRoot(document.getElementById('root')).render(<Scans properties={[property]}
                    filters={{search: '', property: 'all', status: 'all'}}
                    propertyPagination={{total: 1, current_page: 1, last_page: 1, prev_page_url: null, next_page_url: null}}
                    scans={{data: [{
                    id: 1, status: 'completed', pages_scanned: 1, pages_discovered: 1, total_violations: 0,
                    created_at: '2025-01-02T00:00:00Z', target_url: null, scan_journey_id: null, property, canDelete: false
                }], total: 1}} />);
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
                                    ? "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }"
                                    : "import React, {useState} from 'react'; export const Head = () => null; export const Link = ({children}) => <>{children}</>; export const router = {}; export const usePoll = () => ({start() {}, stop() {}}); export function useForm(initial) { const [data, setData] = useState(initial); return {data, setData, post() {}, processing: false, errors: {}}; }",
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
        const opener = page.getByRole('button', { name: 'Overview' });
        await opener.click();
        const dialog = page.getByRole('dialog');
        await dialog.waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.waitForFunction(
            () => document.activeElement?.textContent?.trim() === 'Overview',
        );
        await page.evaluate(() => window.resolveOverview());
        await page.waitForTimeout(100);
        assert.equal(await dialog.count(), 0);
        assert.equal(
            await opener.evaluate(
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
