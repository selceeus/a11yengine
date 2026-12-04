'use strict';

const { chromium } = require('playwright');

const MAX_HTML_BYTES = 5 * 1024 * 1024;
const MAX_PDF_BYTES = 20 * 1024 * 1024;

async function readHtmlFromStdin() {
    const chunks = [];
    let byteCount = 0;

    for await (const chunk of process.stdin) {
        byteCount += chunk.length;
        if (byteCount > MAX_HTML_BYTES) {
            throw new Error('PDF source exceeds the maximum supported size.');
        }
        chunks.push(chunk);
    }

    return Buffer.concat(chunks).toString('utf8');
}

async function renderPdf(html) {
    if (typeof html !== 'string' || html.trim() === '') {
        throw new Error('PDF source HTML is empty.');
    }

    const browser = await chromium.launch({ headless: true });

    try {
        const context = await browser.newContext();
        await context.route('**/*', (route) => route.abort());

        const page = await context.newPage();
        await page.setContent(html, { waitUntil: 'networkidle', timeout: 30000 });
        await page.emulateMedia({ media: 'print' });
        await page.evaluate(() => document.fonts.ready);

        const session = await context.newCDPSession(page);
        const result = await session.send('Page.printToPDF', {
            printBackground: true,
            preferCSSPageSize: true,
            generateTaggedPDF: true,
            generateDocumentOutline: true,
        });

        const pdf = Buffer.from(result.data, 'base64');
        if (!pdf.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
            throw new Error('Chromium returned an invalid PDF document.');
        }
        if (pdf.length > MAX_PDF_BYTES) {
            throw new Error('Generated PDF exceeds the maximum supported size.');
        }

        return pdf;
    } finally {
        await browser.close();
    }
}

async function main() {
    const html = await readHtmlFromStdin();
    const pdf = await renderPdf(html);
    process.stdout.write(pdf);
}

if (require.main === module) {
    main().catch((error) => {
        process.stderr.write(`${error.message}\n`);
        process.exitCode = 1;
    });
}

module.exports = { renderPdf };
