'use strict';

class JourneyActionError extends Error {}

async function submitForm(page, locator, timeoutMs) {
    const startedAt = Date.now();
    let onNavigation;
    let timer;
    const navigation = new Promise((resolve) => {
        onNavigation = (frame) => {
            if (frame === page.mainFrame()) {
                resolve();
            }
        };
        page.on('framenavigated', onNavigation);
    });

    try {
        const result = await locator.evaluate((element) => {
            if (!(element instanceof HTMLFormElement)) {
                return { form: false };
            }

            const formPrototype = HTMLFormElement.prototype;
            const target = element.getAttribute('target') || document.querySelector('base[target]')?.getAttribute('target') || '';
            const action = new URL(Object.getOwnPropertyDescriptor(formPrototype, 'action').get.call(element));
            if ((target && target.toLowerCase() !== '_self') || !['http:', 'https:'].includes(action.protocol)) {
                return { form: true, unsupportedTarget: true };
            }

            let submitEvent = null;
            const rememberSubmit = (event) => { submitEvent = event; };
            element.addEventListener('submit', rememberSubmit, true);
            try {
                formPrototype.requestSubmit.call(element);
            } finally {
                element.removeEventListener('submit', rememberSubmit, true);
            }

            return {
                form: true,
                navigates: submitEvent !== null
                    && !submitEvent.defaultPrevented
                    && Object.getOwnPropertyDescriptor(formPrototype, 'method').get.call(element) !== 'dialog',
            };
        }, { timeout: timeoutMs });

        if (!result.form) {
            throw new JourneyActionError('A submit action must target a form.');
        }

        if (result.unsupportedTarget) {
            throw new JourneyActionError('A submit action must stay in the current page and use HTTP or HTTPS.');
        }

        if (result.navigates) {
            const remaining = timeoutMs - (Date.now() - startedAt);
            if (remaining <= 0) {
                throw new JourneyActionError(`Journey submit action timed out after ${timeoutMs}ms.`);
            }

            await Promise.race([
                navigation,
                new Promise((_, reject) => {
                    timer = setTimeout(() => reject(new JourneyActionError(`Journey submit action timed out after ${timeoutMs}ms.`)), remaining);
                }),
            ]);

            const loadTimeout = timeoutMs - (Date.now() - startedAt);
            if (loadTimeout <= 0) {
                throw new JourneyActionError(`Journey submit action timed out after ${timeoutMs}ms.`);
            }
            await page.waitForLoadState('domcontentloaded', { timeout: loadTimeout });
        }
    } finally {
        page.off('framenavigated', onNavigation);
        clearTimeout(timer);
    }
}

/**
 * Execute one action on an existing page. The caller must enforce navigation
 * origin and exclusion rules before using interaction actions in a scan.
 *
 * @param {import('playwright').Page} page
 * @param {{action: string, url?: string, selector?: string, value?: string|null}} step
 * @param {number} timeoutMs
 */
async function executeJourneyAction(page, step, timeoutMs) {
    if (!step || typeof step !== 'object' || !Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
        throw new JourneyActionError('Journey action configuration is invalid.');
    }

    if (step.action === 'visit') {
        if (typeof step.url !== 'string' || step.url.trim() === '') {
            throw new JourneyActionError('A visit action requires a URL.');
        }

        return page.goto(step.url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
    }

    if (!['click', 'fill', 'select', 'check', 'press', 'submit', 'wait_for'].includes(step.action)) {
        throw new JourneyActionError('Journey action is unsupported.');
    }

    if (typeof step.selector !== 'string' || step.selector.trim() === '') {
        throw new JourneyActionError(`A ${step.action} action requires a selector.`);
    }

    if (['fill', 'select', 'press'].includes(step.action) && typeof step.value !== 'string') {
        throw new JourneyActionError(`A ${step.action} action requires a value.`);
    }

    if (step.action === 'press' && step.value.trim() === '') {
        throw new JourneyActionError('A press action requires a key.');
    }

    if (step.action === 'check' && step.value != null && !['true', 'false'].includes(step.value)) {
        throw new JourneyActionError('A check action requires a true or false value.');
    }

    try {
        const locator = page.locator(step.selector);
        const options = { timeout: timeoutMs };

        switch (step.action) {
        case 'click':
            return await locator.click(options);
        case 'fill':
            return await locator.fill(step.value, options);
        case 'select':
            return await locator.selectOption(step.value, options);
        case 'check':
            return await locator.setChecked(step.value !== 'false', options);
        case 'press':
            return await locator.press(step.value, options);
        case 'wait_for':
            return await locator.waitFor({ ...options, state: 'visible' });
        case 'submit':
            return await submitForm(page, locator, timeoutMs);
        }
    } catch (error) {
        if (error instanceof JourneyActionError) {
            throw error;
        }

        const reason = error?.name === 'TimeoutError' ? `timed out after ${timeoutMs}ms` : 'failed';
        throw new JourneyActionError(`Journey ${step.action} action ${reason}.`);
    }
}

module.exports = { executeJourneyAction };
