import * as THREE from 'three';
import { buildGate, buildSanctuary } from './kumorin-shrine.js';
import { KUMORIN_PLACES } from './kumorin-layout.js';

const lang = (vi,en) => window.TeleTermI18n?.getLanguage() === 'vi' ? vi : en;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const entrance = { x: -31.5, z: -24 };
const places = [
    [KUMORIN_PLACES.torii, 'Cổng đá', 'Stone gate'],
    [{ x: 0, z: 418 }, 'Chuông đền', 'Shrine bell'],
    [{ x: -220, z: -30 }, 'Hồ Tĩnh', 'Silent Lake'],
    [KUMORIN_PLACES.ridge, 'Đồi Gió', 'Wind Hill'],
    [KUMORIN_PLACES.sanctuary, 'Cổng phương Bắc', 'Northern sanctuary'],
    [{ x: 0, z: 508 }, 'Cổng trở về', 'Return gate']
];

function element(tag, text = '') {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
}

export class KumorinPortal {
    constructor(game) {
        this.game = game;
        this.valley = game.scene;
        this.ground = game.collisionSystem;
        this.benches = game.petCompanionSystem?.benches;
        this.active = this.busy = false;
        const { x, z } = entrance;
        buildGate(game.scene, x, game.getTerrainHeight(x,z), z, .45);
        for (const sign of [-1,1]) {
            const px = x + sign * 1.62;
            this.ground.obstacles.push({minX:px-.33, maxX:px+.33, minZ:z-.33, maxZ:z+.33});
        }
        this.dialog = element('dialog');
        this.dialog.id = 'kumorin-dialog';
        this.dialog.setAttribute('aria-labelledby','kumorin-heading');
        this.dialog.onclose = () => game.canvas.focus({preventScroll:true});
        this.curtain = element('div');
        this.curtain.id = 'kumorin-fade';
        this.chip = element('button','Kumorin');
        this.chip.id = 'kumorin-guide';
        this.chip.onclick = () => this.guide();
        document.body.append(this.dialog, this.curtain, this.chip);
    }

    actionAt(p) {
        if (!this.active) {
            if (Math.hypot(p.x-entrance.x,p.z-entrance.z) <= 3)
                return {id:'enter', label:lang('Đến Kumorin','Enter Kumorin')};
        } else if (Math.hypot(p.x,p.z-508) < 3.3) {
            return {id:'exit',label:lang('Về thung lũng','Return to Valley')};
        } else if (Math.hypot(p.x,p.z-416) < 3.4) {
            return {id:'bell',label:lang('Thỉnh chuông','Ring the bell')};
        } else if (Math.hypot(p.x-356,p.z+30) < 4.5) {
            return {id:'chimes',label:lang('Gõ chuông gió','Play wind chimes')};
        } else if (Math.hypot(p.x,p.z+470) < 4) {
            return {id:'meditate',label:lang('Ngồi thiền','Meditate')};
        }
    }

    interact(action) {
        if (action.id === 'meditate') {
            if (this.game.playerEmote) this.game.cancelPlayerAction();
            else this.game.playPlayerEmote('Meditate');
            return;
        }
        if (action.id === 'chimes') {
            if (performance.now() < this.nextRing) return;
            this.nextRing = performance.now() + 2300;
            this.game.spatialAudioZoneManager?.ringShrineBell(true);
            return;
        }
        if (action.id !== 'bell') return this.confirm();
        if (performance.now() < this.nextRing) return;
        this.nextRing = performance.now() + 3000;
        this.game.playPlayerEmote('Bow');
        this.game.spatialAudioZoneManager?.ringShrineBell();
    }

    panel(title, description) {
        this.game.clearPlayerInput();
        const heading = element('h2',title);
        heading.id = 'kumorin-heading';
        const close = element('button','×');
        close.setAttribute('aria-label',lang('Đóng','Close'));
        close.className = 'k-close';
        close.onclick = () => this.dialog.close();
        this.dialog.replaceChildren(close,element('small','霧の森   /   KUMORIN'),heading,element('p',description));
        if (!this.dialog.open) this.dialog.showModal();
    }

    confirm() {
        if (this.busy) return;
        this.panel(this.active ? lang('Về thung lũng?', 'Return to the valley?') : lang('Rừng Mây Thấp','Forest of Low Clouds'),
            this.active ? lang('Bạn sẽ trở lại cổng đá gần Onsen.', 'You’ll return to the stone gate near Onsen.')
                : lang('Bên kia cổng là rừng tuyết tùng. Chạm vào Kumorin để tìm đường về.', 'A cedar forest lies beyond the gate. Tap Kumorin to find your way back.'));
        const go = element('button',this.active ? lang('Trở về','Return') : lang('Bước qua cổng','Step through'));
        go.id = 'kumorin-cross';
        go.onclick = () => { this.dialog.close(); this.travel(); };
        this.dialog.append(go);
    }

    guide() {
        if (!this.active || this.busy) return;
        this.panel(lang('Đường rừng','Forest paths'),lang('Chọn một mốc để xem hướng đi.', 'Choose a landmark to track its direction.'));
        for (const point of places) {
            const item = element('button',lang(point[1],point[2]));
            const p = this.game.player.position;
            item.append(element('span', Math.round(Math.hypot(point[0].x-p.x,point[0].z-p.z))+' m'));
            item.onclick = () => { this.destination = point; this.dialog.close(); };
            this.dialog.append(item);
        }
        const back = element('button',lang('Trở về Onsen ngay','Return to Onsen now'));
        back.id = 'kumorin-rescue';
        back.onclick = () => this.confirm();
        this.dialog.append(back);
    }

    async prepare() {
        if (this.forest) return;
        const [{ KumorinForest }, { KumorinWeather }, { buildOutposts }] = await Promise.all([
            import('./kumorin-forest.js'), import('./kumorin-weather.js'), import('./kumorin-outposts.js')
        ]);
        const scene = new THREE.Scene();
        const forest = new KumorinForest(scene);
        forest.isKumorin = true;
        buildSanctuary(scene,forest);
        buildOutposts(scene,forest);
        forest.update(0,KUMORIN_PLACES.arrival);
        this.weather = new KumorinWeather(scene);
        this.forest = forest;
        this.scene = scene;
    }

    async travel() {
        if (this.busy) return;
        this.busy = true;
        const entering = !this.active;
        const client = window.multiplayerClient;
        this.game.cancelPlayerAction();
        this.game.clearPlayerInput();
        this.curtain.textContent = entering ? 'K U M O R I N' : 'A R A S H I Y A M A';
        this.curtain.classList.add('crossing');
        try {
            await wait(450);
            if (entering) await this.prepare();
            if (entering === this.active) return;
            const result = await client.requestWorldChange(entering ? 'kumorin' : 'valley');
            this.switchScene(entering,result.position);
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        } catch (error) {
            console.warn('World transition failed', error);
            this.game.onToast(lang('Không thể chuyển vùng. Hãy kết nối lại và thử lại.', 'Unable to travel. Check your connection and try again.'),'warning');
        } finally {
            this.curtain.classList.remove('crossing');
            this.busy = false;
        }
    }

    recover() {
        if (this.active) {
            this.dialog.close();
            this.switchScene(false,{x:entrance.x,z:entrance.z+2.5});
        }
    }

    switchScene(entering, position) {
        const w = this.game;
        this.active = entering;
        this.destination = null;
        w.scene = entering ? this.scene : this.valley;
        w.collisionSystem = entering ? this.forest : this.ground;
        w.photoStudio.scene = w.scene;
        document.body.classList.toggle('in-kumorin',entering);
        if (entering) {
            this.oldCamera = { pitch:w.targetCameraRotation.pitch, distance:w.targetCameraDistance };
            if (w.rodTipObject) {
                if (typeof window.playerInventory?.unequip === 'function') window.playerInventory.unequip();
                else w.unequipHandheldItem?.();
            }
            this.forest.update(0,position);
        }
        w.cameraRotation.yaw = w.targetCameraRotation.yaw = 0;
        w.cameraRotation.pitch = w.targetCameraRotation.pitch = entering ? .015 : this.oldCamera.pitch;
        w.cameraDistance = w.targetCameraDistance = entering ? 5.9 : this.oldCamera.distance;
        w.player.rotation.y = Math.PI;
        w.clearPlayerInput();
        w.teleportPlayer(position.x,position.z);
        const pets = w.petCompanionSystem;
        if (pets) {
            pets.scene = w.scene;
            pets.terrain = w.collisionSystem;
            pets.benches = entering ? [] : this.benches;
            if (pets.localPet) {
                pets.localPet.position.copy(w.player.position);
                pets.localPet.position.x -= 1;
                pets.localPet.velocity.set(0,0,0);
            }
        }
        for (const obj of [w.player,w.playerContactShadow,pets?.localPet?.group,w.zenFishing?.group]) {
            if (obj) {
                if (obj === w.playerContactShadow) {
                    obj.removeFromParent();
                    obj.matrixAutoUpdate = true;
                }
                w.scene.add(obj);
            }
        }
        w.updatePlayerContactShadow?.(0);
        if (entering) this.weather?.syncShadow?.(w, 0);
        else w.worldComposition?.weather?.syncSunLight?.(w.player?.position, w.dayNightCycle?.sunDirection);
        if (w.renderer?.shadowMap) w.renderer.shadowMap.needsUpdate = true;
    }

    update(delta) {
        const w = this.game, p = w.player.position;
        this.forest.update(delta,p);
        this.weather.update(delta,w);
        let label = 'Kumorin  ·  ' + lang('Đường rừng','Forest paths');
        if (this.destination) {
            const [at,vi,en] = this.destination;
            const dx = at.x - p.x, dz = at.z - p.z;
            const angle = Math.atan2(dx,-dz) + w.cameraRotation.yaw;
            const arrow = '↑↗→↘↓↙←↖'[(Math.round(angle*4/Math.PI)%8+8)%8];
            const distance = Math.round(Math.hypot(dx,dz));
            label = (distance < 4 ? '✓' : arrow) + '  ' + lang(vi,en) + ' · ' + distance + ' m';
        }
        if (this.chip.textContent !== label) this.chip.textContent = label;
    }
}
