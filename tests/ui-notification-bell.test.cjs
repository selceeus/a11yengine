const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('completed activities appear in the dropdown and new ones are announced once', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { NotificationBell } from './resources/js/components/notification-bell';
                window.items = [{
                    id: 'existing', type: 'ActivityCompletedNotification',
                    data: {title: 'Audit report completed', description: 'Example audit'},
                    read_at: null, created_at: new Date().toISOString()
                }];
                window.fetchCount = 0;
                window.fetch = async () => {
                    window.fetchCount++;
                    return {ok: true, json: async () => ({data: window.items})};
                };
                window.setInterval = (callback) => { window.refreshNotifications = callback; return 1; };
                window.clearInterval = () => {};
                createRoot(document.getElementById('root')).render(<NotificationBell />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [{
            name: 'mock-inertia',
            setup(build) {
                build.onResolve({ filter: /^@inertiajs\/react$/ }, () => ({
                    path: 'inertia',
                    namespace: 'test',
                }));
                build.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
                    contents: 'export const usePage = () => ({props: {auth: {agencyId: null}}});',
                    loader: 'js',
                }));
            },
        }],
        alias: { '@': path.join(root, 'resources', 'js') },
        jsx: 'automatic',
        bundle: true,
        write: false,
        format: 'iife',
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(`<div id="root"></div><script>${bundle.outputFiles[0].text}</script>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const button = page.getByRole('button', { name: 'Notifications, 1 unread' });
        await button.waitFor();
        assert.equal(await page.getByRole('status').textContent(), '');
        await button.click();
        await page.getByText('Audit report completed').waitFor();
        await page.getByText('Example audit').waitFor();
        await page.keyboard.press('Escape');

        await page.evaluate(() => {
            window.items.unshift({
                id: 'new', type: 'ActivityCompletedNotification',
                data: {title: 'Governance report completed', description: 'Report #1'},
                read_at: null, created_at: new Date().toISOString(),
            });
            window.refreshNotifications();
        });
        await page.getByRole('status').getByText('Governance report completed').waitFor();
        await page.evaluate(() => {
            window.statusMutations = 0;
            new MutationObserver(() => window.statusMutations++).observe(
                document.querySelector('[role="status"]'),
                { childList: true, characterData: true, subtree: true },
            );
            window.refreshNotifications();
        });
        await page.waitForFunction(() => window.fetchCount === 3);
        assert.equal(await page.evaluate(() => window.statusMutations), 0);
        await page.evaluate(() => {
            window.items.unshift({
                id: 'another', type: 'ActivityCompletedNotification',
                data: {title: 'Governance report completed', description: 'Report #2'},
                read_at: null, created_at: new Date().toISOString(),
            });
            window.refreshNotifications();
        });
        await page.getByRole('status').getByText('Report #2').waitFor();
        assert.ok(await page.evaluate(() => window.statusMutations) > 0);
        await page.getByRole('button', { name: 'Notifications, 3 unread' }).click();
        await page.getByText('Report #1', { exact: true }).waitFor();
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
});
