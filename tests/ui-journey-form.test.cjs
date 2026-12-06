const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

const visitStep = (fields) => ({
    ...fields,
    action: 'visit',
    selector: '',
    value: '',
    clear_value: false,
    is_sensitive: false,
    audit_after: true,
    timeout_ms: 10000,
});

test('journey forms preserve data, accessible step controls and submissions', async (t) => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Create from './resources/js/pages/journeys/create';
                import Edit from './resources/js/pages/journeys/edit';
                const properties = [{id: 4, name: 'Example', can_manage_actions: true}];
                const journey = {id: 7, name: 'Existing', property_id: 4, description: null, steps: [
                    {id: 21, position: 2, label: 'Second', url: 'https://example.test/second'},
                    {id: 20, position: 1, label: 'First', url: 'https://example.test/first'}
                ].map(step => ({...step, action: 'visit', is_sensitive: false, audit_after: true, timeout_ms: 10000, has_value: false}))};
                const journeySummary = {id: 7, name: 'Existing', steps_count: 2, fingerprint: 'reviewed-fingerprint', has_actions: false,
                    actions_approved: false, steps: [{label: 'First', action: 'visit'}, {label: 'Second', action: 'visit'}]};
                const app = createRoot(document.getElementById('root'));
                window.mount = (mode) => {
                    window.calls = [];
                    window.nextErrors = null;
                    window.deferErrors = false;
                    app.render(mode === 'create' ? <Create key="create" properties={properties} /> : <Edit key="edit" journey={journey} journeySummary={journeySummary} properties={properties} />);
                };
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
                            return {
                                contents: `
                            import React, {useRef, useState} from 'react';
                            export const Head = () => null;
                            export const Link = ({children, href, ...props}) => <a href={href} {...props}>{children}</a>;
                            export function useForm(initial) {
                                const [data, update] = useState(initial);
                                const [errors, setErrors] = useState({});
                                const [processing, setProcessing] = useState(false);
                                const transformRef = useRef((value) => value);
                                const setData = (key, value) => update((old) => typeof key === 'object' ? key : {...old, [key]: value});
                                const submit = (method, url, options) => {
                                    window.calls.push({method, url, data: transformRef.current(data)});
                                    if (window.nextErrors) {
                                        const next = window.nextErrors;
                                        const respond = () => { setErrors(next); options.onError(next); };
                                        if (window.deferErrors) window.resolveErrors = respond;
                                        else respond();
                                    } else {
                                        setProcessing(true);
                                    }
                                };
                                return {data, setData, errors, processing, transform: (callback) => {transformRef.current = callback;},
                                    clearErrors: (...fields) => setErrors((old) => Object.fromEntries(Object.entries(old).filter(([key]) => !fields.includes(key)))),
                                    post: (url, options) => submit('post', url, options),
                                    patch: (url, options) => submit('patch', url, options)};
                            }
                        `,
                                loader: 'jsx',
                                resolveDir: root,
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
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}`);

        await t.test(
            'create: keyboard step operations preserve values, focus, and exact payload',
            async () => {
                await page.evaluate(() => window.mount('create'));
                await page
                    .getByRole('heading', { name: 'New Journey', level: 1 })
                    .waitFor();
                assert.equal(
                    await page
                        .getByRole('link', { name: 'Cancel' })
                        .getAttribute('href'),
                    '/journeys',
                );
                await page.getByLabel('Journey name').fill('Checkout');
                await page.getByRole('combobox', { name: 'Property' }).click();
                await page.getByRole('option', { name: 'Example' }).click();
                await page.getByLabel('Description').fill('A flow');
                const first = page.getByRole('group', {
                    name: 'Step 1',
                    exact: true,
                });
                await first.getByLabel('Step label').fill('Home');
                await first
                    .getByLabel('Step URL')
                    .fill('https://example.test/');
                const homeId = await first
                    .getByLabel('Step label')
                    .getAttribute('id');
                await page.getByRole('button', { name: 'Add step' }).focus();
                await page.keyboard.press('Enter');
                let second = page.getByRole('group', {
                    name: 'Step 2',
                    exact: true,
                });
                assert.equal(
                    await second
                        .getByLabel('Step label')
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                );
                assert.equal(
                    await page.getByRole('status').textContent(),
                    'Step 2 added.',
                );
                await second.getByLabel('Step label').fill('Cart');
                await second
                    .getByLabel('Step URL')
                    .fill('https://example.test/cart');
                const cartId = await second
                    .getByLabel('Step label')
                    .getAttribute('id');
                assert.notEqual(homeId, cartId);
                await second
                    .getByRole('button', { name: 'Move step 2 up' })
                    .focus();
                await page.keyboard.press('Enter');
                const moved = page.getByRole('group', {
                    name: 'Step 1',
                    exact: true,
                });
                assert.equal(
                    await moved.getByLabel('Step label').inputValue(),
                    'Cart',
                );
                assert.equal(
                    await moved.getByLabel('Step label').getAttribute('id'),
                    cartId,
                );
                assert.equal(
                    await moved
                        .getByRole('button', { name: 'Move step 1 down' })
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                );
                assert.equal(
                    await page.getByRole('status').textContent(),
                    'Step 2 moved to position 1.',
                );
                second = page.getByRole('group', {
                    name: 'Step 2',
                    exact: true,
                });
                assert.equal(
                    await second.getByLabel('Step label').getAttribute('id'),
                    homeId,
                );
                await second
                    .getByRole('button', { name: 'Remove step 2' })
                    .focus();
                await page.keyboard.press('Enter');
                assert.equal(
                    await moved
                        .getByLabel('Step label')
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                );
                assert.equal(
                    await page.getByRole('status').textContent(),
                    'Step 2 removed. 1 step remaining.',
                );
                assert.equal(
                    await moved
                        .getByRole('button', { name: 'Remove step 1' })
                        .isDisabled(),
                    true,
                );
                await page.getByRole('button', { name: 'Add step' }).click();
                const replacement = page.getByRole('group', {
                    name: 'Step 2',
                    exact: true,
                });
                const replacementLabel = replacement.getByLabel('Step label');
                const replacementId = await replacementLabel.getAttribute('id');
                assert.notEqual(replacementId, homeId);
                assert.notEqual(replacementId, cartId);
                assert.equal(
                    await replacementLabel.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
                await replacement
                    .getByRole('button', { name: 'Remove step 2' })
                    .click();
                assert.equal(
                    await moved.getByLabel('Step label').inputValue(),
                    'Cart',
                );
                await page
                    .getByRole('button', { name: 'Create journey' })
                    .click();
                assert.deepEqual(await page.evaluate(() => window.calls), [
                    {
                        method: 'post',
                        url: '/journeys',
                        data: {
                            name: 'Checkout',
                            property_id: '4',
                            description: 'A flow',
                            actions_acknowledged: false,
                            steps: [
                                visitStep({
                                    label: 'Cart',
                                    url: 'https://example.test/cart',
                                }),
                            ],
                        },
                    },
                ]);
                assert.equal(
                    await page
                        .getByRole('button', { name: 'Create journey' })
                        .isDisabled(),
                    true,
                );
            },
        );

        await t.test(
            'edit: sorted defaults, reorder both directions, remove and patch',
            async () => {
                await page.evaluate(() => window.mount('edit'));
                await page
                    .getByRole('heading', { name: 'Edit Journey', level: 1 })
                    .waitFor();
                assert.equal(
                    await page.getByLabel('Journey name').inputValue(),
                    'Existing',
                );
                assert.equal(
                    await page.getByLabel('Description').inputValue(),
                    '',
                );
                assert.equal(
                    await page
                        .getByRole('combobox', { name: 'Property' })
                        .textContent(),
                    'Example',
                );
                const step = (number) =>
                    page.getByRole('group', {
                        name: `Step ${number}`,
                        exact: true,
                    });
                assert.equal(
                    await step(1).getByLabel('Step label').inputValue(),
                    'First',
                );
                assert.equal(
                    await step(2).getByLabel('Step label').inputValue(),
                    'Second',
                );
                await page.evaluate(() => {
                    window.nextErrors = {
                        name: 'Name invalid',
                        'steps.1.url': 'URL invalid',
                    };
                });
                await page
                    .getByRole('button', { name: 'Save changes' })
                    .click();
                assert.equal(
                    await page
                        .getByLabel('Journey name')
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                );
                assert.equal(
                    await step(2)
                        .getByLabel('Step URL')
                        .evaluate(
                            (element) =>
                                document.getElementById(
                                    element.getAttribute('aria-describedby'),
                                ).textContent,
                        ),
                    'URL invalid',
                );
                await page.evaluate(() => {
                    window.nextErrors = null;
                    window.calls = [];
                });
                await step(1)
                    .getByRole('button', { name: 'Move step 1 down' })
                    .click();
                assert.equal(
                    await step(2).getByLabel('Step label').inputValue(),
                    'First',
                );
                assert.equal(
                    await step(2)
                        .getByRole('button', { name: 'Move step 2 up' })
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                );
                await step(2)
                    .getByRole('button', { name: 'Move step 2 up' })
                    .click();
                assert.equal(
                    await step(1).getByLabel('Step label').inputValue(),
                    'First',
                );
                await page.getByRole('button', { name: 'Add step' }).click();
                await step(3).getByLabel('Step label').fill('Third');
                await step(3)
                    .getByLabel('Step URL')
                    .fill('https://example.test/third');
                await step(1)
                    .getByRole('button', { name: 'Remove step 1' })
                    .click();
                assert.equal(
                    await step(1).getByLabel('Step label').inputValue(),
                    'Second',
                );
                assert.equal(
                    await step(1)
                        .getByLabel('Step label')
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                );
                await page
                    .getByRole('button', { name: 'Save changes' })
                    .click();
                assert.deepEqual(await page.evaluate(() => window.calls), [
                    {
                        method: 'patch',
                        url: '/journeys/7',
                        data: {
                            name: 'Existing',
                            property_id: '4',
                            description: '',
                            actions_acknowledged: false,
                            steps: [
                                visitStep({
                                    id: 21,
                                    label: 'Second',
                                    url: 'https://example.test/second',
                                }),
                                visitStep({
                                    label: 'Third',
                                    url: 'https://example.test/third',
                                }),
                            ],
                        },
                    },
                ]);
            },
        );

        await t.test(
            'edit: reordered and renamed steps keep their identities',
            async () => {
                await page.evaluate(() => window.mount('create'));
                await page
                    .getByRole('heading', { name: 'New Journey', level: 1 })
                    .waitFor();
                await page.evaluate(() => window.mount('edit'));
                await page
                    .getByRole('heading', { name: 'Edit Journey', level: 1 })
                    .waitFor();
                await page
                    .getByRole('button', { name: 'Move step 2 up' })
                    .click();
                await page.getByLabel('Step label').first().fill('Renamed');
                await page
                    .getByRole('button', { name: 'Save changes' })
                    .click();

                const calls = await page.evaluate(() => window.calls);
                assert.deepEqual(calls[0].data.steps, [
                    visitStep({
                        id: 21,
                        label: 'Renamed',
                        url: 'https://example.test/second',
                    }),
                    visitStep({
                        id: 20,
                        label: 'First',
                        url: 'https://example.test/first',
                    }),
                ]);
            },
        );

        await t.test(
            'server errors are associated, focused in form order, and follow steps through reorder',
            async () => {
                await page.evaluate(() => window.mount('create'));
                await page
                    .getByRole('heading', { name: 'New Journey' })
                    .waitFor();
                await page.locator('form').evaluate((form) => {
                    form.noValidate = true;
                });
                await page.evaluate(() => {
                    window.nextErrors = {
                        property_id: 'Choose a property',
                        'steps.0.label': 'Label required',
                        'steps.0.url': 'URL required',
                        description: 'Description invalid',
                    };
                });
                await page
                    .getByRole('button', { name: 'Create journey' })
                    .click();
                const property = page.getByRole('combobox', {
                    name: 'Property',
                });
                assert.equal(
                    await property.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
                const fields = [
                    [property, 'Choose a property'],
                    [page.getByLabel('Description'), 'Description invalid'],
                    [page.getByLabel('Step label'), 'Label required'],
                    [page.getByLabel('Step URL'), 'URL required'],
                ];
                for (const [field, message] of fields) {
                    assert.equal(
                        await field.getAttribute('aria-invalid'),
                        'true',
                    );
                    assert.equal(
                        await field.evaluate(
                            (element) =>
                                document.getElementById(
                                    element.getAttribute('aria-describedby'),
                                ).textContent,
                        ),
                        message,
                    );
                }
                await page.evaluate(() => {
                    window.nextErrors = { 'steps.0.url': 'URL required' };
                });
                await page
                    .getByRole('button', { name: 'Create journey' })
                    .click();
                assert.equal(
                    await page
                        .getByLabel('Step URL')
                        .evaluate(
                            (element) => element === document.activeElement,
                        ),
                    true,
                );
                await page.getByRole('button', { name: 'Add step' }).click();
                await page
                    .getByRole('button', { name: 'Move step 1 down' })
                    .click();
                const firstUrl = page
                    .getByRole('group', { name: 'Step 1', exact: true })
                    .getByLabel('Step URL');
                const secondUrl = page
                    .getByRole('group', { name: 'Step 2', exact: true })
                    .getByLabel('Step URL');
                assert.equal(
                    await firstUrl.getAttribute('aria-invalid'),
                    'false',
                );
                assert.equal(
                    await secondUrl.evaluate(
                        (element) =>
                            document.getElementById(
                                element.getAttribute('aria-describedby'),
                            ).textContent,
                    ),
                    'URL required',
                );
                await page.evaluate(() => {
                    window.nextErrors = {
                        steps: 'At least one step is required',
                    };
                });
                await page
                    .getByRole('button', { name: 'Create journey' })
                    .click();
                const add = page.getByRole('button', { name: 'Add step' });
                assert.equal(
                    await add.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
                assert.equal(
                    await add.evaluate(
                        (element) =>
                            document.getElementById(
                                element.getAttribute('aria-describedby'),
                            ).textContent,
                    ),
                    'At least one step is required',
                );
            },
        );
        await t.test(
            'delayed validation follows submitted keys after reorder and removal',
            async () => {
                await page.evaluate(() => window.mount('edit'));
                await page
                    .getByRole('heading', { name: 'Edit Journey' })
                    .waitFor();
                await page.evaluate(() => {
                    window.nextErrors = { 'steps.1.url': 'Second URL invalid' };
                    window.deferErrors = true;
                });
                await page
                    .getByRole('button', { name: 'Save changes' })
                    .click();
                await page
                    .getByRole('button', { name: 'Move step 1 down' })
                    .click();
                await page
                    .getByRole('button', { name: 'Remove step 2' })
                    .click();
                await page.getByRole('button', { name: 'Add step' }).click();
                await page.evaluate(() => window.resolveErrors());
                const first = page.getByRole('group', {
                    name: 'Step 1',
                    exact: true,
                });
                const second = page.getByRole('group', {
                    name: 'Step 2',
                    exact: true,
                });
                const firstUrl = first.getByLabel('Step URL');
                assert.equal(
                    await first.getByLabel('Step label').inputValue(),
                    'Second',
                );
                assert.equal(
                    await firstUrl.getAttribute('aria-invalid'),
                    'true',
                );
                assert.equal(
                    await firstUrl.evaluate(
                        (element) =>
                            document.getElementById(
                                element.getAttribute('aria-describedby'),
                            ).textContent,
                    ),
                    'Second URL invalid',
                );
                assert.equal(
                    await firstUrl.evaluate(
                        (element) => element === document.activeElement,
                    ),
                    true,
                );
                assert.equal(
                    await second
                        .getByLabel('Step URL')
                        .getAttribute('aria-invalid'),
                    'false',
                );
            },
        );
        assert.deepEqual(pageErrors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
