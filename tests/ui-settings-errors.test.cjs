const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('settings and property forms preserve validation focus and save announcements', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Profile from './resources/js/pages/settings/profile';
                import Password from './resources/js/pages/settings/password';
                import PropertyEdit from './resources/js/pages/properties/edit';
                const root = createRoot(document.getElementById('root'));
                root.render(<><Profile mustVerifyEmail={false} /><Password /></>);
                window.showProperty = () => root.render(<PropertyEdit
                    property={{id: 1, name: 'Demo', base_url: 'https://example.com', industry: null, status: 'active', organization: null, scan_config: null}}
                    organizations={[]} industries={[]} authProfiles={[]}
                />);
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
                        {
                            filter: /^@\/(layouts\/|components\/avatar-uploader|components\/delete-user|components\/properties\/authentication-settings)/,
                        },
                        () => ({ path: 'wrapper', namespace: 'test' }),
                    );
                    build.onResolve(
                        {
                            filter: /^@\/actions\/.*(ProfileController|PasswordController|PropertyController)$/,
                        },
                        (args) => ({
                            path: args.path.endsWith('PropertyController')
                                ? 'property-controller'
                                : 'controller',
                            namespace: 'test',
                        }),
                    );
                    build.onResolve(
                        {
                            filter: /^@\/routes\/(profile|verification|user-password)$/,
                        },
                        () => ({ path: 'route', namespace: 'test' }),
                    );
                    build.onLoad(
                        { filter: /.*/, namespace: 'test' },
                        (args) => {
                            if (args.path === 'inertia')
                                return {
                                    loader: 'jsx',
                                    resolveDir: root,
                                    contents: `
                            import React, { useState } from 'react';
                            import { flushSync } from 'react-dom';
                            export const Head = () => null;
                            export const Link = ({children}) => <>{children}</>;
                            export const usePage = () => ({props: {auth: {user: {name: 'User', email: 'user@example.test'}}}});
                            export function Form({children, action, onStart, onSuccess, onError}) {
                                const [errors, setErrors] = useState({});
                                const [processing, setProcessing] = useState(false);
                                return <form noValidate onSubmit={(event) => {
                                    event.preventDefault();
                                    if (action === '/properties/1') {
                                        setProcessing(true);
                                        onStart?.();
                                        window.completePropertySubmit = (outcome) => {
                                            setProcessing(false);
                                            if (outcome === 'success') {
                                                setErrors({});
                                                onSuccess?.();
                                            } else {
                                                const next = {name: 'Property name is invalid', base_url: 'Base URL is invalid'};
                                                flushSync(() => setErrors(next));
                                                onError?.(next);
                                            }
                                        };
                                        return;
                                    }
                                    const next = onError
                                        ? {current_password: 'Current password is incorrect', password: 'Password is too short', password_confirmation: 'Passwords do not match'}
                                        : {name: 'Name is invalid', email: 'Email is invalid'};
                                    setErrors(next);
                                    onError?.(next);
                                }}>{children({errors, processing, recentlySuccessful: false})}</form>;
                            }
                        `,
                                };
                            if (args.path === 'wrapper')
                                return {
                                    contents:
                                        "import React from 'react'; export default function Wrapper({children}) { return <>{children}</>; }",
                                    loader: 'jsx',
                                    resolveDir: root,
                                };
                            if (args.path === 'controller')
                                return {
                                    contents:
                                        'export default {update: {form: () => ({})}};',
                                    loader: 'js',
                                };
                            if (args.path === 'property-controller')
                                return {
                                    contents:
                                        'export const index = () => ({url: "/properties"}); export const show = index; export const edit = index; export const update = {form: () => ({action: "/properties/1"})};',
                                    loader: 'js',
                                };
                            return {
                                contents:
                                    'export const edit = () => ({url: "/"}); export const send = () => ({url: "/"});',
                                loader: 'js',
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
        await page.getByRole('button', { name: 'Save', exact: true }).click();
        for (const [label, error] of [
            ['Name', 'Name is invalid'],
            ['Email address', 'Email is invalid'],
        ]) {
            const input = page.getByLabel(label, { exact: true });
            assert.equal(await input.getAttribute('aria-invalid'), 'true');
            assert.equal(
                await page
                    .locator(`#${await input.getAttribute('aria-describedby')}`)
                    .textContent(),
                error,
            );
        }
        await page.getByRole('button', { name: 'Save password' }).click();
        const current = page.getByLabel('Current password');
        assert.equal(
            await current.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
        for (const [label, error] of [
            ['Current password', 'Current password is incorrect'],
            ['New password', 'Password is too short'],
            ['Confirm password', 'Passwords do not match'],
        ]) {
            const input = page.getByLabel(label, { exact: true });
            assert.equal(await input.getAttribute('aria-invalid'), 'true');
            assert.equal(
                await page
                    .locator(`#${await input.getAttribute('aria-describedby')}`)
                    .textContent(),
                error,
            );
        }
        await page.evaluate(() => window.showProperty());
        await page.getByRole('button', { name: 'Save changes' }).click();
        assert.equal(
            await page.getByRole('status').textContent(),
            'Saving property settings.',
        );
        assert.equal(
            await page.getByRole('button', { name: 'Saving…' }).isDisabled(),
            true,
        );
        await page.evaluate(() => window.completePropertySubmit('success'));
        await page
            .getByRole('status')
            .filter({ hasText: 'Property settings saved.' })
            .waitFor();
        await page.getByRole('button', { name: 'Save changes' }).click();
        await page.evaluate(() => window.completePropertySubmit('error'));
        await page.waitForFunction(() => document.activeElement?.id === 'name');
        assert.equal(await page.getByRole('status').textContent(), '');
        const propertyName = page.getByLabel(/^Property name/);
        assert.equal(await propertyName.getAttribute('aria-invalid'), 'true');
        assert.equal(
            await page
                .locator(
                    `#${await propertyName.getAttribute('aria-describedby')}`,
                )
                .textContent(),
            'Property name is invalid',
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
