const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('registration and invitation validation errors are linked to each input', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Register from './resources/js/pages/auth/register';
                import AcceptInvitation from './resources/js/pages/auth/accept-invitation';
                createRoot(document.getElementById('root')).render(location.search
                    ? <AcceptInvitation email="invite@example.test" token="token" />
                    : <Register />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [
            {
                name: 'mock-auth-shell',
                setup(build) {
                    build.onResolve({ filter: /^@inertiajs\/react$/ }, () => ({
                        path: 'inertia',
                        namespace: 'test',
                    }));
                    build.onResolve(
                        { filter: /^@\/layouts\/auth-layout$/ },
                        () => ({ path: 'layout', namespace: 'test' }),
                    );
                    build.onResolve({ filter: /^@\/routes$/ }, () => ({
                        path: 'routes',
                        namespace: 'test',
                    }));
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
                            if (args.path === 'routes')
                                return {
                                    contents:
                                        'export const login = () => ({url: "/login"});',
                                    loader: 'js',
                                };
                            return {
                                loader: 'jsx',
                                resolveDir: root,
                                contents: `
                            import React, { useState } from 'react';
                            export const Head = () => null;
                            export const Link = ({children}) => <>{children}</>;
                            export function Form({children}) {
                                const [errors, setErrors] = useState({});
                                return <form noValidate onSubmit={(event) => {
                                    event.preventDefault();
                                    setErrors({agency_name: 'Agency error', name: 'Name error', email: 'Email error', password: 'Password error', password_confirmation: 'Confirmation error'});
                                }}>{children({errors, processing: false})}</form>;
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
        const baseUrl = `http://127.0.0.1:${server.address().port}`;
        for (const [url, fields] of [
            [
                baseUrl,
                [
                    ['Agency name', 'Agency error'],
                    ['Your name', 'Name error'],
                    ['Email address', 'Email error'],
                    ['Password', 'Password error'],
                    ['Confirm password', 'Confirmation error'],
                ],
            ],
            [
                `${baseUrl}/?invitation`,
                [
                    ['Name', 'Name error'],
                    ['Password', 'Password error'],
                    ['Confirm password', 'Confirmation error'],
                ],
            ],
        ]) {
            await page.goto(url);
            await page.getByRole('button', { name: 'Create account' }).click();
            for (const [label, error] of fields) {
                const input = page.getByLabel(label, { exact: true });
                assert.equal(await input.getAttribute('aria-invalid'), 'true');
                assert.equal(
                    await page
                        .locator(
                            `#${await input.getAttribute('aria-describedby')}`,
                        )
                        .textContent(),
                    error,
                );
            }
        }
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
