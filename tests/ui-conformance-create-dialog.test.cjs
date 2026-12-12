const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('conformance report form opens in a dialog and returns focus to its trigger', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Index from './resources/js/pages/conformance-reports/index';
                createRoot(document.getElementById('root')).render(<Index today="2026-01-01"
                    properties={[{id: 1, name: 'Main site', base_url: 'https://example.com'}]}
                    reports={{data: [], current_page: 1, last_page: 1, next_page_url: null, prev_page_url: null}} />);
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
                            export const Link = ({children}) => <>{children}</>;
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
        assert.match(
            await dialog.getAttribute('aria-describedby'),
            /\S/,
        );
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
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
