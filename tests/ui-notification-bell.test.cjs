const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

async function buildBellBundle(contents) {
    const root = path.resolve(__dirname, '..');
    return esbuild.build({
        stdin: {
            contents,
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
                        contents:
                            'export const usePage = () => ({props: {auth: {agencyId: null}}});',
                        loader: 'js',
                    }));
                },
            },
        ],
        alias: { '@': path.join(root, 'resources', 'js') },
        jsx: 'automatic',
        bundle: true,
        write: false,
        format: 'iife',
    });
}

test('completed activities appear in the dropdown and new ones are announced once', async () => {
    const bundle = await buildBellBundle(`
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
            `);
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
        const button = page.getByRole('button', {
            name: 'Notifications, 1 unread',
        });
        await button.waitFor();
        assert.equal(await page.getByRole('status').textContent(), '');
        await button.click();
        await page.getByText('Audit report completed').waitFor();
        await page.getByText('Example audit').waitFor();
        await page.keyboard.press('Escape');

        await page.evaluate(() => {
            window.items.unshift({
                id: 'new',
                type: 'ActivityCompletedNotification',
                data: {
                    title: 'Governance report completed',
                    description: 'Report #1',
                },
                read_at: null,
                created_at: new Date().toISOString(),
            });
            window.refreshNotifications();
        });
        await page
            .getByRole('status')
            .getByText('Governance report completed')
            .waitFor();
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
                id: 'another',
                type: 'ActivityCompletedNotification',
                data: {
                    title: 'Governance report completed',
                    description: 'Report #2',
                },
                read_at: null,
                created_at: new Date().toISOString(),
            });
            window.refreshNotifications();
        });
        await page.getByRole('status').getByText('Report #2').waitFor();
        assert.ok((await page.evaluate(() => window.statusMutations)) > 0);
        await page
            .getByRole('button', { name: 'Notifications, 3 unread' })
            .click();
        await page.getByText('Report #1', { exact: true }).waitFor();
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
});

test('read status is saved with the current token and persists across views', async () => {
    const bundle = await buildBellBundle(`
            import React from 'react';
            import { createRoot } from 'react-dom/client';
            import { NotificationBell } from './resources/js/components/notification-bell';
            document.cookie = 'XSRF-TOKEN=current%2Btoken; path=/';
            window.items = ['first', 'second'].map(id => ({
                id, type: 'ActivityCompletedNotification',
                data: {title: id}, read_at: null, created_at: new Date().toISOString(),
            }));
            window.failWrites = true;
            window.holdWrite = false;
            window.getCount = 0;
            window.fetch = async (url, options = {}) => {
                if (!options.method) {
                    window.getCount++;
                    const snapshot = structuredClone(window.items);
                    if (window.holdGet) await new Promise(resolve => window.finishGet = resolve);
                    return {ok: true, json: async () => ({data: snapshot})};
                }
                window.lastToken = options.headers['X-XSRF-TOKEN'];
                if (window.holdWrite) await new Promise(resolve => window.finishWrite = resolve);
                if (window.failWrites || window.lastToken !== 'current+token') {
                    return {ok: false, status: 419};
                }
                window.items.forEach(item => {
                    if (url.endsWith('read-all') || url.includes('/' + item.id + '/')) {
                        item.read_at = new Date().toISOString();
                    }
                });
                return {ok: true};
            };
            window.setInterval = callback => { window.refreshNotifications = callback; return 1; };
            window.clearInterval = () => {};
            let root;
            window.navigate = () => {
                if (root) root.unmount();
                root = createRoot(document.getElementById('root'));
                root.render(<NotificationBell />);
            };
            window.navigate();
        `);
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(
            `<meta name="csrf-token" content="stale-token"><div id="root"></div><script>${bundle.outputFiles[0].text}</script>`,
        );
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const unread = page.getByRole('button', {
            name: 'Notifications, 2 unread',
        });
        await unread.click();
        await page.getByRole('menuitem', { name: /first/ }).click();
        await page
            .getByRole('alert')
            .getByText('Unable to mark notification as read. Please try again.')
            .waitFor();
        await unread.waitFor();
        assert.equal(
            await page.evaluate(() => window.lastToken),
            'current+token',
        );

        await page.evaluate(() => {
            window.failWrites = false;
            window.holdWrite = true;
        });
        await unread.click();
        await page.getByRole('menuitem', { name: /first/ }).click();
        await page.waitForFunction(
            () => typeof window.finishWrite === 'function',
        );
        const getCount = await page.evaluate(() => window.getCount);
        await page.evaluate(() => window.navigate());
        await page.waitForTimeout(100);
        assert.equal(await page.evaluate(() => window.getCount), getCount);
        await page.evaluate(() => {
            window.holdWrite = false;
            window.finishWrite();
        });
        const oneUnread = page.getByRole('button', {
            name: 'Notifications, 1 unread',
        });
        await oneUnread.waitFor();
        await page.evaluate(() => window.navigate());
        await oneUnread.waitFor();

        await page.evaluate(() => {
            window.failWrites = true;
        });
        await oneUnread.click();
        await page.getByRole('menuitem', { name: 'Mark all read' }).click();
        await page
            .getByRole('alert')
            .getByText(
                'Unable to mark notifications as read. Please try again.',
            )
            .waitFor();
        await oneUnread.waitFor();
        await page.evaluate(() => {
            window.failWrites = false;
            window.holdGet = true;
            window.staleRefresh = window.refreshNotifications();
        });
        await page.waitForFunction(
            () => typeof window.finishGet === 'function',
        );
        await page.evaluate(() => {
            window.holdGet = false;
        });
        await oneUnread.click();
        await page.getByRole('menuitem', { name: 'Mark all read' }).click();
        await page
            .getByRole('button', { name: 'Notifications', exact: true })
            .waitFor();
        await page.evaluate(async () => {
            window.finishGet();
            await window.staleRefresh;
        });
        await page
            .getByRole('button', { name: 'Notifications', exact: true })
            .waitFor();
        await page.evaluate(() => window.navigate());
        await page
            .getByRole('button', { name: 'Notifications', exact: true })
            .waitFor();
        assert.equal(
            await page.evaluate(() =>
                window.items.every((item) => item.read_at !== null),
            ),
            true,
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
});
