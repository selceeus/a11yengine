const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('search returns focus to its button or shortcut opener', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { GlobalSearch } from './resources/js/components/global-search';
                createRoot(document.getElementById('root')).render(<><input aria-label="Outside" /><GlobalSearch /></>);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [
            {
                name: 'mock-inertia',
                setup(build) {
                    build.onResolve({ filter: /^@inertiajs\/react$/ }, () => ({
                        path: 'inertia',
                        namespace: 'test',
                    }));
                    build.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
                        contents: 'export const router = {visit() {}};',
                        loader: 'js',
                    }));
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
        const outside = page.getByLabel('Outside');
        const button = page.getByRole('button', { name: 'Open search' });
        const dialog = page.getByRole('dialog', { name: 'Search' });
        await outside.focus();
        await page.keyboard.press('Control+k');
        await dialog.waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.waitForFunction(
            () =>
                document.activeElement?.getAttribute('aria-label') ===
                'Outside',
        );
        assert.equal(
            await outside.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
        await button.click();
        await dialog.waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.waitForFunction(
            () =>
                document.activeElement?.getAttribute('aria-label') ===
                'Open search',
        );
        assert.equal(
            await button.evaluate(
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
