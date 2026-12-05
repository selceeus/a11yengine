'use strict';

jest.mock('../axeRunner', () => ({ runAxe: jest.fn() }));
jest.mock('../screenReaderRunner', () => ({ runScreenReader: jest.fn() }));
jest.mock('../contentRunner', () => ({ runContent: jest.fn() }));
jest.mock('../keyboardRunner', () => ({ runKeyboard: jest.fn() }));
jest.mock('../interactiveRunner', () => ({ runInteractive: jest.fn() }));

const config = require('../config');
const { redactSecrets } = require('../authenticator');
const { auditPage } = require('../pageAuditor');
const { runAxe } = require('../axeRunner');
const { runScreenReader } = require('../screenReaderRunner');
const { runContent } = require('../contentRunner');
const { runKeyboard } = require('../keyboardRunner');
const { runInteractive } = require('../interactiveRunner');

test('skips state-changing checks and redacts errors during intermediate audits', async () => {
    const secret = 'a&private value';
    const previousLevel = config.logLevel;
    config.logLevel = 'warn';
    const stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);

    try {
        runAxe.mockResolvedValue({ url: 'https://example.com/', violations: [] });
        runScreenReader.mockRejectedValue(new Error(`failed for ${encodeURIComponent(secret)}`));
        runContent.mockResolvedValue({ violations: [], visibleText: '' });
        runKeyboard.mockResolvedValue({ violations: [] });

        const result = await auditPage({}, 'https://example.com/', {}, {
            skipInteractive: true,
            redactMessage: (message) => redactSecrets(message, null, [secret]),
        });

        expect(result.interactiveSkipped).toBe(true);
        expect(runInteractive).not.toHaveBeenCalled();
        expect(stderr.mock.calls.join('')).not.toContain(encodeURIComponent(secret));
        expect(stderr.mock.calls.join('')).toContain('[REDACTED]');
    } finally {
        config.logLevel = previousLevel;
        stderr.mockRestore();
    }
});
