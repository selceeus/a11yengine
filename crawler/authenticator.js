'use strict';

const config = require('./config');

const AUTH_TYPES = new Set(['basic', 'header', 'cookie', 'form_login', 'storage_state']);

function originOf(url) {
    try {
        return new URL(url).origin;
    } catch {
        throw new Error('Authentication profile has an invalid origin.');
    }
}

function originsMatch(leftUrl, rightUrl) {
    try {
        return originOf(leftUrl) === originOf(rightUrl);
    } catch {
        return false;
    }
}

function validateAuth(auth) {
    if (
        !auth
        || !AUTH_TYPES.has(auth.type)
        || !auth.config
        || typeof auth.config !== 'object'
        || Array.isArray(auth.config)
    ) {
        throw new Error('Authentication profile is invalid.');
    }
}

function storageStateForOrigin(state, origin) {
    if (!state || !Array.isArray(state.cookies) || !Array.isArray(state.origins)) {
        throw new Error('Authentication profile is invalid.');
    }

    const host = new URL(origin).hostname.toLowerCase();
    const cookies = state.cookies.filter((cookie) => {
        if (
            !cookie
            || typeof cookie.domain !== 'string'
            || typeof cookie.name !== 'string'
            || typeof cookie.value !== 'string'
            || typeof cookie.path !== 'string'
        ) {
            return false;
        }
        const domain = cookie.domain.replace(/^\./, '').toLowerCase();

        return host === domain || host.endsWith(`.${domain}`);
    });

    const origins = state.origins.filter((entry) => entry?.origin === origin);

    return { cookies, origins };
}

function contextOptionsForAuth(auth, baseUrl) {
    if (!auth) {
        return {};
    }

    validateAuth(auth);
    const origin = originOf(baseUrl);

    if (auth.type === 'basic') {
        return {
            httpCredentials: {
                username: auth.config.username,
                password: auth.config.password,
                origin,
            },
        };
    }

    if (auth.type === 'storage_state') {
        const { origins } = storageStateForOrigin(auth.config.storage_state, origin);

        return {
            storageState: { cookies: [], origins },
        };
    }

    return {};
}

async function configureAuth(context, page, auth, baseUrl) {
    if (!auth) {
        return;
    }

    validateAuth(auth);
    const origin = originOf(baseUrl);
    let authHeaders = {};

    if (auth.type === 'header') {
        const headers = auth.config.headers;
        if (!headers || typeof headers !== 'object' || Array.isArray(headers)) {
            throw new Error('Authentication profile is invalid.');
        }

        authHeaders = Object.fromEntries(
            Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]),
        );
    }

    await context.route('**/*', (route) => {
        const request = route.request();
        let requestOrigin;
        try {
            requestOrigin = originOf(request.url());
        } catch {
            return route.fallback();
        }

        const headers = { ...request.headers() };
        if (requestOrigin !== origin) {
            delete headers.cookie;
            for (const name of Object.keys(authHeaders)) {
                delete headers[name.toLowerCase()];
            }
        } else {
            return route.fallback({ headers: { ...headers, ...authHeaders } });
        }

        return route.fallback({ headers });
    });

    if (auth.type === 'cookie') {
        if (!Array.isArray(auth.config.cookies)) {
            throw new Error('Authentication profile is invalid.');
        }

        await context.addCookies(auth.config.cookies.map((cookie) => ({
            name: cookie.name,
            value: cookie.value,
            url: `${origin}/`,
        })));
    }

    if (auth.type === 'storage_state') {
        const storageState = storageStateForOrigin(auth.config.storage_state, origin);
        const cookies = storageState.cookies.map((cookie) => {
            const url = new URL(origin);
            url.pathname = cookie.path.startsWith('/') ? cookie.path : `/${cookie.path}`;

            return {
                name: cookie.name,
                value: cookie.value,
                url: url.href,
                expires: cookie.expires,
                httpOnly: cookie.httpOnly,
                secure: cookie.secure,
                sameSite: cookie.sameSite,
            };
        });

        if (cookies.length > 0) {
            await context.addCookies(cookies);
        }
    }

    if (auth.type === 'form_login') {
        if (!originsMatch(auth.config.login_url, baseUrl)) {
            throw new Error('Authentication login URL must use the property origin.');
        }

        try {
            const response = await page.goto(auth.config.login_url, {
                waitUntil: 'domcontentloaded',
                timeout: config.navigationTimeoutMs,
            });
            if (!response || response.status() >= 400) {
                throw new Error('Login page could not be loaded.');
            }

            await page.locator(auth.config.username_selector).fill(auth.config.username);
            await page.locator(auth.config.password_selector).fill(auth.config.password);
            await page.locator(auth.config.submit_selector).click();

            if (auth.config.success_selector) {
                await page.locator(auth.config.success_selector).waitFor({
                    state: 'visible',
                    timeout: config.navigationTimeoutMs,
                });
            } else {
                await page.waitForURL(
                    (url) => url.href.includes(auth.config.success_url_pattern),
                    { waitUntil: 'domcontentloaded', timeout: config.navigationTimeoutMs },
                );
            }
        } catch {
            throw new Error('Authentication failed. Verify the profile settings and success condition.');
        }
    }
}

function secretValues(auth) {
    if (!auth || !auth.config || typeof auth.config !== 'object') {
        return [];
    }

    const secrets = [];
    for (const key of ['username', 'password']) {
        if (typeof auth.config[key] === 'string' && auth.config[key] !== '') {
            secrets.push(auth.config[key]);
        }
    }

    for (const value of Object.values(auth.config.headers || {})) {
        if (typeof value === 'string' && value !== '') {
            secrets.push(value);
        }
    }

    for (const cookie of auth.config.cookies || []) {
        if (typeof cookie?.value === 'string' && cookie.value !== '') {
            secrets.push(cookie.value);
        }
    }

    const collectStorageValues = (value) => {
        if (!value || typeof value !== 'object') {
            return;
        }

        for (const [key, child] of Object.entries(value)) {
            if (key === 'value' && typeof child === 'string' && child !== '') {
                secrets.push(child);
            } else {
                collectStorageValues(child);
            }
        }
    };
    collectStorageValues(auth.config.storage_state);

    return [...new Set(secrets)].sort((left, right) => right.length - left.length);
}

function secretVariants(secret) {
    const escapeHtml = (apostrophe) => secret
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", apostrophe);
    const encoded = encodeURIComponent(secret);

    return [
        secret,
        encoded,
        encoded.replace(/%[0-9A-F]{2}/g, (part) => part.toLowerCase()),
        new URLSearchParams({ value: secret }).toString().slice(6),
        escapeHtml('&#39;'),
        escapeHtml('&#039;'),
        escapeHtml('&#x27;'),
        JSON.stringify(secret).slice(1, -1),
    ];
}

function redactSecrets(value, auth, additionalSecrets = []) {
    const secrets = [...secretValues(auth), ...additionalSecrets]
        .filter((secret) => typeof secret === 'string' && secret !== '');
    const variants = [...new Set(secrets.flatMap(secretVariants))]
        .sort((left, right) => right.length - left.length);

    return variants.reduce((text, secret) => text.split(secret).join('[REDACTED]'), value);
}

function redactData(value, auth, additionalSecrets = [], path = []) {
    if (typeof value === 'string') {
        if (path.at(-2) === 'journeyStep' && path.at(-1) === 'key') {
            return value;
        }

        return redactSecrets(value, auth, additionalSecrets);
    }

    if (Array.isArray(value)) {
        return value.map((item, index) => redactData(item, auth, additionalSecrets, [...path, index]));
    }

    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [
            key,
            redactData(item, auth, additionalSecrets, [...path, key]),
        ]));
    }

    return value;
}

module.exports = {
    configureAuth,
    contextOptionsForAuth,
    originsMatch,
    redactData,
    redactSecrets,
};
