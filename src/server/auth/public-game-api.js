'use strict';

const routesByMethod = {
    GET: new Set([
        '/health', '/status', '/version', '/multiplayer/telemetry',
        '/auth/desktop/session', '/auth/desktop/oauth/start', '/auth/desktop/callback',
        '/dev/me', '/dev/leaderboard', '/dev/inventory', '/dev/coins', '/dev/shop/catalog',
        '/quests/state'
    ]),
    POST: new Set([
        '/auth/desktop/guest', '/auth/desktop/logout', '/auth/desktop/refresh', '/auth/desktop/exchange',
        '/dev/profile', '/dev/upload-avatar', '/dev/inventory', '/dev/vending/vend', '/dev/shop/buy', '/dev/shop/sell',
        '/quests/accept', '/quests/set-active', '/quests/claim', '/quests/event'
    ]),
    DELETE: new Set(['/auth/desktop/account'])
};

function publicGameApi(request, response, next) {
    const method = request.method === 'HEAD' ? 'GET' : request.method;
    const route = request.path.replace(/\/$/, '');
    if (!routesByMethod[method]?.has(route)) {
        return response.status(404).json({ success: false, error: 'api_not_found' });
    }
    return next();
}

module.exports = publicGameApi;
