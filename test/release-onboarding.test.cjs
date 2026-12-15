const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teleterm-onboarding-'));
process.env.TELETERM_USER_DATA_PATH = dataDir;
const profileRepo = require('../src/server/persistence/profile-repository');
const quests = require('../src/server/progression/quest-service');
const roomManager = require('../src/server/realtime/room-manager');
const { QUEST_DEFINITIONS } = require('../src/server/progression/quest-definitions');

const def = id => QUEST_DEFINITIONS.find(quest => quest.id === id);
const status = (id, state) => state.quests.find(quest => quest.id === id).status;
const kiosk = { position: def('Q101').steps[1].targetPos };

after(async () => {
    const logDir = path.join(dataDir, 'logs');
    await fs.promises.unlink(path.join(logDir, 'teleterm.log'));
    fs.rmdirSync(logDir);
    for (const name of fs.readdirSync(dataDir)) {
        fs.unlinkSync(path.join(dataDir, name));
    }
    fs.rmdirSync(dataDir);
});

test('Guest onboarding follows the Hub checks, unlocks the next quest and awards XP once', () => {
    const guest = 'new-guest';
    const start = quests.getClientQuestState(guest);
    assert.equal(start.activeQuest.id, 'Q101');
    assert.equal(status('Q102', start), 'LOCKED');
    assert.equal(status('Q105', start), 'HOST_REQUIRED');
    assert.equal(status('B203', start), 'HOST_REQUIRED');
    assert.equal(quests.acceptQuest(guest, 'Q102').error, 'locked');
    assert.equal(quests.setActiveQuest(guest, 'Q105').error, 'host_required');
    assert.equal(quests.recordEvent(guest, 'terminal_command', { isTest: true }).error, 'host_required');
    assert.equal(quests.recordEvent(guest, 'inspect_hub_kiosk', {}, kiosk).anyProgress, false);

    quests.recordEvent(guest, 'talk_npc', { target: 'lumina' });
    assert.equal(quests.acceptQuest(guest, 'Q101').quest.currentStepIndex, 1);
    assert.equal(quests.recordEvent(guest, 'inspect_hub_kiosk', {}, { position: { x: 0, z: 0 } }).anyProgress, false);
    const version = quests.recordEvent(guest, 'inspect_hub_kiosk', {}, kiosk);
    assert.equal(version.autoCompletedQuests[0].id, 'Q101');
    assert.equal(version.state.activeQuest.id, 'Q102');
    assert.equal(profileRepo.get(guest).totalXp, 60);
    assert.equal(quests.recordEvent(guest, 'inspect_hub_kiosk', {}, kiosk).anyProgress, false);

    const report = quests.recordEvent(guest, 'run_world_diagnostics', {}, kiosk);
    assert.equal(report.state.activeQuest.currentStep.target, 'Sakura');
    const qa = quests.recordEvent(guest, 'talk_npc', { target: 'sakura' });
    assert.equal(qa.state.activeQuest.id, 'Q104');
    assert.deepEqual(qa.state.unlockedTitles, ['Code Pilgrim', 'Test Knight']);
    assert.ok(qa.state.unlockedEmotes.includes('bow'));
    assert.ok(qa.state.unlockedLofiTracks.some(track => track.id === 'track_sakura_blossom'));
    assert.equal(quests.recordEvent(guest, 'talk_npc', { target: 'sakura' }).anyProgress, false);
    assert.equal(quests.claimQuest(guest, 'Q102').success, false);

    const reopened = new profileRepo.ProfileRepository(path.join(dataDir, '.dev_metaverse_profiles.json'));
    assert.equal(reopened.get(guest).questState.quests.Q102.status, 'COMPLETED');
    assert.equal(reopened.get(guest).totalXp, 160);
});

test('Existing host progress survives visiting as a Guest and private alternatives remain available', () => {
    const owner = 'existing-host';
    const profile = profileRepo.getOrCreate(owner);
    profile.questState = {
        activeQuestId: 'Q105',
        quests: {
            Q101: { id: 'Q101', status: 'ACTIVE', currentStepIndex: 1 },
            Q105: { id: 'Q105', status: 'ACTIVE', currentStepIndex: 1 }
        }
    };
    profileRepo.save(profile);

    assert.equal(quests.getClientQuestState(owner).activeQuest.id, 'Q101');
    const host = { canUseHostTools: true };
    assert.equal(status('Q105', quests.getClientQuestState(owner, host)), 'LOCKED');
    const version = quests.recordEvent(owner, 'terminal_command', {}, host);
    assert.equal(status('Q101', version.state), 'COMPLETED');
    assert.equal(status('Q105', version.state), 'ACTIVE');
    assert.equal(quests.setActiveQuest(owner, 'Q105', host).quest.currentStepIndex, 1);
    const qa = quests.recordEvent(owner, 'terminal_command', { isTest: true }, host);
    assert.equal(qa.state.quests.find(quest => quest.id === 'Q102').currentStepIndex, 1);
    assert.equal(quests.recordEvent(owner, 'ai_prompt', { tool: 'codex' }, host).autoCompletedQuests[0].id, 'Q105');
});

test('The lake bridge, overlook bench, and coastal pier match playable locations', () => {
    const guest = 'explorer-guest';
    quests.recordEvent(guest, 'talk_npc', { target: 'Lumina' });
    quests.recordEvent(guest, 'inspect_hub_kiosk', {}, kiosk);
    quests.recordEvent(guest, 'run_world_diagnostics', {}, kiosk);
    quests.recordEvent(guest, 'talk_npc', { target: 'Sakura' });

    const alpine = def('Q104');
    assert.equal(quests.recordEvent(guest, 'reach_region', {}, { position: { x: 0, z: -40 } }).anyProgress, false);
    assert.equal(quests.recordEvent(guest, 'reach_region', {}, { position: alpine.steps[0].targetPos }).anyProgress, true);
    const seat = quests.recordEvent(guest, 'sit_anchor', { anchorId: 'hilltop_panorama_bench', category: 'bench' });
    assert.equal(seat.autoCompletedQuests[0].id, 'Q104');

    quests.recordEvent(guest, 'interact_object', { target: 'vintage-bicycle' });
    roomManager.addPlayer(guest, null, profileRepo.get(guest));
    roomManager.updatePlayerMovement(guest, { x: 10.5, y: 0.2, z: 98 }, 0, 'idle');
    const position = roomManager.getPlayer(guest).position;
    assert.equal(position.z, 98);
    const pier = quests.recordEvent(guest, 'reach_region', {}, { position });
    assert.equal(pier.autoCompletedQuests[0].id, 'B202');
    roomManager.updatePlayerMovement(guest, { x: 0, y: 0, z: 0 }, 0, 'idle');
    assert.deepEqual(roomManager.removePlayer(guest).position, { x: 0, y: 0, z: 0 });
});

test('Phase quests require the correct action and persist the same one-time XP rewards as story quests', () => {
    const guest = 'night-guest';
    const night = { phase: 'night' };
    assert.equal(status('Q_TOD_NIGHT', quests.getClientQuestState(guest, night)), 'ACTIVE');
    assert.equal(status('Q_TOD_NIGHT', quests.getClientQuestState(guest, { phase: 'dawn' })), 'PHASE_LOCKED');
    assert.equal(quests.recordEvent(guest, 'talk_npc', { target: 'Kaede' }, night).anyProgress, false);
    assert.equal(quests.recordEvent(guest, 'dance_near_npc', { target: 'Kaede' }, { phase: 'dawn' }).anyProgress, false);
    assert.equal(quests.recordEvent(guest, 'dance_near_npc', { target: 'Sakura' }, night).anyProgress, false);
    assert.equal(quests.recordEvent(guest, 'dance_near_npc', { target: 'Kaede' }, night).autoCompletedQuests[0].id, 'Q_TOD_NIGHT');
    assert.equal(quests.recordEvent(guest, 'dance_near_npc', { target: 'Kaede' }, night).anyProgress, false);
    assert.equal(status('Q_TOD_NIGHT', quests.getClientQuestState(guest)), 'COMPLETED');
    assert.equal(profileRepo.get(guest).totalXp, 300);
});
