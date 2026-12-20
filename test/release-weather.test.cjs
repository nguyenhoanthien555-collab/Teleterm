const test = require('node:test');
const assert = require('node:assert/strict');

async function spatialFixture(t) {
    const {THREE} = await fixture(t);
    const {DynamicWeatherSpatialSystem} = await import('../public/js/world/dynamic-weather-spatial-system.js');
    class Weather extends DynamicWeatherSpatialSystem {
        createCanvasTexture() { return null; }
    }
    const scene = new THREE.Scene();
    return {THREE,scene,spatial:new Weather(scene)};
}

test('neon rain stays in uncovered Hub columns through quality changes and teleports', async t=>{
    const {spatial} = await spatialFixture(t);
    const {underRoof} = await import('../public/js/world/weather-system.js');
    const hub = {x:20,y:1.19,z:-13.6};
    assert.ok(underRoof(hub.x,hub.z));
    assert.ok(!underRoof(17.8,-9));
    assert.equal(spatial.weatherAt(hub,6),'clear');
    assert.equal(spatial.weatherAt(hub,19),'neon_rain');
    const pos = spatial.rainMesh.geometry.attributes.position;
    let drops = 0;
    for (let i=0;i<250;i++) {
        if (i%50===0) spatial.setParticleScale(i%100===0 ? 1 : .1);
        spatial.update(.05,i>=75 && i<125 ? {x:10,y:.2,z:65} : hub,22);
        if (!spatial.rainMesh.visible) continue;
        for (let j=0;j<spatial.rainMesh.geometry.drawRange.count;j++) {
            const x = pos.getX(j), z = pos.getZ(j);
            assert.ok(!underRoof(x,z));
            assert.equal(spatial.weatherAt({x,z},22),'neon_rain');
            if (pos.getY(j)<3) drops++;
        }
    }
    assert.ok(drops>0);
});

test('umbrella follows the NPC across cover and local rain during phase delays', async t=>{
    const {THREE,scene,spatial} = await spatialFixture(t);
    const {LivingNpcScheduleManager} = await import('../public/js/npc/living-npc-schedule.js');
    const group = new THREE.Group(), hand = new THREE.Bone();
    group.add(hand);
    const rig = {mappedBones:{RightHand:hand},currentAnim:'Thinking'};
    const agent = {def:{id:'kaede'},group,retargeter:rig};
    const weather = {weather:'clear'};
    const schedule = new LivingNpcScheduleManager(scene,{agents:[agent]},null,
        {dynamicWeather:spatial,worldComposition:{weather}});
    const check = (x,z,expected,viewer='clear')=>{
        group.position.set(x,1,z);
        schedule.update(.016,22,viewer);
        assert.equal(rig.holdingUmbrella,expected);
        assert.equal(schedule.umbrellas.get('kaede')?.visible ?? false,expected);
    };
    check(20,-11,true);
    hand.position.set(.1,.9,.4);
    check(17.8,-9,true);
    assert.ok(schedule.umbrellas.get('kaede').position.distanceTo(hand.position)<1e-6);
    check(20,-13.6,false,'neon_rain');
    check(10,65,false,'neon_rain');
    weather.weather = 'drizzle';
    check(10,65,true);
    check(-22,-25,false);
    weather.weather = 'rain';
    check(10,65,true);
    rig.currentAnim = 'SitTyping';
    check(20,-11,false);
});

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
    // Only the slanted tip crosses the east eave at 25.72 m.
    pos.setXYZ(0,25.73,2,-14);
    weather.updateRain(0,{x:22,y:0,z:-14});
    assert.equal(pos.getX(0),pos.getX(1));
    assert.equal(pos.getY(0),pos.getY(1));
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
