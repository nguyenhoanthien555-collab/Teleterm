import * as THREE from 'three';

// Seamless, slowly shearing cloud banks. Sample the same tile at three scales
// instead of evaluating a volumetric ray march on mobile.
function cloudNoise() {
    const size = 256, data = new Uint8Array(size * size);
    let state = 9761;
    for (let i = 0; i < data.length; i++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        data[i] = state >>> 24;
    }
    const map = new THREE.DataTexture(data, size, size, THREE.RedFormat);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.minFilter = map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    return map;
}

export class KumorinWeather {
    constructor(scene) {
        scene.background = new THREE.Color(0x849699);
        scene.fog = new THREE.FogExp2(0x809699, .0105);
        this.skyLight = new THREE.HemisphereLight(0xd6e7f3, 0x799280, 1.22);
        const bounce = new THREE.DirectionalLight(0xd6ecff, .58);
        bounce.position.set(-12, 22, 10);
        bounce.castShadow = true;
        bounce.shadow.mapSize.width = 1024;
        bounce.shadow.mapSize.height = 1024;
        bounce.shadow.camera.near = 1;
        bounce.shadow.camera.far = 64;
        const d = 18;
        bounce.shadow.camera.left = -d;
        bounce.shadow.camera.right = d;
        bounce.shadow.camera.top = d;
        bounce.shadow.camera.bottom = -d;
        bounce.shadow.bias = -0.00018;
        bounce.shadow.normalBias = 0.032;
        bounce.shadow.radius = 3.0;
        bounce.shadow.intensity = 0.42;
        bounce.shadow.camera.updateProjectionMatrix();
        bounce.target.userData.isDynamic = true;
        this.bounceLight = bounce;
        this._bounceDir = new THREE.Vector3(-12, 22, 10).normalize();
        this._bounceRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this._bounceDir).normalize();
        this._bounceUp = new THREE.Vector3().crossVectors(this._bounceDir, this._bounceRight);
        scene.add(this.skyLight, bounce, bounce.target);
        this.time = { value: 0 };
        this.dome = new THREE.Mesh(new THREE.SphereGeometry(350, 32, 16),
            new THREE.ShaderMaterial({
                side: THREE.BackSide, depthWrite: false,
                uniforms: { noiseMap: { value: cloudNoise() }, clock: this.time },
                vertexShader: `
                    varying vec3 dir;
                    void main(){
                        dir = position;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
                        gl_Position.z = gl_Position.w;
                    }`,
                fragmentShader: `
                    varying vec3 dir;
                    uniform sampler2D noiseMap;
                    uniform float clock;
                    float field(vec2 p) {
                        vec2 a = floor(p), b = fract(p);
                        return texture2D(noiseMap,(a+b*b*(3.-2.*b)+.5)/256.).r;
                    }
                    void main() {
                        vec3 d = normalize(dir);
                        vec2 p = 2.7*d.xz/max(d.y+.13,.1);
                        p.x += clock*.041;
                        float f = field(p)*.54 + field(p*2.2 + clock*.012)*.27 +
                                  field(p*5.7)*.13 + field(p*14.)*.06;
                        vec3 bank = mix(vec3(.035,.052,.075),vec3(.245,.32,.37),smoothstep(.16,.82,f));
                        gl_FragColor=vec4(mix(vec3(.2,.3,.32),bank,smoothstep(.01,.35,d.y)),1.);
                        #include <tonemapping_fragment>
                        #include <colorspace_fragment>
                    }`
            }));
        this.dome.frustumCulled = false;
        this.dome.renderOrder = 50;
        scene.add(this.dome);
        const drops = new Float32Array(420 * 6);
        for (let i = 0; i < drops.length; i += 6) {
            drops[i] = Math.random() * 24 - 12;
            drops[i+1] = Math.random() * 14 - 3;
            drops[i+2] = Math.random() * 24 - 12;
            drops[i+3] = drops[i] + .018;
            drops[i+4] = drops[i+1] - .15;
            drops[i+5] = drops[i+2];
        }
        const lines = new THREE.BufferGeometry();
        lines.setAttribute('position', new THREE.BufferAttribute(drops, 3));
        this.rain = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({
            color: 0xc2d8da, transparent: true, opacity: .16, depthWrite: false
        }));
        this.rain.frustumCulled = false;
        scene.add(this.rain);
    }

    syncShadow(game, amount = 0) {
        const bounce = this.bounceLight;
        if (!bounce) return;
        const shadowsOn = !!(game?.renderer?.shadowMap?.enabled && game?.graphicsSettings?.shadowQuality !== 'off');
        bounce.castShadow = shadowsOn;
        if (!shadowsOn) return;

        const qualitySize = parseInt(game?.graphicsSettings?.shadowQuality, 10) || 1024;
        const targetSize = Math.min(1024, Math.max(512, qualitySize));
        if (bounce.shadow.mapSize.width !== targetSize || bounce.shadow.mapSize.height !== targetSize) {
            bounce.shadow.mapSize.width = targetSize;
            bounce.shadow.mapSize.height = targetSize;
            const d = targetSize <= 512 ? 14 : 18;
            const cam = bounce.shadow.camera;
            cam.left = -d;
            cam.right = d;
            cam.top = d;
            cam.bottom = -d;
            cam.updateProjectionMatrix();
            if (bounce.shadow.map) {
                bounce.shadow.map.dispose();
                bounce.shadow.map = null;
            }
            if (game?.renderer?.shadowMap) game.renderer.shadowMap.needsUpdate = true;
        }

        // Soft overcast penumbra matching Kumorin's misty mood (softens slightly during showers)
        bounce.shadow.intensity = 0.42 - amount * 0.14;

        // Ensure streamed Kumorin forest floor tiles receive the soft directional shadow
        const cells = game?.kumorin?.forest?.cells;
        if (cells) {
            for (const cell of cells.values()) {
                const floor = cell.group?.children?.[0];
                if (floor && !floor.receiveShadow && floor.name === 'Kumorin floor') {
                    floor.receiveShadow = true;
                }
            }
        }

        const p = game?.player?.position;
        if (p && bounce.target) {
            const cam = bounce.shadow.camera;
            const texelX = (cam.right - cam.left) / (bounce.shadow.mapSize.width || 1024);
            const texelY = (cam.top - cam.bottom) / (bounce.shadow.mapSize.height || 1024);
            const r = this._bounceRight;
            const u = this._bounceUp;
            const f = this._bounceDir;
            const projR = p.x * r.x + p.y * r.y + p.z * r.z;
            const projU = p.x * u.x + p.y * u.y + p.z * u.z;
            const projF = p.x * f.x + p.y * f.y + p.z * f.z;
            const snappedR = texelX > 0 ? Math.round(projR / texelX) * texelX : projR;
            const snappedU = texelY > 0 ? Math.round(projU / texelY) * texelY : projU;
            bounce.target.position
                .copy(r).multiplyScalar(snappedR)
                .addScaledVector(u, snappedU)
                .addScaledVector(f, projF);
            bounce.position
                .copy(bounce.target.position)
                .addScaledVector(f, 28);
            bounce.target.updateMatrixWorld();
            bounce.updateMatrixWorld();
        }
    }

    update(delta, game) {
        const t = this.time.value += delta;
        this.dome.position.copy(game.camera.position);
        // Shared 6-minute weather front. Long overcast lulls between showers.
        const phase = Date.now() / 360000 * 2 * Math.PI;
        const amount = THREE.MathUtils.smoothstep(Math.cos(phase), .47, .99);
        this.skyLight.intensity = 1.22 - amount * .22 + .045 * Math.sin(t * .2);
        this.syncShadow(game, amount);
        game.scene.fog.density = .0105 + amount * .003;
        this.rain.visible = amount > .01;
        if (this.rain.visible) {
            this.rain.position.copy(game.player.position);
            this.rain.material.opacity = .19 * amount;
            const attr = this.rain.geometry.attributes.position;
            const a = attr.array;
            for (let i = 0; i < a.length; i += 6) {
                a[i] += delta;
                a[i+1] -= delta * 9;
                if (a[i+1] < -3) {
                    a[i+1] += 14;
                    a[i] = Math.random() * 24 - 12;
                }
                a[i+3] = a[i] + .018;
                a[i+4] = a[i+1] - .15;
            }
            attr.needsUpdate = true;
        }
    }
}
