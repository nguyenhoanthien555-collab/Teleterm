const test = require('node:test');
const assert = require('node:assert/strict');

test('afternoon showers use shared game time and respect manual and verification overrides', async () => {
    const { WeatherSystem } = await import('../public/js/world/weather-system.js');
    const w = Object.create(WeatherSystem.prototype);
    w.syncWeather(15.24);
    assert.equal(w.weather, 'clear');
    w.syncWeather(15.25);
    assert.equal(w.weather, 'rain');
    w.syncWeather(16.5);
    assert.equal(w.weather, 'clear');
    w.timeOfDay = 16;
    w.setWeather('clear');
    w.syncWeather(16);
    assert.equal(w.weather, 'clear');
    w.setVerificationStatus('FAILED');
    w.setWeather('auto');
    assert.equal(w.weather, 'drizzle');
    w.setVerificationStatus(null);
    assert.equal(w.weather, 'rain');
});

async function fixture(t) {
    const THREE = await import('three');
    const { WeatherSystem } = await import('../public/js/world/weather-system.js');
    const before = globalThis.window;
    globalThis.window = { innerWidth: 430 };
    t.after(() => {
        if (before === undefined) delete globalThis.window;
        else globalThis.window = before;
    });
    const weather = Object.create(WeatherSystem.prototype);
    weather.scene = new THREE.Scene();
    weather.initRain();
    weather.rainParticles.material.opacity = .7;
    return { weather, THREE };
}

test('rain follows world height and teleports without dragging drops or reallocating the buffer', async t => {
    const { weather } = await fixture(t);
    const rain = weather.rainParticles;
    const pos = rain.geometry.attributes.position;
    const data = pos.array;
    assert.equal(rain.isLineSegments, true);
    for (const player of [{ x: 10.5, y: -.2, z: 74 }, { x: -25, y: 1.6, z: -55 }]) {
        weather.updateRain(.016, player);
        assert.equal(pos.array, data);
        for (let i = 0; i < pos.count; i += 2) {
            assert.ok(Math.abs(pos.getX(i) - player.x) <= 13);
            assert.ok(Math.abs(pos.getZ(i) - player.z) <= 13);
            assert.ok(pos.getY(i) >= player.y - 2 && pos.getY(i) <= player.y + 10);
            assert.ok(pos.getY(i + 1) > pos.getY(i));
        }
        data[0] = player.x;
        weather.updateRain(0, { ...player, x: player.x + .5 });
        assert.equal(data[0], player.x);
    }
    rain.material.opacity = 0;
    const version = pos.version;
    weather.updateRain(.016, null);
    assert.equal(rain.visible, false);
    assert.equal(pos.version, version);
});

test('rain streaks collapse beneath tea and Hub roofs but stay visible outside', async t => {
    const { weather } = await fixture(t);
    const pos = weather.rainParticles.geometry.attributes.position;
    for (const [x,z] of [[-22,-25],[22,-14]]) {
        pos.setXYZ(0,x,1,z);
        pos.setXYZ(2,x,1,z + 5);
        weather.updateRain(0,{ x, y:0, z });
        assert.equal(pos.getY(0), pos.getY(1));
        assert.equal(pos.getX(0), pos.getX(1));
        assert.ok(pos.getY(3) > pos.getY(2));
    }
});

test('rain darkens daytime sky and silhouettes while keeping night darker than day', async t => {
    const { weather, THREE } = await fixture(t);
    weather.sunLight = new THREE.DirectionalLight();
    weather.hemiLight = new THREE.HemisphereLight();
    weather.stormColor = new THREE.Color();
    weather.scene.fog = new THREE.FogExp2();
    const phase = y => {
        const uniforms = {
            uSkyTopColor: { value: new THREE.Color() },
            uSkyHorizonColor: { value: new THREE.Color() },
            uWetnessIntensity: { value: 0 }
        };
        weather.sunLight.intensity = 1;
        weather.hemiLight.intensity = 1;
        weather.applyStormLight({ globalAtmosphereUniforms: uniforms, sunDirection: { y } });
        return uniforms;
    };
    const day = phase(1);
    assert.ok(weather.sunLight.intensity < weather.hemiLight.intensity);
    assert.ok(day.uWetnessIntensity.value > .8);
    assert.ok(day.uSkyHorizonColor.value.equals(weather.scene.fog.color));
    assert.ok(phase(-1).uSkyTopColor.value.b < day.uSkyTopColor.value.b);
    weather.rainParticles.material.opacity = 0;
    assert.equal(phase(1).uWetnessIntensity.value, 0);
    assert.equal(weather.sunLight.intensity, 1);
});
