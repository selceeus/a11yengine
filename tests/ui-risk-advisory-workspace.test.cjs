const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('risk advisory property workspace filters and switches the selected property', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Index from './resources/js/pages/risk-advisory/index';
                createRoot(document.getElementById('root')).render(
                    <Index properties={[
                        {id: 1, name: 'Alpha Property', base_url: 'https://alpha.example', latestAdvisory: null},
                        {id: 2, name: 'Beta Property', base_url: 'https://beta.example', latestAdvisory: null},
                    ]} />
                );
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        alias: { '@': path.join(root, 'resources/js') },
        bundle: true,
        write: false,
        format: 'iife',
        plugins: [
            {
                name: 'risk-advisory-page-stubs',
                setup(build) {
                    build.onResolve(
                        {
                            filter: /^(@inertiajs\/react|@\/actions\/App\/Http\/Controllers\/PropertyController|@\/components\/RiskPriorityPanel|@\/components\/charts\/PriorityRiskMap|@\/layouts\/app-layout)$/,
                        },
                        (args) => ({
                            path: args.path,
                            namespace: 'risk-advisory-stubs',
                        }),
                    );
                    build.onLoad(
                        { filter: /.*/, namespace: 'risk-advisory-stubs' },
                        ({ path: importPath }) => {
                            const modules = {
                                '@inertiajs/react': `
                                    import React from 'react';
                                    export const Head = () => null;
                                    export const Link = ({ href, children, ...props }) =>
                                        <a href={href} {...props}>{children}</a>;
                                `,
                                '@/actions/App/Http/Controllers/PropertyController': `
                                    export const show = (id) => ({ url: '/properties/' + id });
                                    export const create = () => ({ url: '/properties/create' });
                                `,
                                '@/components/RiskPriorityPanel': `
                                    import React from 'react';
                                    export function RiskPriorityPanel({ propertyId }) {
                                        return <div><h3>Risk Priorities</h3><p>Advisory for property {propertyId}</p></div>;
                                    }
                                `,
                                '@/components/charts/PriorityRiskMap': `
                                    import React from 'react';
                                    export function PriorityRiskMap({ siteId }) {
                                        return <p>Map for property {siteId}</p>;
                                    }
                                `,
                                '@/layouts/app-layout': `
                                    import React from 'react';
                                    export default function AppLayout({ children }) {
                                        return <div>{children}</div>;
                                    }
                                `,
                            };

                            return {
                                contents: modules[importPath],
                                loader: 'tsx',
                                resolveDir: root,
                            };
                        },
                    );
                },
            },
        ],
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
        const page = await browser.newPage({
            viewport: { width: 1280, height: 900 },
        });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}`);

        const propertySearch = page.getByRole('searchbox', {
            name: 'Find a property',
        });
        await page.getByRole('heading', { name: 'Alpha Property' }).waitFor();
        await page.getByText('Advisory for property 1').waitFor();

        await propertySearch.fill('beta.example');
        await page
            .getByRole('status')
            .filter({ hasText: '1 property found.' })
            .waitFor();
        await page.getByRole('button', { name: /Beta Property/ }).waitFor();
        assert.equal(
            await page.getByRole('button', { name: /Alpha Property/ }).count(),
            0,
        );
        await page.getByRole('heading', { name: 'Beta Property' }).waitFor();
        await page.getByText('Advisory for property 2').waitFor();

        await propertySearch.fill('does-not-exist');
        await page.getByText('No properties match your search.').waitFor();
        assert.equal(
            await page.getByText('No properties match your search.').count(),
            1,
        );
        await page
            .getByRole('button', { name: 'Clear property search' })
            .click();

        const betaPropertyButton = page.getByRole('button', {
            name: /Beta Property/,
        });
        await betaPropertyButton.focus();
        await page.keyboard.press('Enter');
        assert.equal(
            await betaPropertyButton.getAttribute('aria-pressed'),
            'true',
        );

        await page.getByRole('tab', { name: 'Page risk map' }).click();
        await page.getByText('Map for property 2').waitFor();
        await page.getByRole('tab', { name: 'Risk priorities' }).click();
        await page.getByText('Advisory for property 2').waitFor();
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
