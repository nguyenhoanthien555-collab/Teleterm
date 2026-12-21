import * as THREE from 'three';
import { GALLERY } from './landmark-layout.js';

/**
 * TELETERM 3D — IN-WORLD CYBER PHOTO BILLBOARD & CO-OP GALLERY SCREEN
 * Displays shared snapshots from connected players in the Developer Hub plaza (17.5, 0, -16.0).
 * Features:
 * - 3D Cyber Billboard with illuminated bezel and hologram banner
 * - Listens to WebSocket 'photo_billboard_update' packets
 * - Strict VRAM leak protection: disposes previous textures before rebinding
 * - Default stylish cyber aesthetic preview when no photo has been shared
 */

export class InworldPhotoBillboard {
    constructor(scene, terrainSystem = null) {
        this.scene = scene;
        this.terrain = terrainSystem;
        const { x: bx, z: bz } = GALLERY;
        const by = (this.terrain && typeof this.terrain.getTerrainHeight === 'function')
            ? this.terrain.getTerrainHeight(bx, bz)
            : 0.85;
        this.position = new THREE.Vector3(bx, by, bz);
        this.currentTexture = null;

        this.group = new THREE.Group();
        this.group.position.copy(this.position);
        this.group.rotation.y = GALLERY.yaw;

        this.buildPhysicalBillboard();
        this.setDefaultScreen();

        this.scene.add(this.group);

        if (typeof window !== 'undefined') {
            window.inworldPhotoBillboard = this;
            this.onPhoto = (e) => {
                if (e.detail && e.detail.photoDataUrl) {
                    this.updatePhoto(e.detail.photoDataUrl, e.detail.caption || 'Shared Photo');
                }
            };
            this.onLanguage = () => {
                this.paintHeader();
                if (this.currentTexture === this.placeholder) this.setDefaultScreen();
            };
            window.addEventListener('teleterm:photo_shared', this.onPhoto);
            window.addEventListener('teleterm-language-changed', this.onLanguage);
        }
    }

    buildPhysicalBillboard() {
        // 1. Concrete Heavy Base
        const baseGeo = new THREE.BoxGeometry(GALLERY.width, 0.45, GALLERY.depth);
        const baseMat = new THREE.MeshStandardMaterial({ color: 0x21201d, roughness: 0.8, metalness: 0.2 });
        const baseMesh = new THREE.Mesh(baseGeo, baseMat);
        baseMesh.position.y = 0.025;
        this.group.add(baseMesh);

        // 2. Dual Support Pillars
        const pillarGeo = new THREE.BoxGeometry(0.2, 2.0, 0.3);
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0x774329, roughness: 0.82 });
        const p1 = new THREE.Mesh(pillarGeo, pillarMat);
        p1.position.set(-1.2, 1.125, 0);
        const p2 = new THREE.Mesh(pillarGeo, pillarMat);
        p2.position.set(1.2, 1.125, 0);
        this.group.add(p1);
        this.group.add(p2);

        // 3. Display Screen Frame
        const frameGeo = new THREE.BoxGeometry(3.0, 1.8, 0.15);
        const frameMat = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.3, metalness: 0.8 });
        const frameMesh = new THREE.Mesh(frameGeo, frameMat);
        // The camera traces a single sightline. At low pitch that ray can pass
        // under the screen while its lower edge still hides the player's head.
        // Include the posts in the ray target without drawing another surface.
        this.frame = new THREE.Mesh(new THREE.BoxGeometry(3.14, 3.6, .34), frameMat);
        this.frame.position.y = 1.8;
        this.frame.visible = false;
        this.group.add(this.frame);
        frameMesh.position.set(0, 2.6, 0);
        this.group.add(frameMesh);

        // Warm Terracotta Trim Ring
        const trimGeo = new THREE.BoxGeometry(3.08, 1.88, 0.08);
        const trimMat = new THREE.MeshStandardMaterial({ color: 0xd7a25f, roughness: .58 });
        const trimMesh = new THREE.Mesh(trimGeo, trimMat);
        trimMesh.position.set(0, 2.6, -0.01);
        this.group.add(trimMesh);

        // 4. Main Photo Canvas Screen
        const screenGeo = new THREE.PlaneGeometry(2.8, 1.6);
        this.screenMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: false
        });
        this.screenMesh = new THREE.Mesh(screenGeo, this.screenMat);
        this.screenMesh.position.set(0, 2.6, 0.08);
        this.group.add(this.screenMesh);
        const rear = this.screenMesh.clone();
        rear.position.z *= -1;
        rear.rotation.y = Math.PI;
        this.group.add(rear);
        this.rearMesh = rear;

        // 5. Header Hologram Banner
        const bannerCanvas = document.createElement('canvas');
        bannerCanvas.width = 512;
        bannerCanvas.height = 96;
        const bCtx = bannerCanvas.getContext('2d');
        bCtx.fillStyle = '#193b39';
        bCtx.fillRect(0, 0, 512, 96);
        bCtx.strokeStyle = '#d1ab67';
        bCtx.lineWidth = 3;
        bCtx.strokeRect(6, 6, 500, 84);
        bCtx.fillStyle = '#ffedc6';
        bCtx.font = 'bold 30px "Plus Jakarta Sans", "Segoe UI", sans-serif';
        bCtx.textAlign = 'center';
        const bannerTex = new THREE.CanvasTexture(bannerCanvas);
        this.paintHeader = () => {
            bCtx.fillStyle = '#193b39';
            bCtx.fillRect(10, 10, 492, 76);
            bCtx.fillStyle = '#ffedc6';
            bCtx.fillText(window.TeleTermI18n?.currentLang === 'vi' ? 'SAKURA   /   PHÒNG ẢNH' : 'SAKURA   /   GALLERY', 256, 59, 468);
            bannerTex.needsUpdate = true;
        };
        this.paintHeader();
        bannerTex.colorSpace = THREE.SRGBColorSpace;
        const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.36, .44, .1), new THREE.MeshBasicMaterial({ map: bannerTex }));
        plaque.position.set(0, 3.75, 0);
        this.group.add(plaque);
    }

    setDefaultScreen() {
        const c = this.placeholder?.image || document.createElement('canvas');
        c.width = 720;
        c.height = 405;
        const ctx = c.getContext('2d');

        // A valley print fills the frame until a guest shares a photograph.
        const grad = ctx.createLinearGradient(0, 0, 0, 405);
        grad.addColorStop(0, '#eda580');
        grad.addColorStop(.65, '#ffedc1');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 720, 405);
        ctx.fillStyle = '#fff4d2';
        ctx.beginPath();
        ctx.arc(521, 123, 80, 0, Math.PI * 2);
        ctx.fill();
        ['#b98578', '#647c78', '#315958', '#183738'].forEach((color, i) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(0, 405);
            for (let x = 0; x <= 720; x += 8) {
                ctx.lineTo(x, 147 + 45 * i + Math.sin(x * .011 + i * 2) * 40 + Math.cos(x * .046 + i) * 9);
            }
            ctx.lineTo(720, 405);
            ctx.fill();
        });
        ctx.fillStyle = '#fff3d6';
        ctx.font = 'bold 39px Georgia, serif';
        ctx.textAlign = 'center';
        const vi = window.TeleTermI18n?.currentLang === 'vi';
        ctx.fillText(vi ? 'Thung lũng Sakura' : 'Sakura Valley', 360, 336);
        ctx.fillStyle = '#eec589';
        ctx.font = '21px "Segoe UI", sans-serif';
        ctx.fillText(vi ? 'PHÒNG CHỤP ẢNH' : 'PHOTO STUDIO', 360, 375);

        if (!this.placeholder) {
            this.placeholder = new THREE.CanvasTexture(c);
            this.applyTexture(this.placeholder);
        } else this.placeholder.needsUpdate = true;
    }

    updatePhoto(dataUrl, caption = '') {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 640;
            canvas.height = 360;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, 640, 360);

            // Watermark footer
            ctx.fillStyle = 'rgba(24, 24, 26, 0.90)';
            ctx.fillRect(0, 310, 640, 50);
            ctx.fillStyle = '#00f0ff';
            ctx.font = 'bold 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
            ctx.fillText(caption || 'Shared by Player', 20, 342);

            const newTex = new THREE.CanvasTexture(canvas);
            newTex.minFilter = THREE.LinearFilter;
            newTex.magFilter = THREE.LinearFilter;
            this.applyTexture(newTex);
        };
        img.src = dataUrl;
    }

    applyTexture(newTexture) {
        newTexture.colorSpace = THREE.SRGBColorSpace;
        // CRITICAL VRAM LEAK PREVENTION: Dispose previous texture before replacing
        if (this.currentTexture) {
            if (this.currentTexture === this.placeholder) this.placeholder = null;
            this.currentTexture.dispose();
        }
        this.currentTexture = newTexture;
        this.screenMat.map = newTexture;
        this.screenMat.needsUpdate = true;
    }

    dispose() {
        window.removeEventListener('teleterm:photo_shared', this.onPhoto);
        window.removeEventListener('teleterm-language-changed', this.onLanguage);
        if (this.currentTexture) {
            this.currentTexture.dispose();
        }
        if (this.group) {
            this.scene.remove(this.group);
        }
    }
}
