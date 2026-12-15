/**
 * TELETERM 3D — Quest and bounty REST API.
 */

const express = require('express');
const questService = require('./quest-service');
const roomManager = require('../realtime/room-manager');
const logger = require('../logger');

const router = express.Router();

function handleAction(action) {
    return (req, res) => {
        const userId = req.authSession?.userId;
        if (!userId) return res.status(401).json({ success: false, error: 'sign_in_required' });
        const options = {
            canUseHostTools: req.authSession?.isOwner === true,
            position: roomManager.getPlayer(userId)?.position,
            phase: req.body?.phase || req.query.phase
        };

        try {
            return res.json(action(userId, req.body || {}, options));
        } catch (error) {
            if (error.code === 'profile_store_unavailable') {
                return res.status(503).json({ success: false, error: error.code });
            }
            logger.error(`[QuestRouter] ${req.method} ${req.path} failed: ${error.message}`);
            return res.status(500).json({ success: false, error: 'quest_action_failed' });
        }
    };
}

router.get('/state', handleAction((userId, _body, options) => ({
    success: true,
    ...questService.getClientQuestState(userId, options)
})));

for (const [path, method] of Object.entries({
    '/accept': 'acceptQuest',
    '/set-active': 'setActiveQuest',
    '/claim': 'claimQuest'
})) {
    router.post(path, express.json(), handleAction((userId, { questId }, options) => {
        if (typeof questId !== 'string' || !questId) return { success: false, error: 'questId_required' };
        return questService[method](userId, questId, options);
    }));
}

router.post('/event', express.json(), handleAction((userId, body, options) => {
    const eventType = body.eventType || body.type;
    if (typeof eventType !== 'string' || !eventType) return { success: false, error: 'eventType_required' };
    const data = body.data || {};
    if (eventType === 'terminal_command') {
        const legacyTest = options.canUseHostTools && typeof data.command === 'string' &&
            /npm\s+(?:run\s+)?test|jest|mocha|vitest|pytest/i.test(data.command);
        return questService.recordEvent(userId, eventType, { isTest: data.isTest === true || legacyTest }, options);
    }
    return questService.recordEvent(userId, eventType, data, options);
}));

module.exports = router;
