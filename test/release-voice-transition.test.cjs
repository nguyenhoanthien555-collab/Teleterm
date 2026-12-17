const test = require('node:test');
const assert = require('node:assert/strict');
const { VoiceChatManager } = require('../public/js/voice-chat-manager.js');

test('a world change cancels a pending offer without closing the replacement peer', async t => {
    const sent = [];
    let offers = 0;
    global.window = { multiplayerClient: { send: packet => sent.push(packet) } };
    global.RTCPeerConnection = class {
        addTransceiver() { return {}; }
        createOffer() { offers++; return { sdp: 'offer' }; }
        close() { this.connectionState = 'closed'; }
    };
    t.after(() => {
        delete global.window;
        delete global.RTCPeerConnection;
    });
    const manager = Object.create(VoiceChatManager.prototype);
    manager.peers = new Map();
    manager.updatePeerMicrophone = async () => {};
    const pending = manager.initiatePeerConnection('friend');
    const previous = manager.peers.get('friend');
    manager.disconnectPeer('friend');
    const current = manager.getOrCreatePeer('friend');
    previous.pc.onconnectionstatechange();
    previous.pc.onicecandidate({ candidate: {} });
    await pending;
    assert.equal(manager.peers.get('friend'), current);
    assert.equal(offers, 0);
    assert.deepEqual(sent, []);
});
