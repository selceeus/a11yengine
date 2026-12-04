'use strict';

const config = require('./config');
const { runAxe } = require('./axeRunner');
const { runScreenReader } = require('./screenReaderRunner');
const { runContent } = require('./contentRunner');
const { runKeyboard } = require('./keyboardRunner');
const { runInteractive } = require('./interactiveRunner');

function log(level, message) {
    const levels = { silent: 0, error: 1, warn: 2, info: 3 };
    if (levels[level] <= levels[config.logLevel]) {
        process.stderr.write(`[${level.toUpperCase()}] ${message}\n`);
    }
}

function withTimeout(promise, ms, label = 'operation') {
    return Promise.race([
        promise,
        new Promise((_, reject) =>
            setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms),
        ),
    ]);
}

async function auditPage(page, url, axeConfig) {
    const pageResult = await runAxe(page, axeConfig);

    let screenReaderViolations = [];
    if (config.screenReader.enabled) {
        try {
            const result = await runScreenReader(page, config.screenReader);
            screenReaderViolations = result.violations;
        } catch (error) {
            log('warn', `Screen reader check failed for ${url}: ${error.message}`);
        }
    }

    let contentViolations = [];
    let visibleText = '';
    if (config.content.enabled) {
        try {
            const result = await runContent(page, config.content);
            contentViolations = result.violations;
            visibleText = result.visibleText;
        } catch (error) {
            log('warn', `Content check failed for ${url}: ${error.message}`);
        }
    }

    let keyboardViolations = [];
    if (config.keyboard.enabled) {
        try {
            const result = await withTimeout(
                runKeyboard(page, config.keyboard),
                config.keyboard.timeoutMs ?? 10000,
                'keyboard check',
            );
            keyboardViolations = result.violations;
        } catch (error) {
            log('warn', `Keyboard check failed for ${url}: ${error.message}`);
        }
    }

    let interactiveViolations = [];
    if (config.interactive.enabled) {
        try {
            const result = await withTimeout(
                runInteractive(page, config.interactive),
                config.interactive.timeoutMs ?? 25000,
                'interactive check',
            );
            interactiveViolations = result.violations;
        } catch (error) {
            log('warn', `Interactive check failed for ${url}: ${error.message}`);
        }
    }

    return {
        ...pageResult,
        screenReaderViolations,
        contentViolations,
        visibleText,
        keyboardViolations,
        interactiveViolations,
    };
}

module.exports = { auditPage };
