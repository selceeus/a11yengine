const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('property lists combine filters and reset without changing organization statistics', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import Organization from './resources/js/pages/organizations/show';
                import Clusters from './resources/js/pages/issue-clusters/index';
                import Properties from './resources/js/pages/properties/index';
                const properties = [
                    {id: 1, name: 'Alpha', base_url: 'https://alpha.example', status: 'active', organization: {id: 1, name: 'Example'}, industry: 'retail', industry_label: 'Retail', legal_risk_level: 'high', latestCluster: null},
                    {id: 2, name: 'Beta', base_url: 'https://beta.example', status: 'inactive', organization: {id: 1, name: 'Example'}, industry: null, industry_label: null, legal_risk_level: null, latestCluster: {id: 2, status: 'completed', total_clusters: 3, open_issues_analyzed: 4, generated_at: null}},
                ];
                const view = location.pathname === '/organization'
                    ? <Organization organization={{id: 1, name: 'Example', domain: null, status: 'active', properties}} stats={{open_issue_count: 7, latest_scan_date: null, risk_score: 2}} recentScans={[]} />
                    : location.pathname === '/clusters'
                    ? <Clusters properties={properties} />
                    : <Properties properties={properties} filters={{}} organizations={[{id: 1, name: 'Example'}]} availableOrganizations={[{id: 1, name: 'Example'}]} canCreateProperty={true} openCreateDialog={false} industries={[{value: 'retail', label: 'Retail'}]} statuses={['active', 'inactive']} />;
                createRoot(document.getElementById('root')).render(view);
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
                name: 'test-shell',
                setup(build) {
                    build.onResolve(
                        {
                            filter: /^(@inertiajs\/react|@\/layouts\/app-layout|@\/actions\/App\/Http\/Controllers\/|@\/components\/charts\/|@\/components\/StatCard)/,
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
                                    ? "import React from 'react'; export const Form = () => null; export const Head = () => null; export const Link = ({children, ...props}) => <a {...props}>{children}</a>; export const useForm = () => ({delete: () => {}, processing: false}); export const usePage = () => ({props: {auth: {agencyId: null}}}); export const router = {get: (url, query) => {window.lastQuery = query}, visit: () => {}};"
                                    : importPath.includes('app-layout')
                                      ? "import React from 'react'; export default function Layout({children}) { return <main>{children}</main>; }"
                                      : importPath.includes('Controllers')
                                        ? "const route = (id) => ({url: '/test/' + (id || '')}); export default route; export const index = route, show = route, create = route, edit = route, destroy = route; export const store = {form: () => ({action: '/test', method: 'post'})};"
                                        : importPath.includes('StatCard')
                                          ? "import React from 'react'; export const StatCard = ({label, value}) => <div>{label}: {value}</div>;"
                                          : "import React from 'react'; export const IssueSeverityChart = () => null, ScanActivityChart = () => null, OrgRiskTrendsChart = () => null, TopAtRiskPropertiesBarChart = () => null;",
                        }),
                    );
                },
            },
        ],
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(
            `<html lang="en"><head><title>Property filters</title></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`,
        );
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage();
        const base = `http://127.0.0.1:${server.address().port}`;
        await page.goto(`${base}/organization`);
        await page.getByLabel('Filter properties by status').click();
        await page.getByRole('option', { name: 'inactive' }).click();
        await page
            .getByRole('searchbox', { name: 'Search properties' })
            .fill('beta.example');
        assert.equal(await page.getByRole('row', { name: /Beta/ }).count(), 1);
        assert.equal(await page.getByRole('row', { name: /Alpha/ }).count(), 0);
        assert.equal(await page.getByText('Properties: 2').count(), 1);
        await page
            .getByRole('searchbox', { name: 'Search properties' })
            .fill('alpha');
        await page.getByText('No properties match your filters.').waitFor();
        await page.getByRole('button', { name: 'Clear filters' }).click();
        assert.equal(
            await page
                .getByRole('searchbox', { name: 'Search properties' })
                .evaluate((element) => document.activeElement === element),
            true,
        );
        await page
            .getByRole('status')
            .filter({ hasText: 'All filters cleared.' })
            .waitFor();
        assert.equal(await page.getByRole('row', { name: /Alpha/ }).count(), 1);
        assert.equal(await page.getByRole('row', { name: /Beta/ }).count(), 1);

        await page.goto(`${base}/clusters`);
        await page.getByLabel('Filter by cluster status').focus();
        await page.keyboard.press('Enter');
        await page.getByRole('option', { name: 'Not generated' }).focus();
        await page.keyboard.press('Enter');
        await page
            .getByLabel('Filter by cluster status')
            .getByText('Not generated')
            .waitFor();
        assert.equal(await page.getByRole('row', { name: /Alpha/ }).count(), 1);
        assert.equal(await page.getByRole('row', { name: /Beta/ }).count(), 0);
        await page
            .getByRole('searchbox', { name: 'Search properties' })
            .fill('beta');
        await page.getByText('No properties match your filters.').waitFor();
        await page.getByRole('button', { name: 'Clear filters' }).click();
        assert.equal(
            await page
                .getByRole('searchbox', { name: 'Search properties' })
                .evaluate((element) => document.activeElement === element),
            true,
        );
        assert.equal(await page.getByRole('row', { name: /Beta/ }).count(), 1);

        await page.goto(`${base}/properties`);
        await page.getByLabel('Filter by legal risk').click();
        await page.getByRole('option', { name: 'High' }).click();
        await page
            .getByRole('searchbox', { name: 'Search properties' })
            .fill('alpha');
        await page.waitForFunction(() => window.lastQuery?.search === 'alpha');
        assert.deepEqual(await page.evaluate(() => window.lastQuery), {
            search: 'alpha',
            risk: 'high',
        });
        await page.getByRole('button', { name: 'Clear filters' }).click();
        assert.equal(
            await page
                .getByRole('searchbox', { name: 'Search properties' })
                .evaluate((element) => document.activeElement === element),
            true,
        );
        await page.waitForFunction(
            () => Object.keys(window.lastQuery).length === 0,
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve) => server.close(resolve));
    }
});
