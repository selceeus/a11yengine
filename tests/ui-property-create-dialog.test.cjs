const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('property creation modal preserves fields, validation, and focus', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React, { useState } from 'react';
                import { createRoot } from 'react-dom/client';
                import Index from './resources/js/pages/properties/index';
                function App() {
                    const [properties, setProperties] = useState([]);
                    const [canCreateProperty, setCanCreateProperty] = useState(location.search !== '?viewer');
                    window.setProperties = setProperties;
                    window.setCanCreateProperty = setCanCreateProperty;
                    return <Index properties={properties} filters={{}} organizations={[]}
                        availableOrganizations={[{id: 42, name: 'New organization'}]}
                        industries={[{value: 'retail', label: 'Retail'}]} statuses={[]}
                        canCreateProperty={canCreateProperty}
                        openCreateDialog={location.search === '?legacy'} />;
                }
                createRoot(document.getElementById('root')).render(<App />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        plugins: [
            {
                name: 'mock-property-shell',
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
                            filter: /^@\/actions\/App\/Http\/Controllers\/PropertyController$/,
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
                                        'export const index = () => ({url: "/properties"}); export const store = {form: () => ({action: "/properties", method: "post"})}; export const show = () => ({url: "/properties/1"});',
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
                                    if (!data.organization_id) nextErrors.organization_id = 'Select an organization.';
                                    if (data.base_url === 'https://127.0.0.1') nextErrors.base_url = 'The URL must be public.';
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
        const base = `http://127.0.0.1:${server.address().port}`;
        await page.goto(base);
        const trigger = page
            .locator('button[aria-haspopup="dialog"]')
            .filter({ hasText: /^Add property$/ });
        const emptyTrigger = page.getByRole('button', { name: 'Add one' });
        const dialog = page.getByRole('dialog', { name: 'Add property' });
        const organization = dialog.getByRole('combobox', {
            name: 'Organization (required)',
        });
        const name = dialog.getByLabel('Property name (required)');
        const url = dialog.getByLabel('Base URL (required)');
        await trigger.focus();
        await page.keyboard.press('Enter');
        await dialog.waitFor();
        assert.equal(
            await organization.evaluate(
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
        assert.equal(
            await emptyTrigger.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
        await emptyTrigger.click();
        await page.evaluate(() =>
            window.setProperties([
                {
                    id: 1,
                    name: 'Existing',
                    base_url: 'https://example.com',
                    status: 'active',
                    organization: null,
                    industry: null,
                    industry_label: null,
                    legal_risk_level: null,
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
        await name.fill('Main website');
        await url.fill('https://127.0.0.1');
        await dialog.getByRole('button', { name: 'Add property' }).click();
        await dialog.getByText('Select an organization.').waitFor();
        assert.equal(
            await organization.getAttribute('aria-describedby'),
            'create-property-organization-error',
        );
        await page.waitForFunction(
            () => document.activeElement?.id === 'create-property-organization',
        );
        await organization.click();
        await page.getByRole('option', { name: 'New organization' }).click();
        assert.equal(await organization.getAttribute('aria-invalid'), null);
        await dialog
            .getByRole('combobox', { name: 'Industry (optional)' })
            .click();
        await page.getByRole('option', { name: 'Retail' }).click();
        await dialog.getByRole('button', { name: 'Add property' }).click();
        await dialog.getByText('The URL must be public.').waitFor();
        assert.equal(
            await url.getAttribute('aria-describedby'),
            'create-property-url-error',
        );
        await page.waitForFunction(
            () => document.activeElement?.id === 'create-property-url',
        );
        await url.fill('https://example.com');
        await dialog.getByRole('button', { name: 'Add property' }).click();
        await dialog.waitFor({ state: 'hidden' });
        assert.deepEqual(
            (await page.evaluate(() => window.submissions)).at(-1),
            {
                action: '/properties',
                method: 'post',
                organization_id: '42',
                name: 'Main website',
                base_url: 'https://example.com',
                industry: 'retail',
            },
        );
        assert.equal(
            await trigger.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );

        await trigger.click();
        await page.evaluate(() => window.setCanCreateProperty(false));
        await trigger.waitFor({ state: 'detached' });
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(
            await page
                .getByLabel('Search properties')
                .evaluate((element) => element === document.activeElement),
            true,
        );

        await page.goto(`${base}?legacy`);
        await dialog.waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(
            await trigger.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
        await page.goto(`${base}?viewer`);
        assert.equal(
            await page.getByRole('button', { name: 'Add property' }).count(),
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
