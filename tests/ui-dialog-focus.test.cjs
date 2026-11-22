const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const esbuild = require('esbuild');
const { chromium } = require('../crawler/node_modules/playwright');

test('controlled dialogs restore their opener or fall back to the page heading', async () => {
    const root = path.resolve(__dirname, '..');
    const bundle = await esbuild.build({
        stdin: {
            contents: `
                import React, { useState } from 'react';
                import { createRoot } from 'react-dom/client';
                import { Dialog, DialogContent, DialogTitle } from './resources/js/components/ui/dialog';
                import { useDialogFocusReturn } from './resources/js/hooks/use-dialog-focus-return';
                function App() {
                    const [open, setOpen] = useState(false);
                    const [showOpener, setShowOpener] = useState(true);
                    const { rememberOpener, restoreFocus } = useDialogFocusReturn();
                    return <main><h1>Page heading</h1>
                        {showOpener && <button onClick={(event) => {rememberOpener(event.currentTarget); setOpen(true);}}>Open</button>}
                        <Dialog open={open} onOpenChange={setOpen}>
                            <DialogContent onCloseAutoFocus={restoreFocus}>
                                <DialogTitle>Example</DialogTitle>
                                <button onClick={() => setOpen(false)}>Close</button>
                                <button onClick={() => {setShowOpener(false); setOpen(false);}}>Remove opener and close</button>
                            </DialogContent>
                        </Dialog>
                    </main>;
                }
                createRoot(document.getElementById('root')).render(<App />);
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
        const opener = page.getByRole('button', { name: 'Open' });
        const dialog = page.getByRole('dialog', { name: 'Example' });
        await opener.click();
        await dialog.waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        await page.waitForFunction(
            () => document.activeElement?.textContent === 'Open',
        );
        assert.equal(
            await opener.evaluate(
                (element) => element === document.activeElement,
            ),
            true,
        );
        await opener.click();
        await dialog
            .getByRole('button', { name: 'Remove opener and close' })
            .click();
        await dialog.waitFor({ state: 'hidden' });
        await page.waitForFunction(
            () => document.activeElement?.textContent === 'Page heading',
        );
        assert.equal(
            await page
                .getByRole('heading', { name: 'Page heading' })
                .evaluate((element) => element === document.activeElement),
            true,
        );
    } finally {
        if (browser) await browser.close();
        await new Promise((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
    }
});
