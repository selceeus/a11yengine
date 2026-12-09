const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { compile } = require('@tailwindcss/node');
const { Scanner } = require('@tailwindcss/oxide');
const { chromium } = require('../crawler/node_modules/playwright');

test('report sharing dialogs preserve sharing controls, keyboard focus and narrow-screen access', async () => {
    const root = path.resolve(__dirname, '..');
    const scanner = new Scanner({ sources: [] });
    const candidates = scanner.scanFiles(
        ['share-link-manager.tsx', 'ui/dialog.tsx', 'ui/button.tsx', 'ui/input.tsx'].map(
            (file) => ({
                content: fs.readFileSync(
                    path.join(root, 'resources', 'js', 'components', file),
                    'utf8',
                ),
                extension: 'tsx',
            }),
        ),
    );
    const tailwind = await compile('@import "tailwindcss" source(none);', {
        base: root,
        onDependency() {},
    });
    const css = tailwind.build(candidates);
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React, { useState } from 'react';
                import { createRoot } from 'react-dom/client';
                import { ShareLinkManager } from './resources/js/components/share-link-manager';
                function App() {
                    const [shareUrl, setShareUrl] = useState(null);
                    const [links, setLinks] = useState(Array.from({ length: 10 }, (_, index) => ({
                        id: index + 1, created_at: '2026-12-01', expires_at: null,
                        revoked_at: null, is_active: true, has_password: true,
                        view_count: index, max_views: 20,
                    })));
                    window.setShareUrl = setShareUrl;
                    window.revokeFirst = () => setLinks(previous => previous.map((link, index) =>
                        index === 0 ? { ...link, revoked_at: '2026-12-09', is_active: false } : link));
                    const params = new URLSearchParams(location.search);
                    return <main><h1>Report</h1><button>Background action</button>
                        <ShareLinkManager reportType={params.get('type') || 'audit'} reportId={1}
                            canCreate={!params.has('unavailable')} links={links} shareUrl={shareUrl}
                            defaultExpiryDate="2027-01-08" />
                    </main>;
                }
                createRoot(document.getElementById('root')).render(<App />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [{
            name: 'mock-sharing-requests',
            setup(build) {
                build.onResolve({ filter: /^@inertiajs\/react$/ }, () => ({
                    path: 'inertia', namespace: 'test',
                }));
                build.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
                    loader: 'js',
                    resolveDir: root,
                    contents: `
                        import { useState } from 'react';
                        export const router = {
                            delete(url, options) {
                                window.finishRevoke = () => { window.revokeFirst(); options.onSuccess(); };
                            }
                        };
                        export function useForm(initial) {
                            const [data, updateData] = useState(initial);
                            const [errors, setErrors] = useState({});
                            const [processing, setProcessing] = useState(false);
                            return {
                                data, errors, processing,
                                setData(key, value) {
                                    updateData(previous => typeof key === 'string'
                                        ? { ...previous, [key]: value } : key);
                                },
                                post(url, options) {
                                    setProcessing(true);
                                    window.submitted = data;
                                    window.finishShare = (error, shareUrl = 'https://example.test/shared/new-link') => {
                                        setProcessing(false);
                                        setErrors(error ? { password: error } : {});
                                        if (!error) {
                                            window.setShareUrl(shareUrl);
                                            options.onSuccess();
                                        }
                                    };
                                },
                            };
                        }
                    `,
                }));
            },
        }],
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(`<html lang="en"><head><title>Sharing test</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({ viewport: { width: 320, height: 480 } });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        const url = `http://127.0.0.1:${server.address().port}`;
        for (const type of ['audit', 'governance', 'conformance', 'statement']) {
            await page.goto(`${url}?type=${type}`);
            const noun = type === 'statement' ? 'statement' : 'report';
            const trigger = page.getByRole('button', { name: `Share ${noun}`, exact: true });
            const dialog = page.getByRole('dialog', { name: `Share this ${noun}` });
            assert.equal(await page.getByLabel('Expiry date (optional)').count(), 0);
            await trigger.focus();
            await page.keyboard.press('Enter');
            await dialog.waitFor();
            assert.equal(await page.getByRole('button', { name: 'Background action', includeHidden: true })
                .evaluate((node) => Boolean(node.closest('[aria-hidden="true"]'))), true);
            assert.match(await dialog.textContent(), /Anyone with the URL can view this read-only/);
            const title = dialog.getByRole('heading', { name: `Share this ${noun}` });
            assert.equal(await title.evaluate((node) => node === document.activeElement), true);
            assert.equal(await dialog.getByRole('button', { name: 'Close', exact: true })
                .evaluate((node) => {
                    const rect = node.getBoundingClientRect();
                    return rect.width >= 24 && rect.height >= 24;
                }), true);
            await dialog.getByLabel('Maximum views (optional)').fill('15');
            for (let index = 0; index < 20; index++) {
                await page.keyboard.press('Tab');
                assert.equal(await dialog.evaluate((node) => node.contains(document.activeElement)), true);
            }
            await page.keyboard.press('Shift+Tab');
            assert.equal(await dialog.evaluate((node) => node.contains(document.activeElement)), true);
            const lastRevoke = dialog.getByRole('button', { name: /Revoke link created/ }).last();
            await lastRevoke.focus();
            assert.equal(await lastRevoke.evaluate((node) => {
                const rect = node.getBoundingClientRect();
                return rect.top >= 0 && rect.bottom <= innerHeight;
            }), true);
            assert.equal(await dialog.evaluate((node) => {
                const rect = node.getBoundingClientRect();
                return rect.top >= 0 && rect.bottom <= innerHeight &&
                    rect.left >= 0 && rect.right <= innerWidth &&
                    node.scrollWidth <= node.clientWidth;
            }), true);
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden' });
            assert.equal(await trigger.evaluate((node) => node === document.activeElement), true);
            await page.keyboard.press('Space');
            await dialog.waitFor();
            assert.equal(await dialog.getByLabel('Maximum views (optional)').inputValue(), '15');
            await dialog.getByRole('button', { name: 'Close', exact: true }).click();
            await dialog.waitFor({ state: 'hidden' });
            assert.equal(await trigger.evaluate((node) => node === document.activeElement), true);
        }

        await page.goto(url);
        const trigger = page.getByRole('button', { name: 'Share report', exact: true });
        const dialog = page.getByRole('dialog', { name: 'Share this report' });
        await trigger.click();
        await dialog.getByLabel('Password (optional)', { exact: true }).fill('short');
        await dialog.getByRole('button', { name: 'Create share link', exact: true }).click();
        await page.evaluate(() => window.finishShare('Use at least 12 characters.'));
        const password = dialog.getByLabel('Password (optional)', { exact: true });
        await page.waitForFunction(() => document.activeElement?.getAttribute('aria-invalid') === 'true');
        assert.equal(await password.evaluate((node) => node === document.activeElement), true);
        assert.match(await password.getAttribute('aria-describedby'), /password-error/);
        await password.fill('a-long-share-password');
        await dialog.getByLabel('Maximum views (optional)').fill('15');
        await dialog.getByRole('button', { name: 'Create share link', exact: true }).click();
        assert.equal(await page.evaluate(() => window.submitted.max_views), '15');
        await page.evaluate(() => window.finishShare());
        const shareUrl = dialog.getByLabel('Share URL', { exact: true });
        await shareUrl.waitFor();
        assert.equal(await shareUrl.evaluate((node) => node === document.activeElement), true);
        assert.equal(await shareUrl.inputValue(), 'https://example.test/shared/new-link');
        await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
            configurable: true, value: { writeText: async (value) => { window.copiedUrl = value; } },
        }));
        await dialog.getByRole('button', { name: 'Copy link', exact: true }).click();
        assert.equal(await page.evaluate(() => window.copiedUrl), 'https://example.test/shared/new-link');
        assert.match(await dialog.getByRole('status').textContent(), /Share link copied/);
        await dialog.getByRole('button', { name: 'Dismiss', exact: true }).click();
        assert.equal(await dialog.getByRole('button', { name: 'Create share link', exact: true })
            .evaluate((node) => node === document.activeElement), true);

        await dialog.getByRole('button', { name: 'Create share link', exact: true }).click();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.evaluate(() => window.finishShare(undefined, 'https://example.test/shared/late-link'));
        await page.waitForTimeout(100);
        assert.equal(await trigger.evaluate((node) => node === document.activeElement), true);
        assert.equal(await dialog.count(), 0);
        await trigger.click();
        assert.equal(await dialog.getByRole('heading', { name: 'Share this report' })
            .evaluate((node) => node === document.activeElement), true);
        assert.equal(await dialog.getByLabel('Share URL', { exact: true }).inputValue(),
            'https://example.test/shared/late-link');
        page.once('dialog', (confirmation) => confirmation.accept());
        await dialog.getByRole('button', { name: /Revoke link created/ }).first().click();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.evaluate(() => window.finishRevoke());
        await page.waitForTimeout(100);
        assert.equal(await trigger.evaluate((node) => node === document.activeElement), true);
        await trigger.click();
        assert.match(await dialog.textContent(), /Revoked/);
        page.once('dialog', (confirmation) => confirmation.accept());
        await dialog.getByRole('button', { name: /Revoke link created/ }).first().click();
        await page.evaluate(() => window.finishRevoke());
        await page.waitForFunction(() => document.activeElement?.textContent === 'Existing links');
        assert.match(await dialog.getByRole('status').textContent(), /Share link revoked/);

        await dialog.getByRole('button', { name: 'Create share link', exact: true }).click();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.evaluate(() => window.finishShare('Use at least 12 characters.'));
        await page.waitForTimeout(100);
        assert.equal(await trigger.evaluate((node) => node === document.activeElement), true);
        await trigger.click();
        assert.equal(await dialog.getByRole('heading', { name: 'Share this report' })
            .evaluate((node) => node === document.activeElement), true);
        assert.match(await dialog.textContent(), /Use at least 12 characters/);

        await page.goto(`${url}?unavailable`);
        await page.getByRole('button', { name: 'Share report', exact: true }).click();
        assert.match(await page.getByRole('dialog').textContent(), /Only published ACRs and completed audit or governance/);
        assert.equal(await page.getByRole('button', { name: 'Create share link', exact: true }).count(), 0);
        assert.equal(await page.getByRole('button', { name: /Revoke link created/ }).count(), 10);
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
