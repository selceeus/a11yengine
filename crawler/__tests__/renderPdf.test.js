'use strict';

jest.mock('playwright', () => ({
    chromium: {
        launch: jest.fn(),
    },
}));

const { chromium } = require('playwright');
const { renderPdf } = require('../renderPdf');

describe('renderPdf', () => {
    it('returns a tagged PDF and blocks external resource requests', async () => {
        const pdfBytes = Buffer.from('%PDF-test');
        const session = {
            send: jest.fn().mockResolvedValue({ data: pdfBytes.toString('base64') }),
        };
        const page = {
            setContent: jest.fn().mockResolvedValue(undefined),
            emulateMedia: jest.fn().mockResolvedValue(undefined),
            evaluate: jest.fn().mockResolvedValue(undefined),
        };
        const context = {
            route: jest.fn().mockResolvedValue(undefined),
            newPage: jest.fn().mockResolvedValue(page),
            newCDPSession: jest.fn().mockResolvedValue(session),
        };
        const browser = {
            newContext: jest.fn().mockResolvedValue(context),
            close: jest.fn().mockResolvedValue(undefined),
        };
        chromium.launch.mockResolvedValue(browser);

        const pdf = await renderPdf('<!doctype html><h1>Report</h1>');

        expect(pdf).toEqual(pdfBytes);
        expect(context.route).toHaveBeenCalledWith('**/*', expect.any(Function));
        expect(session.send).toHaveBeenCalledWith(
            'Page.printToPDF',
            expect.objectContaining({ generateTaggedPDF: true, generateDocumentOutline: true }),
        );
        expect(browser.close).toHaveBeenCalled();
    });
});
