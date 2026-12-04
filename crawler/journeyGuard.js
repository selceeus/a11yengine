'use strict';

const { originsMatch } = require('./authenticator');

async function guardJourneyNavigation(context, page, baseUrl, excludePatterns) {
    let failure = null;
    let disposed = false;

    function recordFailure(message) {
        failure ||= message;
    }

    function blockedReason(url, isNavigation) {
        if (isNavigation && !originsMatch(baseUrl, url)) {
            return 'Journey navigation outside the property origin was blocked.';
        }

        if (excludePatterns.some((pattern) => url.toLowerCase().includes(pattern.toLowerCase()))) {
            return 'Journey navigation or request to an excluded path was blocked.';
        }

        return null;
    }

    const handleRoute = async (route) => {
        const request = route.request();
        const navigation = request.isNavigationRequest();
        const resourceType = request.resourceType();

        if (navigation) {
            let isPopup;
            try {
                isPopup = request.frame().page() !== page;
            } catch {
                isPopup = true;
            }

            if (isPopup) {
                recordFailure('Journey popups are not supported.');
                await route.abort('blockedbyclient');
                return;
            }
        }

        if (navigation || resourceType === 'xhr' || resourceType === 'fetch') {
            const reason = blockedReason(request.url(), navigation);
            if (reason) {
                recordFailure(reason);
                await route.abort('blockedbyclient');
                return;
            }
        }

        await route.fallback();
    };

    await context.route('**/*', handleRoute);

    const client = await context.newCDPSession(page);
    await client.send('Fetch.enable', {
        patterns: ['Document', 'XHR', 'Fetch'].map((resourceType) => ({
            urlPattern: '*',
            resourceType,
            requestStage: 'Request',
        })),
    });

    const handlePausedRequest = (event) => {
        const reason = blockedReason(event.request.url, event.resourceType === 'Document');
        if (reason) {
            recordFailure(reason);
        }

        const command = reason ? 'Fetch.failRequest' : 'Fetch.continueRequest';
        const parameters = reason
            ? { requestId: event.requestId, errorReason: 'BlockedByClient' }
            : { requestId: event.requestId };

        client.send(command, parameters).catch(() => {
            if (!disposed) {
                recordFailure('Journey navigation guard failed.');
            }
        });
    };
    client.on('Fetch.requestPaused', handlePausedRequest);

    const handlePopup = (popup) => {
        recordFailure('Journey popups are not supported.');
        popup.close().catch(() => {
            if (!disposed) {
                recordFailure('Journey popup could not be closed.');
            }
        });
    };
    context.on('page', handlePopup);

    return {
        assertAllowed() {
            if (failure) {
                throw new Error(failure);
            }
        },
        async dispose() {
            disposed = true;
            context.off('page', handlePopup);
            await context.unroute('**/*', handleRoute);
            client.off('Fetch.requestPaused', handlePausedRequest);
            await client.send('Fetch.disable');
            await client.detach();
        },
    };
}

module.exports = { guardJourneyNavigation };
