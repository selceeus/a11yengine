const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('new API keys remain copyable after Inertia updates and report clipboard failures', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import ApiKeys from './resources/js/pages/settings/api-keys';
                const root = createRoot(document.getElementById('root'));
                window.renderApiKeys = (newToken, apiKeys = []) => root.render(<ApiKeys
                    apiKeys={apiKeys}
                    availableScopes={[{value: 'wordpress', label: 'WordPress', description: 'WordPress access'}]}
                    newToken={newToken}
                />);
                window.renderApiKeys(
                    new URLSearchParams(window.location.search).has('initial')
                        ? 'test-token-initial'
                        : null
                );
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
                        { filter: /^@\/routes\/api-keys$/ },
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
                                        'export const index = () => ({url: "/settings/api-keys"});',
                                    loader: 'js',
                                };
                            return {
                                loader: 'jsx',
                                resolveDir: root,
                                contents: `
                                import React, { useState } from 'react';
                                export const Head = () => null;
                                export const router = {
                                    delete: (url, options) => {
                                        window.deletedUrl = url;
                                        window.renderApiKeys(null, []);
                                        options?.onSuccess?.();
                                    },
                                };
                                export function useForm(initial) {
                                    const [data, setFormData] = useState(initial);
                                    return {
                                        data,
                                        setData: (key, value) => setFormData(current => ({...current, [key]: value})),
                                        post: (_url, options) => {
                                            window.completeKeyCreation = (newToken) => {
                                                window.renderApiKeys(newToken);
                                                options.onSuccess({props: {newToken}});
                                            };
                                        },
                                        processing: false,
                                        errors: {},
                                        reset: () => setFormData(initial),
                                    };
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
    const server = http.createServer((_request, response) => {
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

        async function createKey(token) {
            await page.getByRole('button', { name: 'New API Key' }).click();
            await page.getByLabel('Name', { exact: true }).fill('Test key');
            await page.getByRole('button', { name: 'Create Key' }).click();
            await page.evaluate(
                (value) => window.completeKeyCreation(value),
                token,
            );
        }

        await createKey('test-token-one');
        await page
            .getByText('test-token-one', { exact: true })
            .waitFor({ timeout: 3000 });
        assert.match(
            await page.getByRole('status').first().textContent(),
            /API key created/i,
        );
        assert.doesNotMatch(
            await page.getByRole('status').first().textContent(),
            /test-token-one/,
        );

        await page.evaluate(() => {
            Object.defineProperty(navigator, 'clipboard', {
                configurable: true,
                value: {
                    writeText: async (value) => {
                        window.copiedText = value;
                    },
                },
            });
        });
        await page.getByRole('button', { name: 'Copy' }).click();
        await page.getByText('API key copied to clipboard.').waitFor();
        assert.equal(
            await page.evaluate(() => window.copiedText),
            'test-token-one',
        );
        await page.getByRole('button', { name: 'Copy' }).click();
        await page.waitForFunction(() =>
            Array.from(document.querySelectorAll('[role="status"]')).some(
                (element) => element.textContent.endsWith('\u00a0'),
            ),
        );

        await page.evaluate(() => {
            Object.defineProperty(navigator, 'clipboard', {
                configurable: true,
                value: {
                    writeText: async () => {
                        throw new Error('denied');
                    },
                },
            });
        });
        await page.getByRole('button', { name: 'Copy' }).click();
        await page.getByText(/Unable to copy the API key/).waitFor();
        assert.equal(await page.getByText('test-token-one').isVisible(), true);

        await page.getByRole('button', { name: 'Dismiss' }).click();
        assert.equal(await page.getByText('test-token-one').count(), 0);
        assert.equal(
            await page
                .getByRole('button', { name: 'New API Key' })
                .evaluate((element) => element === document.activeElement),
            true,
        );

        await createKey('test-token-two');
        await page.getByText('test-token-two', { exact: true }).waitFor();
        assert.equal(await page.getByText('test-token-one').count(), 0);
        await page.getByRole('button', { name: 'Dismiss' }).click();

        await createKey(null);
        await page
            .getByText(/key was created, but its value could not be displayed/i)
            .waitFor();

        await page.goto(`http://127.0.0.1:${server.address().port}/?initial`);
        await page.getByText('test-token-initial', { exact: true }).waitFor();

        await page.evaluate(() =>
            window.renderApiKeys(null, [
                {
                    id: 42,
                    name: 'Old key',
                    key_prefix: 'old...',
                    scopes: [],
                    is_active: false,
                    last_used_at: null,
                    expires_at: null,
                    revoked_at: '2025-01-01',
                    created_at: null,
                    created_by: null,
                },
                {
                    id: 43,
                    name: 'Expired key',
                    key_prefix: 'expired...',
                    scopes: [],
                    is_active: false,
                    last_used_at: null,
                    expires_at: '2020-01-01',
                    revoked_at: null,
                    created_at: null,
                    created_by: null,
                },
            ]),
        );
        const deleteButton = page.getByRole('button', {
            name: 'Delete Old key',
        });
        await deleteButton.waitFor();
        assert.equal(
            await page.getByRole('button', { name: 'Revoke' }).count(),
            1,
        );
        page.once('dialog', (dialog) => dialog.dismiss());
        await deleteButton.focus();
        await deleteButton.press('Enter');
        assert.equal(await page.evaluate(() => window.deletedUrl), undefined);
        assert.equal(await deleteButton.count(), 1);

        page.once('dialog', (dialog) => dialog.accept());
        await deleteButton.click();
        await page.getByText('API key "Old key" deleted.').waitFor();
        assert.equal(
            await page.evaluate(() => window.deletedUrl),
            '/settings/api-keys/42/permanent',
        );
        assert.equal(await deleteButton.count(), 0);
        assert.equal(
            await page
                .getByRole('button', { name: 'New API Key' })
                .evaluate((element) => element === document.activeElement),
            true,
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
