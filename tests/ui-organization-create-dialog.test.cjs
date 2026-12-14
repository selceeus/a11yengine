const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('organization creation dialog preserves form and focus behavior', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React, { useState } from 'react';
                import { createRoot } from 'react-dom/client';
                import Index from './resources/js/pages/organizations/index';
                function App() {
                    const [organizations, setOrganizations] = useState([]);
                    window.setOrganizations = setOrganizations;
                    return <Index organizations={organizations} canCreateOrganization={!location.search} />;
                }
                createRoot(document.getElementById('root')).render(<App />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [
            {
                name: 'mock-organization-shell',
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
                            filter: /^@\/actions\/App\/Http\/Controllers\/OrganizationController$/,
                        },
                        () => ({ path: 'controller', namespace: 'test' }),
                    );
                    build.onLoad(
                        { filter: /.*/, namespace: 'test' },
                        (args) => {
                            if (args.path === 'layout')
                                return {
                                    contents:
                                        "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }",
                                    loader: 'jsx',
                                    resolveDir: root,
                                };
                            if (args.path === 'controller')
                                return {
                                    contents:
                                        'export const index = () => ({url: "/organizations"}); export const store = {form: () => ({action: "/organizations", method: "post"})}; export const show = () => ({url: "/organizations/1"});',
                                    loader: 'js',
                                };
                            return {
                                loader: 'jsx',
                                resolveDir: root,
                                contents: `
                            import React, { useState } from 'react';
                            export const Head = () => null;
                            export const Link = ({children, href}) => <a href={href}>{children}</a>;
                            export const router = {get() {}};
                            export function Form({children, onSuccess, onError, ...props}) {
                                const [errors, setErrors] = useState({});
                                return <form {...props} onSubmit={(event) => {
                                    event.preventDefault();
                                    const data = Object.fromEntries(new FormData(event.currentTarget));
                                    window.submissions.push({action: props.action, method: props.method, ...data});
                                    const nextErrors = {};
                                    if (!data.name.trim()) nextErrors.name = 'Name is required.';
                                    if (data.domain.length > 255) nextErrors.domain = 'Domain is too long.';
                                    if (Object.keys(nextErrors).length) {
                                        setErrors(nextErrors);
                                        onError(nextErrors);
                                    } else onSuccess();
                                }}>{children({
                                    errors, processing: false,
                                    clearErrors: (field) => setErrors((current) => {
                                        const next = {...current}; delete next[field]; return next;
                                    }),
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
            `<div id="root"></div><script>window.submissions=[];</script><script>${bundle.outputFiles[0].text}</script>`,
        );
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({
            viewport: { width: 320, height: 640 },
        });
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const trigger = page.getByRole('button', { name: 'Add organization' });
        const emptyTrigger = page.getByRole('button', { name: 'Add one' });
        const dialog = page.getByRole('dialog', { name: 'Add organization' });
        const name = dialog.getByLabel('Name (required)');
        const domain = dialog.getByLabel('Domain (optional)');
        await trigger.focus();
        await page.keyboard.press('Enter');
        await dialog.waitFor();
        assert.equal(
            await name.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
        await page.keyboard.press('Shift+Tab');
        assert.equal(
            await dialog.evaluate((element) =>
                element.contains(document.activeElement),
            ),
            true,
        );
        await page.keyboard.press('Tab');
        assert.equal(
            await name.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
        const bounds = await dialog.boundingBox();
        assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 320);
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(
            await trigger.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );

        await emptyTrigger.click();
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(
            await emptyTrigger.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );

        await emptyTrigger.click();
        await page.evaluate(() =>
            window.setOrganizations([
                {
                    id: 1,
                    name: 'Existing',
                    domain: null,
                    status: 'active',
                    properties_count: 0,
                },
            ]),
        );
        await emptyTrigger.waitFor({ state: 'detached' });
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(
            await trigger.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );

        await trigger.click();
        await name.fill('   ');
        await domain.fill('x'.repeat(256));
        await dialog.getByRole('button', { name: 'Add organization' }).click();
        await dialog.getByText('Name is required.').waitFor();
        assert.equal(
            await name.getAttribute('aria-describedby'),
            'organization-name-error',
        );
        assert.equal(
            await domain.getAttribute('aria-describedby'),
            'organization-domain-error',
        );
        await page.waitForFunction(
            () => document.activeElement?.id === 'organization-name',
        );
        await name.fill('Acme Corp');
        assert.equal(await name.getAttribute('aria-invalid'), null);
        await dialog.getByRole('button', { name: 'Add organization' }).click();
        await page.waitForFunction(
            () => document.activeElement?.id === 'organization-domain',
        );
        await domain.fill('acme.com');
        assert.equal(await domain.getAttribute('aria-invalid'), null);
        await dialog.getByRole('button', { name: 'Add organization' }).click();
        await dialog.waitFor({ state: 'hidden' });
        assert.deepEqual(
            (await page.evaluate(() => window.submissions)).at(-1),
            {
                action: '/organizations',
                method: 'post',
                name: 'Acme Corp',
                domain: 'acme.com',
            },
        );
        assert.equal(
            await trigger.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
        await trigger.click();
        assert.equal(await name.inputValue(), '');
        await name.fill('No Domain Org');
        await dialog.getByRole('button', { name: 'Add organization' }).click();
        assert.equal(
            (await page.evaluate(() => window.submissions)).at(-1).domain,
            '',
        );
        await page.goto(`http://127.0.0.1:${server.address().port}?viewer`);
        assert.equal(
            await page
                .getByRole('button', { name: 'Add organization' })
                .count(),
            0,
        );
        assert.equal(
            await page.getByRole('button', { name: 'Add one' }).count(),
            0,
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
