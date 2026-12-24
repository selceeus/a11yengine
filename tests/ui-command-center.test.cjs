const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { compile } = require('@tailwindcss/node');
const { Scanner } = require('@tailwindcss/oxide');
const { chromium } = require('../crawler/node_modules/playwright');

test('command center supports keyboard, voice, scoped searches and reviewed scans', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { CommandCenter } from './resources/js/components/command-center';
                createRoot(document.getElementById('root')).render(<main><button>Background</button><CommandCenter /></main>);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
    });

    await test('header places command center between search and notifications at narrow widths', async () => {
        const root = path.resolve(__dirname, '..');
        const sources = [
            'app-sidebar-header.tsx', 'global-search.tsx', 'command-center.tsx',
            'ui/button.tsx', 'ui/breadcrumb.tsx', 'ui/dialog.tsx',
        ];
        const scanner = new Scanner({ sources: [] });
        const candidates = scanner.scanFiles(sources.map((name) => ({
            content: fs.readFileSync(path.join(root, 'resources', 'js', 'components', name), 'utf8'),
            extension: 'tsx',
        })));
        const tailwind = await compile('@import "tailwindcss" source(none);', { base: root, onDependency() {} });
        const css = tailwind.build(candidates);
        const bundle = await esbuild.build({
            stdin: {
                contents: `
                    import React from 'react';
                    import { createRoot } from 'react-dom/client';
                    import { AppSidebarHeader } from './resources/js/components/app-sidebar-header';
                    createRoot(document.getElementById('root')).render(<AppSidebarHeader breadcrumbs={[{ title: 'Dashboard', href: '/' }]} />);
                `,
                resolveDir: root,
                loader: 'tsx',
            },
            plugins: [{
                name: 'header-test-dependencies',
                setup(build) {
                    build.onResolve({ filter: /^@inertiajs\/react$/ }, () => ({ path: 'inertia', namespace: 'test' }));
                    build.onResolve({ filter: /^@\/components\/ui\/sidebar$/ }, () => ({ path: 'sidebar', namespace: 'test' }));
                    build.onResolve({ filter: /^@\/components\/notification-bell$/ }, () => ({ path: 'notifications', namespace: 'test' }));
                    build.onLoad({ filter: /.*/, namespace: 'test' }, (args) => {
                        if (args.path === 'inertia') return {
                            contents: `import React from 'react'; export const usePage = () => ({ props: { auth: { user: { id: 1 } } } }); export const router = { visit() {} }; export const Link = ({ children, ...props }) => <a {...props}>{children}</a>;`,
                            loader: 'jsx',
                            resolveDir: root,
                        };
                        const label = args.path === 'sidebar' ? 'Toggle sidebar' : 'Notifications';
                        const name = args.path === 'sidebar' ? 'SidebarTrigger' : 'NotificationBell';
                        return { contents: `import React from 'react'; export const ${name} = () => <button type="button">${label}</button>;`, loader: 'jsx', resolveDir: root };
                    });
                },
            }],
            alias: { '@': path.join(root, 'resources', 'js') },
            bundle: true,
            write: false,
            format: 'iife',
        });
        const server = http.createServer((request, response) => {
            response.setHeader('Content-Type', 'text/html');
            response.end(`<html lang="en"><head><title>Header test</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`);
        });
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        let browser;
        try {
            browser = await chromium.launch({ headless: true });
            const page = await browser.newPage({ viewport: { width: 320, height: 720 } });
            await page.route('**/api/command-center/conversations', (route) => route.fulfill({ json: [] }));
            await page.goto(`http://127.0.0.1:${server.address().port}`);
            const search = page.getByRole('button', { name: 'Open search' });
            const launcher = page.getByRole('button', { name: 'Command center' });
            const notifications = page.getByRole('button', { name: 'Notifications' });
            const positions = await Promise.all([search, launcher, notifications].map((item) => item.boundingBox()));
            assert.ok(positions[0].x + positions[0].width <= positions[1].x);
            assert.ok(positions[1].x + positions[1].width <= positions[2].x);
            assert.ok(positions[2].x + positions[2].width <= 320);
            assert.ok(positions[1].width >= 44 && positions[1].height >= 44);
            await search.focus();
            await page.keyboard.press('Tab');
            assert.equal(await launcher.evaluate((node) => node === document.activeElement), true);
            await page.keyboard.press('Tab');
            assert.equal(await notifications.evaluate((node) => node === document.activeElement), true);
            await page.setViewportSize({ width: 320, height: 480 });
            await launcher.click();
            await page.getByRole('dialog', { name: 'Command center' }).waitFor();
            const voiceBox = await page.getByRole('button', { name: 'Use voice' }).boundingBox();
            assert.ok(voiceBox.y >= 0 && voiceBox.y + voiceBox.height <= 480);
            await page.keyboard.press('Escape');
            assert.equal(await launcher.evaluate((node) => node === document.activeElement), true);
            await search.focus();
            await page.keyboard.press('Control+Shift+K');
            await page.getByRole('dialog', { name: 'Command center' }).waitFor();
            assert.equal(await page.getByRole('dialog', { name: 'Search', exact: true }).count(), 0);
            await page.keyboard.press('Escape');
            assert.equal(await search.evaluate((node) => node === document.activeElement), true);
        } finally {
            if (browser) await browser.close();
            await new Promise((resolve) => server.close(resolve));
        }
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(`<html lang="en"><head><title>Command center test</title><meta name="csrf-token" content="test"></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({ viewport: { width: 320, height: 720 } });
        const keys = [];
        let releaseQuery;
        const delayedQuery = new Promise((resolve) => { releaseQuery = resolve; });
        let delayProperties = false;
        let releaseMessage;
        const delayedMessage = new Promise((resolve) => { releaseMessage = resolve; });
        await page.addInitScript(() => {
            window.voiceText = 'Recognized question';
            window.voiceStarts = 0;
            window.SpeechRecognition = class {
                start() {
                    window.voiceStarts++;
                    if (window.voiceError) {
                        setTimeout(() => {
                            this.onerror?.({ error: window.voiceError });
                            this.onend?.();
                        }, 0);
                        return;
                    }
                    const onresult = this.onresult;
                    window.finishVoice = () => {
                        onresult({ resultIndex: 0, results: [[{ transcript: window.voiceText }]] });
                        this.onend?.();
                    };
                    if (!window.holdVoice) setTimeout(window.finishVoice, 0);
                }
                stop() { this.onend?.(); }
            };
        });
        await page.route('**/api/command-center/**', async (route) => {
            const request = route.request();
            const url = new URL(request.url());
            if (url.pathname.endsWith('/conversations')) {
                await route.fulfill({ json: [] });
            } else if (url.pathname.endsWith('/messages')) {
                await delayedMessage;
                await route.fulfill({ json: {
                    id: 1, title: 'Recognized question', messages: [
                        { id: 1, role: 'user', status: 'completed', content: 'Recognized question', sources: null },
                        { id: 2, role: 'assistant', status: 'pending', content: null, sources: null },
                    ],
                } });
            } else if (url.pathname.endsWith('/conversations/1')) {
                await route.fulfill({ json: {
                    id: 1, title: 'Recognized question', messages: [
                        { id: 1, role: 'user', status: 'completed', content: 'Recognized question', sources: null },
                        { id: 2, role: 'assistant', status: 'completed', content: 'Answer ready', sources: [] },
                    ],
                } });
            } else if (url.pathname.endsWith('/query')) {
                if (delayProperties) {
                    delayProperties = false;
                    await delayedQuery;
                }
                await route.fulfill({ json: { results: [{ id: 1, name: 'Example property', base_url: 'https://example.test', url: '/properties/1' }], has_more: false } });
            } else if (url.pathname.endsWith('/preview')) {
                await route.fulfill({ json: {
                    property_id: 1, name: 'Example property', base_url: 'https://example.test',
                    settings: { max_pages: 10, max_depth: 2, discover_sitemap: true, wcag_version: 'wcag22', include_patterns: ['/include/*'], exclude_patterns: ['/private/*'], ordered_urls: ['/first'] },
                    fingerprint: 'a'.repeat(64),
                } });
            } else if (url.pathname.endsWith('/scans') && request.method() === 'POST') {
                keys.push(request.postDataJSON().request_key);
                if (keys.length === 1) {
                    await route.fulfill({ status: 409, json: { message: 'This request may already have started. Check the scans list before trying again.' } });
                } else {
                    await route.fulfill({ json: { id: 7, status: 'pending', url: '/scans/7' } });
                }
            } else {
                await route.fulfill({ json: { id: 7, status: 'completed', url: '/scans/7' } });
            }
        });
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const background = page.getByRole('button', { name: 'Background' });
        await background.focus();
        await page.keyboard.press('Control+Shift+K');
        const dialog = page.getByRole('dialog', { name: 'Command center' });
        await dialog.waitFor();
        const question = page.getByLabel('Your question');
        const voice = page.getByRole('button', { name: 'Use voice' });
        assert.equal(await voice.evaluate((node) => node === document.activeElement), true);
        assert.equal(await voice.evaluate((node) => Boolean(node.compareDocumentPosition(document.querySelector('textarea')) & Node.DOCUMENT_POSITION_FOLLOWING)), true);
        await voice.click();
        await page.waitForFunction(() => document.querySelector('textarea')?.value === 'Recognized question');
        assert.equal(await question.inputValue(), 'Recognized question');
        await page.evaluate(() => { window.voiceError = 'not-allowed'; });
        await voice.click();
        await page.getByRole('alert').getByText(/not-allowed/).waitFor();
        assert.equal(await question.inputValue(), 'Recognized question');
        await page.evaluate(() => { window.voiceError = ''; });
        await page.getByRole('button', { name: 'Send question' }).click();
        await question.fill('Next draft');
        releaseMessage();
        await page.getByText('Answer ready', { exact: true }).waitFor();
        assert.equal(await question.inputValue(), 'Next draft');
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(await background.evaluate((node) => node === document.activeElement), true);

        await page.getByRole('button', { name: 'Command center' }).click();
        await page.getByRole('button', { name: 'Find', exact: true }).click();
        assert.equal(await voice.getAttribute('aria-disabled'), 'false');
        await page.evaluate(() => { window.voiceText = 'Example property'; });
        await voice.click();
        await page.waitForFunction(() => document.querySelector('input[id$="-search"]')?.value === 'Example property');
        delayProperties = true;
        await page.getByRole('button', { name: 'Find records' }).click();
        await page.getByLabel('Dataset').selectOption('active_issues');
        assert.equal(await voice.getAttribute('aria-disabled'), 'true');
        await page.getByText('Voice input is available when finding properties.', { exact: false }).waitFor();
        const starts = await page.evaluate(() => window.voiceStarts);
        await voice.dispatchEvent('click');
        assert.equal(await page.evaluate(() => window.voiceStarts), starts);
        releaseQuery();
        await page.waitForTimeout(100);
        assert.equal(await page.getByText('Example property', { exact: true }).count(), 0);

        await page.getByRole('button', { name: 'Do', exact: true }).click();
        await page.evaluate(() => { window.voiceText = 'show properties'; });
        await voice.click();
        await page.waitForFunction(() => document.querySelector('[cmdk-input]')?.value === 'show properties');
        await page.evaluate(() => { window.holdVoice = true; window.voiceText = 'Stale speech'; });
        await voice.click();
        await page.getByRole('button', { name: 'Stop listening' }).waitFor();
        await page.getByRole('button', { name: 'Ask', exact: true }).click();
        await page.getByRole('status').getByText('Listening stopped.', { exact: true }).waitFor();
        await page.evaluate(() => window.finishVoice());
        assert.equal(await question.inputValue(), 'Next draft');
        await page.getByRole('button', { name: 'Do', exact: true }).click();
        await page.getByLabel('Search commands').fill('start standard scan');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await page.getByLabel('Property', { exact: true }).selectOption('1');
        await page.getByRole('button', { name: 'Review scan' }).click();
        await page.getByText('/private/*', { exact: true }).waitFor();
        await page.getByText('/include/*', { exact: true }).waitFor();
        await page.getByText('/first', { exact: true }).waitFor();
        await page.getByRole('button', { name: 'Confirm and start scan' }).click();
        await page.getByRole('alert').getByText(/may already have started/).waitFor();
        await page.getByRole('button', { name: 'Confirm and start scan' }).click();
        await page.getByText('Scan #7: pending', { exact: true }).waitFor();
        assert.equal(keys.length, 2);
        assert.equal(keys[0], keys[1]);
        await page.getByText('Start standard scan', { exact: true }).click();
        await page.getByLabel('Property', { exact: true }).waitFor();
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
});
