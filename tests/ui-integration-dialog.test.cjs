const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('integration dialog returns focus to the selected provider', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Integrations from './resources/js/pages/settings/integrations';
                createRoot(document.getElementById('root')).render(<Integrations integrations={[]}
                    providers={[{value: 'one', label: 'Provider one', is_implemented: true, credential_fields: [], supports_webhooks: false}]} />);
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
                            filter: /^@\/(routes\/integrations|actions\/App\/Http\/Controllers\/Settings\/IntegrationController)$/,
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
                                        'export const index = () => ({url: "/"}); export const show = () => ({url: "/"});',
                                    loader: 'js',
                                };
                            return {
                                loader: 'jsx',
                                resolveDir: root,
                                contents: `
                            import React, { useState } from 'react';
                            export const Head = () => null;
                            export const Link = ({children}) => <>{children}</>;
                            export const router = {};
                            export function useForm(initial) {
                                const [data, setData] = useState(initial);
                                return {data, setData, post() {}, processing: false, errors: {}, reset() {}};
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
        const trigger = page.getByRole('button', {
            name: 'Connect',
            exact: true,
        });
        await trigger.click();
        const dialog = page.getByRole('dialog', {
            name: 'Connect Provider one',
        });
        await dialog.waitFor();
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await dialog.waitFor({ state: 'hidden' });
        await page.waitForFunction(
            () => document.activeElement?.textContent?.trim() === 'Connect',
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
