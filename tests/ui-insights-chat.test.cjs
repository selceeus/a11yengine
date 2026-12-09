const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { compile } = require('@tailwindcss/node');
const { Scanner } = require('@tailwindcss/oxide');
const { chromium } = require('../crawler/node_modules/playwright');

test('agency chat preserves drafts, saves answers, validates access feedback and supports keyboard/reflow', async () => {
    const root = path.resolve(__dirname, '..');
    const component = path.join(root, 'resources', 'js', 'components', 'agency-insights-chat.tsx');
    const scanner = new Scanner({ sources: [] });
    const candidates = scanner.scanFiles([{ content: fs.readFileSync(component, 'utf8'), extension: 'tsx' }]);
    assert.ok(candidates.includes('[overflow-wrap:anywhere]'));
    const tailwind = await compile('@import "tailwindcss" source(none); @custom-variant dark (&:is(.dark *));', {
        base: root,
        onDependency() {},
    });
    const css = tailwind.build(candidates);
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React from 'react';
                import { createRoot } from 'react-dom/client';
                import { AgencyInsightsChat } from './resources/js/components/agency-insights-chat';
                createRoot(document.getElementById('root')).render(<main><h1>Properties</h1><button>Background action</button><AgencyInsightsChat /></main>);
            `,
            resolveDir: root,
            loader: 'tsx',
        },
        alias: { '@': path.join(root, 'resources', 'js') },
        bundle: true,
        write: false,
        format: 'iife',
    });
    const server = http.createServer((request, response) => {
        response.setHeader('Content-Type', 'text/html');
        response.end(`<html lang="en"><head><title>Chat test</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="csrf-token" content="test"><style>${css}</style></head><body><div id="root"></div><script>${bundle.outputFiles[0].text}</script></body></html>`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({ viewport: { width: 320, height: 720 } });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        let conversation = null;
        let invalid = false;
        let sends = 0;
        let complete = false;
        let failAnswer = false;
        let releasePost;
        const firstPost = new Promise((resolve) => { releasePost = resolve; });
        await page.route('**/api/insights/**', async (route) => {
            const request = route.request();
            if (request.method() === 'POST') {
                sends++;
                const body = request.postDataJSON();
                assert.equal(request.headers()['x-csrf-token'], 'test');
                if (invalid) {
                    await route.fulfill({ status: 422, json: { errors: { question: ['Please enter a useful question.'] } } });
                    return;
                }
                if (sends === 1) await firstPost;
                const messages = conversation?.messages ?? [];
                conversation = {
                    id: 1, title: body.question, property_id: body.property_id,
                    messages: [
                        ...messages,
                        { id: messages.length + 1, role: 'user', status: 'completed', content: body.question, sources: null },
                        { id: messages.length + 2, role: 'assistant', status: 'pending', content: null, sources: null },
                    ],
                };
                await route.fulfill({ status: 202, json: { conversation_id: 1, conversation } });
            } else if (request.url().endsWith('/conversations')) {
                await route.fulfill({ json: {
                    conversations: conversation ? [conversation] : [],
                    properties: [{ id: 5, name: 'Agency property' }],
                } });
            } else {
                if (failAnswer) {
                    conversation.messages[conversation.messages.length - 1] = {
                        id: conversation.messages.length, role: 'assistant', status: 'failed',
                        content: 'Unable to prepare an answer. Please try again.', sources: null,
                    };
                } else if (complete) {
                    conversation.messages[conversation.messages.length - 1] = {
                        id: conversation.messages.length, role: 'assistant', status: 'completed',
                        content: 'Prioritize contrast issues.\\n' + 'LongEvidenceText'.repeat(80),
                        sources: [{ id: 'property-5', label: 'Agency property insights ' + 'LongPropertyName'.repeat(15), url: '/properties/5' }],
                    };
                }
                await route.fulfill({ json: conversation });
            }
        });
        await page.goto(`http://127.0.0.1:${server.address().port}`);
        const launcher = page.getByRole('button', { name: 'Open agency insights' });
        const dialog = page.getByRole('dialog', { name: 'Agency insights', exact: true });
        await launcher.focus();
        await page.keyboard.press('Enter');
        await dialog.waitFor();
        const question = page.getByLabel('Your question (required)');
        await page.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA');
        await page.getByRole('button', { name: 'Which issues could we fix quickly?' }).click();
        assert.equal(await question.inputValue(), 'Which issues could we fix quickly?');
        assert.equal(await question.evaluate((node) => node === document.activeElement), true);
        assert.equal(sends, 0);
        await page.getByLabel('Property scope').selectOption('5');
        await question.fill('Which issues need attention?');
        await page.keyboard.press('Enter');
        assert.equal(sends, 0);
        assert.equal(await question.inputValue(), 'Which issues need attention?\n');
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(await launcher.evaluate((node) => node === document.activeElement), true);
        await launcher.click();
        await dialog.waitFor();
        assert.equal(await question.inputValue(), 'Which issues need attention?\n');
        await page.waitForFunction(() => !document.querySelector('select').disabled);
        await page.getByRole('button', { name: 'Send question' }).click();
        await page.getByRole('button', { name: 'Preparing answer...' }).waitFor();
        const transcript = page.getByRole('region', { name: 'Conversation', exact: true });
        await transcript.getByText('Which issues need attention?', { exact: true }).waitFor();
        await transcript.getByText('Sending...', { exact: true }).waitFor();
        assert.equal(await question.evaluate((node) => node === document.activeElement), true);
        await question.fill('How can we verify those improvements?');
        assert.equal(sends, 1);
        await page.getByRole('status').getByText('Preparing answer. You can close this window and return later.', { exact: true }).waitFor();
        releasePost();
        await transcript.getByText('Sending...', { exact: true }).waitFor({ state: 'hidden' });
        assert.equal(await question.inputValue(), 'How can we verify those improvements?');
        assert.equal(await transcript.getByText('Which issues need attention?', { exact: true }).count(), 1);
        assert.equal(await page.getByRole('button', { name: 'Close agency insights' }).isEnabled(), true);
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        complete = true;
        await launcher.click();
        await page.getByRole('link', { name: 'Agency property insights' }).waitFor();
        await page.getByRole('status').getByText('Answer ready in Conversation.', { exact: true }).waitFor();
        assert.equal(await question.inputValue(), 'How can we verify those improvements?');
        assert.equal(await page.getByLabel('Property scope').isDisabled(), true);
        const layout = await question.evaluate((node) => {
            const transcript = document.querySelector('[role="region"]');
            const box = node.getBoundingClientRect();
            return {
                afterTranscript: Boolean(transcript.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING),
                belowTranscript: box.top >= transcript.getBoundingClientRect().bottom,
                visible: box.top >= 0 && box.bottom <= window.innerHeight,
            };
        });
        assert.deepEqual(layout, { afterTranscript: true, belowTranscript: true, visible: true });

        complete = false;
        await page.getByRole('button', { name: 'Send question' }).click();
        await transcript.getByText('How can we verify those improvements?', { exact: true }).waitFor();
        await question.fill('Keep this next draft');
        await transcript.evaluate((node) => { node.scrollTop = 0; });
        await page.waitForTimeout(100);
        complete = true;
        await page.getByRole('button', { name: 'Send question' }).waitFor();
        assert.equal(await question.inputValue(), 'Keep this next draft');
        assert.equal(await question.evaluate((node) => node === document.activeElement), true);
        assert.equal(await transcript.evaluate((node) => node.scrollTop), 0);
        assert.equal(await transcript.getByText('You', { exact: true }).count(), 2);

        await page.addScriptTag({ path: path.join(root, 'crawler', 'node_modules', 'axe-core', 'axe.min.js') });
        const violations = await page.evaluate(async () => (await window.axe.run(document.querySelector('dialog'))).violations);
        assert.deepEqual(violations.map((item) => ({ id: item.id, impact: item.impact })), []);
        for (const dark of [false, true]) {
            await page.evaluate((enabled) => document.documentElement.classList.toggle('dark', enabled), dark);
            const metrics = await dialog.evaluate((node) => ({
                overflow: node.scrollWidth > node.clientWidth,
                scrollWidth: node.scrollWidth, clientWidth: node.clientWidth,
                width: node.getBoundingClientRect().width,
                viewport: window.innerWidth,
                overflowing: Array.from(node.querySelectorAll('*')).filter((child) => child.scrollWidth > child.clientWidth).map((child) => ({
                    tag: child.tagName, class: child.className, width: child.getBoundingClientRect().width,
                    scrollWidth: child.scrollWidth, clientWidth: child.clientWidth,
                    overflowWrap: getComputedStyle(child).overflowWrap,
                })),
            }));
            assert.equal(metrics.overflow, false, JSON.stringify(metrics));
            assert.ok(metrics.width <= metrics.viewport - 16);
            const themedViolations = await page.evaluate(async () => (await window.axe.run(document.querySelector('dialog'))).violations);
            assert.deepEqual(themedViolations.map((item) => item.id), []);
        }
        for (let index = 0; index < 12; index++) {
            await page.keyboard.press('Tab');
            assert.equal(await page.getByRole('button', { name: 'Background action', includeHidden: true }).evaluate((node) => node === document.activeElement), false);
        }
        await page.setViewportSize({ width: 320, height: 480 });
        await question.focus();
        await page.getByRole('button', { name: 'Send question' }).focus();
        const sendVisible = await page.getByRole('button', { name: 'Send question' }).evaluate((node) => {
            const box = node.getBoundingClientRect();
            const dialogBox = node.closest('dialog').getBoundingClientRect();
            return box.top >= dialogBox.top && box.bottom <= dialogBox.bottom && box.bottom <= window.innerHeight;
        });
        assert.equal(sendVisible, true, 'Composer controls must remain reachable on short viewports');
        await page.setViewportSize({ width: 320, height: 720 });
        await page.getByLabel('Saved conversation').selectOption('');
        invalid = true;
        await question.fill('Retry this question');
        await page.getByRole('button', { name: 'Send question' }).click();
        await page.getByText('Please enter a useful question.', { exact: true }).waitFor();
        assert.equal(await question.getAttribute('aria-invalid'), 'true');
        assert.equal(await question.evaluate((node) => node === document.activeElement), true);
        assert.equal(await question.inputValue(), 'Retry this question');
        invalid = false;
        complete = false;
        failAnswer = true;
        await question.fill('Question to retry after provider failure');
        await page.getByRole('button', { name: 'Send question' }).click();
        await page.getByText('Unable to prepare an answer. Please try again.', { exact: true }).first().waitFor();
        assert.equal(await question.inputValue(), 'Question to retry after provider failure');
        assert.equal(await page.getByRole('button', { name: 'Send question' }).isEnabled(), true);
        assert.equal(await question.evaluate((node) => node === document.activeElement), true);

        failAnswer = false;
        await page.getByRole('button', { name: 'Send question' }).click();
        await transcript.getByText('Thinking about your question...', { exact: true }).waitFor();
        await question.fill('Preserve this draft after a background failure');
        failAnswer = true;
        await page.getByRole('button', { name: 'Send question' }).waitFor();
        assert.equal(await question.inputValue(), 'Preserve this draft after a background failure');
        assert.equal(await question.evaluate((node) => node === document.activeElement), true);
        await page.getByRole('button', { name: 'Close agency insights' }).click();
        assert.equal(await launcher.evaluate((node) => node === document.activeElement), true);
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
});
