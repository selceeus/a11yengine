const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('governance filters apply across both report scopes and reset', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Index from './resources/js/pages/governance/index';
                const properties = [
                    {id: 1, name: 'Alpha', base_url: 'https://alpha.example'},
                    {id: 2, name: 'Beta', base_url: 'https://beta.example'},
                ];
                const report = (id, scope, status, property) => ({
                    id, report_scope: scope, status, property,
                    period_from: '2026-01-01', period_to: '2026-01-31',
                    is_scheduled: false, generated_at: null, error_message: null,
                });
                createRoot(document.getElementById('root')).render(<Index properties={properties} reports={[
                    report(1, 'agency', 'completed', null),
                    report(2, 'property', 'completed', properties[0]),
                    report(3, 'property', 'failed', properties[1]),
                ]} />);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
        plugins: [
            {
                name: 'governance-shell',
                setup(build) {
                    build.onResolve(
                        {
                            filter: /^(@inertiajs\/react|@\/layouts\/app-layout)$/,
                        },
                        ({ path: importPath }) => ({
                            path: importPath,
                            namespace: 'test-shell',
                        }),
                    );
                    build.onLoad(
                        { filter: /.*/, namespace: 'test-shell' },
                        ({ path: importPath }) => ({
                            loader: 'tsx',
                            resolveDir: root,
                            contents:
                                importPath === '@inertiajs/react'
                                    ? "import React, {useState} from 'react'; export const Head = () => null; export const Link = ({children, ...props}) => <a {...props}>{children}</a>; export const router = {delete: () => {}}; export const useForm = (initial) => {const [data, setData] = useState(initial); return {data, setData, post: () => {}, processing: false, errors: {}, reset: () => {}}};"
                                    : "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }",
                        }),
                    );
                },
            },
        ],
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(
            `<html lang="en"><head><title>Governance filters</title></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`,
        );
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({
            viewport: { width: 1280, height: 900 },
        });
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const agencyTable = page.getByRole('table', {
            name: 'Agency-wide governance reports',
        });
        const propertyTable = page.getByRole('table', {
            name: 'Property governance reports',
        });
        assert.equal(
            await agencyTable.getByRole('row', { name: /Agency-wide/ }).count(),
            1,
        );
        assert.equal(
            await propertyTable
                .getByRole('row', { name: /Alpha|Beta/ })
                .count(),
            2,
        );

        await page
            .getByRole('combobox', { name: 'Filter reports by property' })
            .click();
        await page.getByRole('option', { name: 'Alpha', exact: true }).click();
        await page
            .getByRole('combobox', { name: 'Filter reports by status' })
            .click();
        await page
            .getByRole('option', { name: 'Completed', exact: true })
            .click();
        await page
            .getByRole('status')
            .filter({ hasText: '1 report found.' })
            .waitFor();
        assert.equal(
            await propertyTable.getByRole('row', { name: /Alpha/ }).count(),
            1,
        );
        assert.equal(
            await propertyTable.getByRole('row', { name: /Beta/ }).count(),
            0,
        );
        assert.equal(
            await agencyTable.getByRole('row', { name: /Agency-wide/ }).count(),
            0,
        );

        const search = page.getByRole('searchbox', { name: 'Search reports' });
        await search.fill('no match');
        assert.equal(
            await page.getByText('No reports match your filters.').count(),
            2,
        );
        await page.getByRole('button', { name: 'Clear filters' }).click();
        assert.equal(
            await search.evaluate(
                (element) => document.activeElement === element,
            ),
            true,
        );
        await page
            .getByRole('status')
            .filter({ hasText: 'All filters cleared.' })
            .waitFor();
        await search.fill('BETA.EXAMPLE');
        await page
            .getByRole('status')
            .filter({ hasText: '1 report found.' })
            .waitFor();
        assert.equal(
            await propertyTable.getByRole('row', { name: /Beta/ }).count(),
            1,
        );
        assert.equal(
            await agencyTable.getByRole('row', { name: /Agency-wide/ }).count(),
            0,
        );
        await page.getByRole('button', { name: 'Clear filters' }).click();
        await page
            .getByRole('combobox', { name: 'Filter reports by scope' })
            .click();
        await page
            .getByRole('option', { name: 'Agency-wide', exact: true })
            .click();
        assert.equal(
            await agencyTable.getByRole('row', { name: /Agency-wide/ }).count(),
            1,
        );
        assert.equal(
            await propertyTable
                .getByRole('row', { name: /Alpha|Beta/ })
                .count(),
            0,
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
});
