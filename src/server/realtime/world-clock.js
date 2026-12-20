'use strict';

// Every packet describes the instant at which it is sent, including joins
// between scheduled broadcasts. Reads never move the reference time.
function clockSnapshot({gameTime, cycleMinutes, lastTick}, serverTime = Date.now()) {
    const elapsed = Math.max(0, serverTime - lastTick);
    const hours = (gameTime + elapsed * 24 / (cycleMinutes * 60000)) % 24;
    return {gameTime: Number(hours.toFixed(4)) % 24, cycleMinutes, serverTime};
}

module.exports = {clockSnapshot};
