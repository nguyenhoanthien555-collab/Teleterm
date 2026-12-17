import * as THREE from 'three';

export function createHandheldItemMesh(itemDef) {
    if (!itemDef?.holdable) return null;
    const group = new THREE.Group();
    group.name = `handheld_item_${itemDef.id}`;

    if (itemDef.id === 'drink_milk' || itemDef.id === 'drink_juice') {
        const milk = itemDef.id === 'drink_milk';
        const paper = new THREE.MeshStandardMaterial({ color: milk ? 0xfff8df : 0xffad31 });
        const foil = new THREE.MeshStandardMaterial({ color: milk ? 0x4483cc : 0x579948 });
        group.add(new THREE.Mesh(new THREE.BoxGeometry(.046, .09, .042), paper));
        group.add(new THREE.Mesh(new THREE.BoxGeometry(.047, .024, .043), foil));
        const top = new THREE.Mesh(new THREE.BoxGeometry(.044, .018, .006), foil);
        top.position.y = .05;
        group.add(top);
        if (!milk) {
            const straw = new THREE.Mesh(new THREE.CylinderGeometry(.002, .002, .042, 6), paper);
            straw.position.set(.013, .062, .01);
            group.add(straw);
        }
    } else if (['drink_green_tea', 'drink_soda', 'drink_coffee'].includes(itemDef.id)) {
        const topMat = new THREE.MeshStandardMaterial({
            color: 0xe2e8f0,
            roughness: 0.32,
            metalness: 0.40
        });

        // Authentic Japanese Ocha Can Texture (Emerald green metallic gradient, gold borders, tea kanji)
        const canCanvas = document.createElement('canvas');
        canCanvas.width = 256;
        canCanvas.height = 256;
        const cctx = canCanvas.getContext('2d');

        const [edge, center, label, caption] = {
            drink_green_tea: ['#064e3b', '#10b981', 'お茶', 'GREEN TEA'],
            drink_coffee: ['#291810', '#915434', '珈琲', 'BLACK'],
            drink_soda: ['#42711c', '#94c93b', 'ラムネ', 'MELON']
        }[itemDef.id];
        const cgrad = cctx.createLinearGradient(0, 0, 256, 0);
        cgrad.addColorStop(0.0, edge);
        cgrad.addColorStop(0.5, center);
        cgrad.addColorStop(1.0, edge);
        cctx.fillStyle = cgrad;
        cctx.fillRect(0, 0, 256, 256);

        // Gold metallic trim lines
        cctx.fillStyle = '#fbbf24';
        cctx.fillRect(0, 16, 256, 6);
        cctx.fillRect(0, 234, 256, 6);

        // Gold tea seal badge
        cctx.strokeStyle = '#fef3c7';
        cctx.lineWidth = 3;
        cctx.strokeRect(88, 70, 80, 116);
        cctx.fillStyle = '#fef3c7';
        cctx.font = 'bold 38px "Noto Serif JP", serif, sans-serif';
        cctx.textAlign = 'center';
        cctx.textBaseline = 'middle';
        cctx.fillText(label, 128, 120, 76);

        cctx.font = 'bold 12px sans-serif';
        cctx.fillText(caption, 128, 165);

        const canTex = new THREE.CanvasTexture(canCanvas);
        canTex.colorSpace = THREE.SRGBColorSpace;
        const canMat = new THREE.MeshStandardMaterial({
            map: canTex,
            roughness: 0.32,
            metalness: 0.45
        });

        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.098, 20), canMat);
        body.position.set(0, 0, 0);
        group.add(body);

        // Silver beveled rim & lid (top of can)
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.0244, 0.024, 0.006, 20), topMat);
        rim.position.set(0, 0.048, 0);
        group.add(rim);

        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.0238, 0.004, 20), topMat);
        lid.position.set(0, 0.051, 0);
        group.add(lid);

        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.002, 0.013), topMat);
        tab.position.set(0, 0.053, 0.005);
        group.add(tab);

        // Silver bottom rim
        const bottomRim = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.0244, 0.005, 20), topMat);
        bottomRim.position.set(0, -0.048, 0);
        group.add(bottomRim);
    } else if (itemDef.id === 'reward_coffee_mug') {
        const mugMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 });
        const coffeeMat = new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.1 });
        const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.065, 16), mugMat);
        group.add(mug);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.003, 6, 16), mugMat);
        handle.position.x = 0.031;
        group.add(handle);
        const coffee = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.01, 16), coffeeMat);
        coffee.position.y = 0.028;
        group.add(coffee);
    } else if (itemDef.id === 'drink_water_bottle' || itemDef.id === 'drink_ramune') {
        const ramune = itemDef.id === 'drink_ramune';
        const bottleMat = new THREE.MeshStandardMaterial({
            color: ramune ? 0x4ddcc6 : 0x38bdf8,
            roughness: 0.15,
            metalness: 0.1,
            transparent: true,
            opacity: 0.82
        });
        const capMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 });
        const profile = ramune
            ? [[0,-60],[23,-60],[23,8],[14,19],[20,34],[12,49],[12,60],[0,60]]
            : [[0,-60],[22,-60],[22,38],[12,50],[12,60],[0,60]];
        const body = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r/1000,y/1000)), 16), bottleMat);
        group.add(body);
        const label = new THREE.Mesh(new THREE.CylinderGeometry(.0235,.0235,.031,16), capMat);
        label.position.y = -.024;
        group.add(label);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.018, 16), capMat);
        cap.position.y = 0.068;
        group.add(cap);
    } else if (itemDef.id === 'item_cyber_phone') {
        const phoneMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.2, metalness: 0.8 });
        const screenMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
        const phone = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.09, 0.006), phoneMat);
        group.add(phone);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.040, 0.082), screenMat);
        screen.position.z = 0.0032;
        group.add(screen);
    } else if (itemDef.id === 'item_dev_book') {
        const coverMat = new THREE.MeshStandardMaterial({ color: 0x831843, roughness: 0.6 });
        const pageMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 });
        const book = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.02), coverMat);
        group.add(book);
        const pages = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.106, 0.016), pageMat);
        pages.position.x = 0.003;
        group.add(pages);
    } else if (itemDef.id === 'item_bamboo_rod' || itemDef.id === 'item_golden_rod') {
        buildRod(group, itemDef.id === 'item_golden_rod');
    } else if (itemDef.id === 'item_grilled_fish' || itemDef.id === 'item_burnt_fish' || (itemDef.type === 'raw_fish') || itemDef.id.startsWith('fish_')) {
        const isBurnt = itemDef.id === 'item_burnt_fish';
        const isRaw = itemDef.type === 'raw_fish' || itemDef.id.startsWith('fish_') || itemDef.id.includes('koi') || itemDef.id.includes('salmon');

        // Cooked fish use a skewer. Fresh catches rest across the palm.
        if (!isRaw) {
            const skewerMat = new THREE.MeshStandardMaterial({
                color: 0xd97706,
                roughness: 0.85,
                metalness: 0.05
            });
            const skewer = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.34, 8), skewerMat);
            skewer.position.set(0, 0.06, 0);
            group.add(skewer);
        }

        // Fish Body
        const fishMat = new THREE.MeshStandardMaterial({
            color: isBurnt ? 0x1c1917 : (isRaw ? 0x0284c7 : 0xb45309), // Crispy golden roast vs raw blue vs burnt charcoal
            roughness: isBurnt ? 0.95 : (isRaw ? 0.35 : 0.60),
            metalness: isRaw ? 0.25 : 0.10
        });

        const fishBody = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.15, 8), fishMat);
        fishBody.position.set(0, 0.10, 0);
        fishBody.scale.set(1.4, 1.0, 0.7); // Flattened fish shape
        group.add(fishBody);

        // Tail fin
        const tailGeo = new THREE.ConeGeometry(0.022, 0.045, 4);
        tailGeo.rotateX(Math.PI);
        const tail = new THREE.Mesh(tailGeo, fishMat);
        tail.position.set(0, 0.01, 0);
        tail.scale.set(1.5, 1.0, 0.4);
        group.add(tail);

        // Head cone
        const headGeo = new THREE.ConeGeometry(0.018, 0.042, 6);
        const head = new THREE.Mesh(headGeo, fishMat);
        head.position.set(0, 0.19, 0);
        head.scale.set(1.3, 1.0, 0.7);
        group.add(head);
        if (isRaw) {
            for (const part of group.children) {
                part.position.z = part.position.y - 0.10;
                part.position.y = 0;
                part.rotation.x = Math.PI / 2;
            }
        }
    } else if (itemDef.id === 'item_onsen_herbal_tea' || itemDef.id === 'drink_matcha') {
        const bowlMat = new THREE.MeshStandardMaterial({ color: itemDef.id === 'drink_matcha' ? 0xf8e8c3 : 0x451a03, roughness: 0.3, metalness: 0.2 });
        const teaMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.2 });
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.018, 0.045, 16), bowlMat);
        group.add(bowl);
        const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.005, 16), teaMat);
        tea.position.y = 0.016;
        group.add(tea);
    } else if (itemDef.id === 'item_lofi_boombox') {
        const boxMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 });
        const speakerMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.028), boxMat);
        group.add(box);
        [-0.025, 0.025].forEach(ox => {
            const spk = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.004, 12), speakerMat);
            spk.rotation.x = Math.PI / 2;
            spk.position.set(ox, 0, 0.015);
            group.add(spk);
        });
    }

    return group;
}

// All rod parts use a common +Y axis. The tip is an actual shaft endpoint.
function buildRod(group, golden) {
    const grip = new THREE.MeshStandardMaterial({ color: golden ? 0x292046 : 0x663925, roughness: 0.82 });
    const trim = new THREE.MeshStandardMaterial({ color: golden ? 0xffd45b : 0xca9851, metalness: 0.48 });
    const cane = new THREE.MeshStandardMaterial({ color: golden ? 0xf4bc38 : 0xb97937, roughness: 0.55 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.28, 10), grip);
    handle.name = 'rod_handle';
    const base = handle.geometry.parameters.height / 2;
    const length = golden ? 1.71 : 1.61;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.013, length, 10), cane);
    shaft.name = 'rod_shaft';
    shaft.position.y = base + length / 2;
    const tip = new THREE.Object3D();
    tip.name = 'rod_tip_marker';
    tip.position.y = base + length;
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 12), trim);
    reel.rotation.z = Math.PI / 2;
    reel.position.set(-0.025, 0.087, 0);
    group.add(handle, reel, shaft, tip);
    for (const y of [-base + 0.008, base]) {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.016, 10), trim);
        collar.position.y = y;
        group.add(collar);
    }
}

// The mesh belongs to this avatar only. Material maps include the tea label texture.
export function attachHandheld(owner, mesh, profile) {
    const rig = owner.retargeter;
    const hand = rig?.mappedBones?.RightHand;
    const old = owner.handheldItemMesh;
    if (old) {
        old.removeFromParent();
        const materials = new Set();
        old.traverse(part => {
            part.geometry?.dispose();
            if (part.material) materials.add(part.material);
        });
        for (const material of materials) {
            material.map?.dispose();
            material.dispose();
        }
    }
    owner.handheldItemMesh = null;
    owner.rodTipObject = null;
    if (!rig) return;
    rig.heldMesh = null;
    rig.rodPitch = null;
    rig.drinkHoldState = null;
    rig.setHandPose('empty_hand');
    if (!mesh || !hand || !profile) return;
    mesh.position.fromArray(profile.localPosition);
    mesh.rotation.set(...profile.localRotation);
    mesh.scale.fromArray(profile.localScale);
    mesh.userData.pose = profile.id;
    hand.add(mesh);
    rig.heldMesh = owner.handheldItemMesh = mesh;
    owner.rodTipObject = mesh.getObjectByName('rod_tip_marker') || null;
    rig.setHandPose(profile.id);
    if (owner.rodTipObject && rig.model?.parent) aimRod(mesh, rig.model.parent, 0.38);
}

export function carryPose(rig) {
    const pose = rig.heldMesh.userData.pose;
    if (rig.holdingUmbrella || rig.jumpState !== 'GROUNDED') return 'empty_hand';
    if (rig.isSeated) return rig.drinkTargets && ['small_can', 'bottle', 'mug'].includes(pose) ? pose : 'empty_hand';
    if (/^(Idle|Walk|Run|Sprint|Wave)$/i.test(rig.currentAnim)) return pose;
    if (['DrinkCan', 'Coffee'].includes(rig.currentAnim) && ['small_can', 'bottle', 'mug'].includes(pose)) return pose;
    if (rig.currentAnim === 'Reading' && pose === 'book') return pose;
    return 'empty_hand';
}

const up = new THREE.Vector3(0, 1, 0);
const axis = new THREE.Vector3();
const inverseHand = new THREE.Quaternion();
const handScale = new THREE.Vector3();

// Keep the grip in palm space, but aim the shaft in the player's casting frame.
// Inverse wrist rotation cancels the animated forearm roll of each avatar.
export function aimRod(mesh, root, pitch) {
    const hand = mesh.parent;
    hand.getWorldQuaternion(inverseHand).invert();
    hand.getWorldScale(handScale);
    mesh.scale.setScalar(1 / Math.max(0.001, Math.abs(handScale.y)));
    axis.set(-0.23, Math.sin(pitch), Math.cos(pitch)).normalize();
    root.getWorldQuaternion(mesh.quaternion);
    axis.applyQuaternion(mesh.quaternion).applyQuaternion(inverseHand);
    mesh.quaternion.setFromUnitVectors(up, axis);
}
