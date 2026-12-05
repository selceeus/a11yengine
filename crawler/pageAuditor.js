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

async function withTimeout(promise, ms, label = 'operation') {
    let timer;
    try {
        return await Promise.race([
            promise,
            new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
            }),
        ]);
    } finally {
        clearTimeout(timer);
    }
}

async function auditPage(page, url, axeConfig, { skipInteractive = false, redactMessage = (message) => message } = {}) {
    const pageResult = await runAxe(page, axeConfig);

    let screenReaderViolations = [];
    if (config.screenReader.enabled) {
        try {
            const result = await runScreenReader(page, config.screenReader);
            screenReaderViolations = result.violations;
        } catch (error) {
            log('warn', redactMessage(`Screen reader check failed for ${url}: ${error.message}`));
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
            log('warn', redactMessage(`Content check failed for ${url}: ${error.message}`));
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
            log('warn', redactMessage(`Keyboard check failed for ${url}: ${error.message}`));
        }
    }

    let interactiveViolations = [];
    if (config.interactive.enabled && !skipInteractive) {
        try {
            const result = await withTimeout(
                runInteractive(page, config.interactive),
                config.interactive.timeoutMs ?? 25000,
                'interactive check',
            );
            interactiveViolations = result.violations;
        } catch (error) {
            log('warn', redactMessage(`Interactive check failed for ${url}: ${error.message}`));
        }
    }

    return {
        ...pageResult,
        screenReaderViolations,
        contentViolations,
        visibleText,
        keyboardViolations,
        interactiveViolations,
        ...(skipInteractive ? { interactiveSkipped: true } : {}),
    };
}

module.exports = { auditPage };
