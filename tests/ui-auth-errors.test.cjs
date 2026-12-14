const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('authentication and team invitation forms', async (t) => {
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

    await t.test(
        'team invitations open in a modal and preserve validation and submission',
        async () => {
            const root = path.resolve(__dirname, '..');
            const bundle = await esbuild.build({
                stdin: {
                    contents: `
                    import React from 'react';
                    import { createRoot } from 'react-dom/client';
                    import Team from './resources/js/pages/team/index';
                    createRoot(document.getElementById('root')).render(
                        <Team members={[]} invitations={[]} canManageTeam={true} />
                    );
                `,
                    resolveDir: root,
                    loader: 'tsx',
                },
                plugins: [
                    {
                        name: 'mock-team-shell',
                        setup(build) {
                            build.onResolve(
                                { filter: /^@inertiajs\/react$/ },
                                () => ({
                                    path: 'inertia',
                                    namespace: 'team-test',
                                }),
                            );
                            build.onResolve(
                                { filter: /^@\/layouts\/app-layout$/ },
                                () => ({
                                    path: 'layout',
                                    namespace: 'team-test',
                                }),
                            );
                            build.onResolve(
                                {
                                    filter: /^@\/actions\/App\/Http\/Controllers\/(SendInvitationController|TeamController)$/,
                                },
                                (args) => ({
                                    path: args.path.endsWith(
                                        'SendInvitationController',
                                    )
                                        ? 'invitation'
                                        : 'team',
                                    namespace: 'team-test',
                                }),
                            );
                            build.onLoad(
                                { filter: /.*/, namespace: 'team-test' },
                                (args) => {
                                    if (args.path === 'layout')
                                        return {
                                            contents:
                                                "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }",
                                            loader: 'jsx',
                                            resolveDir: root,
                                        };
                                    if (args.path === 'team')
                                        return {
                                            contents:
                                                'export const index = () => ({url: "/team"}); export const create = () => ({url: "/team/create"}); export const edit = () => ({url: "/team/edit"}); export const destroyMember = () => ({url: "/team/member"}); export const destroyInvitation = () => ({url: "/team/invitation"});',
                                            loader: 'js',
                                        };
                                    if (args.path === 'invitation')
                                        return {
                                            contents:
                                                'export default {form: () => ({action: "/invitations", method: "post"})};',
                                            loader: 'js',
                                        };
                                    return {
                                        loader: 'jsx',
                                        resolveDir: root,
                                        contents: `
                                    import React, { useState } from 'react';
                                    export const Head = () => null;
                                    export const Link = ({children, href}) => <a href={href}>{children}</a>;
                                    export const usePage = () => ({props: {flash: {}, auth: {user: {id: 1}}}});
                                    export const useForm = () => ({delete() {}, processing: false});
                                    export function Form({children, onSuccess, onError, ...props}) {
                                        const [errors, setErrors] = useState({});
                                        return <form {...props} onSubmit={(event) => {
                                            event.preventDefault();
                                            const email = new FormData(event.currentTarget).get('email');
                                            window.submissions.push(email);
                                            if (email === 'existing@example.com') {
                                                setErrors({email: 'This email is already invited.'});
                                                onError({email: 'This email is already invited.'});
                                            } else {
                                                onSuccess();
                                            }
                                        }}>{children({
                                            errors,
                                            processing: false,
                                            clearErrors: () => setErrors({}),
                                        })}</form>;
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
                    `<div id="root"></div><script>window.submissions = [];</script><script>${bundle.outputFiles[0].text}</script>`,
                );
            });
            await new Promise((resolve) =>
                server.listen(0, '127.0.0.1', resolve),
            );
            let browser;
            try {
                browser = await chromium.launch({ headless: true });
                const page = await browser.newPage({
                    viewport: { width: 320, height: 640 },
                });
                await page.goto(`http://127.0.0.1:${server.address().port}`);
                const opener = page.getByRole('button', {
                    name: 'Invite a team member',
                });
                assert.equal(
                    await page.getByLabel('Email address (required)').count(),
                    0,
                );
                await opener.click();
                const dialog = page.getByRole('dialog', {
                    name: 'Invite a team member',
                });
                await dialog.waitFor();
                const email = dialog.getByLabel('Email address (required)');
                assert.equal(
                    await email.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
                const bounds = await dialog.boundingBox();
                assert.ok(
                    bounds && bounds.x >= 0 && bounds.x + bounds.width <= 320,
                );
                await page.keyboard.press('Escape');
                await dialog.waitFor({ state: 'hidden' });
                assert.equal(
                    await opener.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );

                await opener.click();
                await dialog.getByRole('button', { name: 'Cancel' }).click();
                await dialog.waitFor({ state: 'hidden' });
                assert.equal(
                    await opener.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );

                await opener.click();
                await email.fill('existing@example.com');
                await dialog
                    .getByRole('button', { name: 'Send invitation' })
                    .click();
                await dialog
                    .getByText('This email is already invited.')
                    .waitFor();
                assert.equal(await email.getAttribute('aria-invalid'), 'true');
                assert.equal(
                    await email.getAttribute('aria-describedby'),
                    'invite-email-error',
                );
                await page.waitForFunction(
                    () => document.activeElement?.id === 'invite-email',
                );
                await email.fill('new@example.com');
                assert.equal(await email.getAttribute('aria-invalid'), null);
                await dialog
                    .getByRole('button', { name: 'Send invitation' })
                    .click();
                await dialog.waitFor({ state: 'hidden' });
                assert.deepEqual(
                    await page.evaluate(() => window.submissions),
                    ['existing@example.com', 'new@example.com'],
                );
                assert.equal(
                    await opener.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
            } finally {
                if (browser) await browser.close();
                await new Promise((resolve, reject) =>
                    server.close((error) =>
                        error ? reject(error) : resolve(),
                    ),
                );
            }
        },
    );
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
