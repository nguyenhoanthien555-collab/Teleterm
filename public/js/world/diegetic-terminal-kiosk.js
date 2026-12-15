import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { spatialAudioZoneManager } from './spatial-audio-zone-manager.js';
import { HUB_KIOSK, hubPosition } from './hub-layout.js';

/**
 * TELETERM 3D — DIEGETIC TERMINAL KIOSK SYSTEM
 * Physical terminal screen and guest-accessible checks at the Developer Hub.
 * Features:
 * - 3D physical console kiosk with glowing neon trims
 * - Dynamic CanvasTexture rendering 1024x640 terminal screen
 * - Raycast hover & Proximity [E] interaction
 * - Full keyboard input trapping with cursor blinking
 * - Positional 3D mechanical keystroke audio via PannerNode
 * - Integrated terminal shell (help, status, time, clear, neofetch, matrix, echo)
 */
export class DiegeticTerminalKiosk {
    constructor(scene, camera, liveTexture = null) {
        this.scene = scene;
        this.camera = camera;
        const { x, y, z } = hubPosition(HUB_KIOSK.x, HUB_KIOSK.z);
        this.kioskPos = new THREE.Vector3(x, y, z);
        this.screenPos = new THREE.Vector3(x, y + 1.37, z - 0.08);
        this.liveTexture = liveTexture;

        this.isFocused = false;
        this.cursorBlink = 0;
        this.isCursorVisible = true;
        this.isDirty = true;

        this.commandHistory = [];
        this.historyIndex = -1;
        this.currentInput = '';
        this.lines = [
            '====================================================',
            '   TELETERM // DIEGETIC WORKSTATION KIOSK v2.5      ',
            '====================================================',
            ' [SYSTEM] All sub-systems operational: WebGL2, Audio3D',
            ' [SYSTEM] Spatial audio linked to the Hub Kiosk',
            ' Gõ "help" để xem danh sách lệnh, phím [Esc] để thoát.',
            '----------------------------------------------------'
        ];

        this.group = new THREE.Group();
        this.group.name = 'HubTerminalKiosk';
        this.group.position.copy(this.kioskPos);

        this.initCanvasTexture();
        this.buildPhysicalKiosk();
        this.initInteractionHandlers();

        this.scene.add(this.group);
    }

    initCanvasTexture() {
        this.canvas = document.createElement('canvas');
        this.canvas.width = 1024;
        this.canvas.height = 640;
        this.ctx = this.canvas.getContext('2d');

        this.screenTexture = new THREE.CanvasTexture(this.canvas);
        this.screenTexture.colorSpace = THREE.SRGBColorSpace;
        this.screenTexture.minFilter = THREE.LinearFilter;
        this.screenTexture.magFilter = THREE.LinearFilter;
        this.screenTexture.generateMipmaps = false;

        this.renderCanvas();
    }

    buildPhysicalKiosk() {
        const enamel = new THREE.MeshStandardMaterial({ color: 0x355d55, roughness: 0.6 });
        const metal = new THREE.MeshStandardMaterial({ color: 0x303b3f, roughness: 0.54, metalness: 0.36 });
        const brass = new THREE.MeshStandardMaterial({ color: 0xc5a067, roughness: 0.46, metalness: 0.35 });
        const box = (width, height, depth, y, z, material, x = 0) => {
            const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 1, 0.022), material);
            mesh.position.set(x, y, z);
            mesh.receiveShadow = true;
            this.group.add(mesh);
            return mesh;
        };
        box(HUB_KIOSK.width, 0.115, HUB_KIOSK.depth, 0.0575, 0, metal);
        box(0.45, 1.12, 0.34, 0.66, 0.045, enamel).castShadow = true;
        box(0.27, 0.63, 0.038, 0.48, -0.13, metal);
        for (const x of [-0.145, 0.145]) box(0.022, 0.63, 0.02, 0.48, -0.155, brass, x);
        box(1.00, 0.64, 0.105, 1.37, 0.012, metal).rotation.x = 0.20;
        this.screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.91, 0.55), new THREE.MeshBasicMaterial({ map: this.screenTexture }));
        this.screenMesh.position.set(0, 1.37, -0.046);
        this.screenMesh.rotation.set(0.20, Math.PI, 0, 'XYZ');
        this.screenMesh.userData.isDiegeticTerminal = true;
        this.group.add(this.screenMesh);

        box(0.71, 0.08, 0.38, 0.89, -0.178, metal);
        box(0.615, 0.02, 0.24, 0.937, -0.227, brass);
        if (this.liveTexture) {
            const readout = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.19), new THREE.MeshBasicMaterial({ map: this.liveTexture }));
            readout.name = 'hub_kiosk_holoscreen';
            readout.position.set(0, 1.021, -0.15);
            readout.rotation.set(-0.15, Math.PI, 0, 'XYZ');
            this.group.add(readout);
        }

    }

    renderCanvas() {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;

        // Background: Warm Obsidian
        ctx.fillStyle = '#18181a';
        ctx.fillRect(0, 0, w, h);

        // Scanlines: Subtle warm amber/terracotta
        ctx.fillStyle = 'rgba(0, 240, 255, 0.025)';
        for (let y = 0; y < h; y += 4) {
            ctx.fillRect(0, y, w, 2);
        }

        // Header bar: Warm charcoal surface
        ctx.fillStyle = '#21201d';
        ctx.fillRect(0, 0, w, 52);
        ctx.fillStyle = '#00f0ff';
        ctx.font = 'bold 22px "Consolas", monospace';
        ctx.fillText('TELETERM // DIEGETIC KIOSK', 24, 34);

        ctx.fillStyle = this.isFocused ? '#52a373' : '#d49746';
        ctx.beginPath();
        ctx.arc(w - 180, 26, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#a39e93';
        ctx.font = '16px "Consolas", monospace';
        ctx.fillText(this.isFocused ? 'CONNECTED [ESC=EXIT]' : 'IDLE [PRESS E]', w - 160, 32);

        // Lines Output
        ctx.font = '20px "Consolas", monospace';
        const lineHeight = 32;
        const startY = 90;
        const maxVisible = 14;

        const visibleLines = this.lines.slice(-maxVisible);
        for (let i = 0; i < visibleLines.length; i++) {
            const line = visibleLines[i];
            if (line.startsWith('================') || line.startsWith('----------------')) {
                ctx.fillStyle = '#44403c';
            } else if (line.startsWith(' [SYSTEM]')) {
                ctx.fillStyle = '#00f0ff';
            } else if (line.startsWith(' [ERROR]')) {
                ctx.fillStyle = '#d66060';
            } else if (line.startsWith(' >')) {
                ctx.fillStyle = '#d49746';
            } else {
                ctx.fillStyle = '#edeae3';
            }
            ctx.fillText(line, 24, startY + i * lineHeight);
        }

        // Active prompt line
        const inputY = startY + visibleLines.length * lineHeight + 8;
        if (inputY < h - 20) {
            ctx.fillStyle = '#00f0ff';
            ctx.fillText('> ' + this.currentInput + (this.isCursorVisible && this.isFocused ? '█' : ''), 24, inputY);
        }

        this.screenTexture.needsUpdate = true;
        this.isDirty = false;
    }

    initInteractionHandlers() {
        this.boundKeydown = (e) => this.handleKeydown(e);
        window.addEventListener('keydown', this.boundKeydown, true);
    }

    handleKeydown(e) {
        if (!this.isFocused) return;
        e.stopImmediatePropagation();

        if (e.key === 'Escape') {
            e.preventDefault();
            this.setFocus(false);
            return;
        }
        if (e.key === 'Tab' || (e.target.closest?.('button') && ['Enter', ' '].includes(e.key))) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();

        // Trigger 3D Spatial Keystroke Audio
        spatialAudioZoneManager.playPositionalKeystroke(this.screenPos);

        if (e.key === 'Enter') {
            const cmd = this.currentInput.trim();
            this.lines.push(`> ${this.currentInput}`);
            if (cmd) {
                this.commandHistory.push(cmd);
                this.historyIndex = this.commandHistory.length;
                this.executeCommand(cmd);
            }
            this.currentInput = '';
            this.isDirty = true;
            return;
        }

        if (e.key === 'Backspace') {
            this.currentInput = this.currentInput.slice(0, -1);
            this.isDirty = true;
            return;
        }

        if (e.key === 'ArrowUp') {
            if (this.historyIndex > 0) {
                this.historyIndex--;
                this.currentInput = this.commandHistory[this.historyIndex] || '';
                this.isDirty = true;
            }
            return;
        }

        if (e.key === 'ArrowDown') {
            if (this.historyIndex < this.commandHistory.length - 1) {
                this.historyIndex++;
                this.currentInput = this.commandHistory[this.historyIndex] || '';
            } else {
                this.historyIndex = this.commandHistory.length;
                this.currentInput = '';
            }
            this.isDirty = true;
            return;
        }

        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            this.currentInput += e.key;
            this.isDirty = true;
        }
    }

    executeCommand(cmd) {
        const parts = cmd.split(' ');
        const main = parts[0].toLowerCase();
        const args = parts.slice(1).join(' ');

        switch (main) {
            case 'help':
                this.lines.push(' Lệnh hỗ trợ:');
                this.lines.push('   help       - Hiển thị bảng trợ giúp này');
                this.lines.push('   status     - Kiểm tra trạng thái hệ thống và 3D Audio');
                this.lines.push('   time       - Hiển thị thời gian và chu kỳ ngày đêm');
                this.lines.push('   version    - Kiểm tra phiên bản game');
                this.lines.push('   diagnostics - Kiểm tra thế giới');
                this.lines.push('   clear      - Xóa sạch màn hình');
                this.lines.push('   neofetch   - Hiển thị thông số cấu hình TeleTerm 3D');
                this.lines.push('   matrix     - Kích hoạt hiệu ứng ma trận ký tự xanh');
                this.lines.push('   echo <msg> - In ra thông điệp');
                this.lines.push('   exit       - Thoát chế độ Kiosk');
                break;

            case 'version':
                void this.runCheck('version');
                break;

            case 'diagnostics':
                void this.runCheck('diagnostics');
                break;

            case 'status': {
                const fps = window.openWorld3D?.performanceManager?.avgFps;
                this.lines.push(Number.isFinite(fps) ? ` [OK] WebGL2: ${Math.round(fps)} FPS trung bình` : ' [OK] WebGL2 Pipeline');
                this.lines.push(' [OK] Spatial Audio 3D: Hub Kiosk');
                this.lines.push(` [OK] Zone Biome: ${spatialAudioZoneManager.getActiveZone()}`);
                this.lines.push(' [OK] IndexedDB Persistence: TeleTerm3D_DB Connected');
                break;
            }

            case 'time': {
                const cycle = window.dayNightCycleSystem;
                if (cycle) {
                    this.lines.push(` [TIME] ${cycle.getTimeString()} - Pha: ${cycle.getCurrentPhase().name}`);
                } else {
                    this.lines.push(` [TIME] ${new Date().toLocaleTimeString()}`);
                }
                break;
            }

            case 'clear':
                this.lines = [];
                break;

            case 'neofetch':
                this.lines.push('  ____  ____  _____     OS: TeleTerm Cyber-OS x86_64');
                this.lines.push(' / ___||___ \\|___ /     Host: WebGL 2.0 (Three.js r128)');
                this.lines.push(' \\___ \\  __) | |_ \\     Kernel: ConPTY Node Realtime');
                this.lines.push('  ___) |/ __/ ___) |    Uptime: 24/7 Active');
                this.lines.push(' |____/|_____|____/     Memory: 60 FPS Steady Buffer');
                break;

            case 'matrix':
                this.lines.push(' 01010100 01100101 01101100 01100101 01010100');
                this.lines.push(' WAKE UP, CYBER OPERATOR... THE METAVERSE HAS YOU.');
                break;

            case 'echo':
                this.lines.push(' ' + (args || ''));
                break;

            case 'exit':
                this.setFocus(false);
                break;

            default:
                this.lines.push(` [ERROR] Lệnh không nhận diện: "${cmd}". Gõ "help" để xem hướng dẫn.`);
                break;
        }
    }

    setFocus(focused) {
        if (this.isFocused === focused) return;
        this.isFocused = focused;
        this.isDirty = true;
        this.renderCanvas();

        const world = window.openWorld3D;
        if (world) {
            world.isTypingInDiegeticKiosk = focused;
            world.clearPlayerInput();
            world.checkInteractions(focused);
        }
        if (focused) {
            const panel = this.panel || this.createPanel();
            this.updatePanelLanguage();
            this.panelResult.textContent = '';
            panel.showModal();
            this.panelHeading.focus();
        } else {
            this.panel?.close();
            world?.canvas.focus({ preventScroll: true });
        }
    }

    createPanel() {
        const panel = document.createElement('dialog');
        panel.className = 'hub-kiosk-panel';
        panel.setAttribute('aria-labelledby', 'hub-kiosk-heading');
        panel.innerHTML = `
            <header class="hub-kiosk-header">
                <h2 id="hub-kiosk-heading" tabindex="-1"></h2>
                <button type="button" data-action="close"></button>
            </header>
            <div class="hub-kiosk-actions">
                <button type="button" data-action="version"></button>
                <button type="button" data-action="diagnostics"></button>
            </div>
            <p class="hub-kiosk-result" role="status"></p>`;
        this.panelHeading = panel.querySelector('h2');
        this.panelResult = panel.querySelector('[role="status"]');
        this.panelActions = panel.querySelector('.hub-kiosk-actions');
        panel.addEventListener('click', event => {
            const action = event.target.closest('button')?.dataset.action;
            if (action === 'close') this.setFocus(false);
            if (action === 'version' || action === 'diagnostics') void this.runCheck(action);
        });
        panel.addEventListener('cancel', event => {
            event.preventDefault();
            this.setFocus(false);
        });
        document.body.append(panel);
        this.panel = panel;
        return panel;
    }

    get isVietnamese() {
        return window.questManager?.getLang() === 'vi';
    }

    updatePanelLanguage() {
        const vi = this.isVietnamese;
        this.panelHeading.textContent = vi ? 'Trạm thông tin Developer Hub' : 'Developer Hub Kiosk';
        this.panel.querySelector('[data-action="close"]').textContent = vi ? 'Đóng' : 'Close';
        this.panel.querySelector('[data-action="version"]').textContent = vi ? 'Kiểm tra phiên bản' : 'Check version';
        this.panel.querySelector('[data-action="diagnostics"]').textContent = vi ? 'Kiểm tra thế giới' : 'Run world check';
    }

    async runCheck(action) {
        if (this.checkInProgress) return;
        this.checkInProgress = true;
        this.panelActions.setAttribute('aria-busy', 'true');
        const vi = this.isVietnamese;
        const showResult = message => {
            this.panelResult.textContent = message;
            this.lines.push(' ' + message);
            this.isDirty = true;
        };
        this.panelResult.textContent = vi ? 'Đang kiểm tra…' : 'Checking…';

        try {
            const world = window.openWorld3D;
            const response = await fetch('/api/version', { signal: AbortSignal.timeout(6000) });
            if (!response.ok) throw new Error('version_unavailable');
            const release = await response.json();
            if (typeof release.version !== 'string') throw new Error('version_unavailable');

            const isVersion = action === 'version';
            if (!isVersion) {
                const position = world?.player?.position;
                const gl = world?.renderer?.getContext();
                if (!position || !gl || gl.isContextLost() || !world.collisionSystem ||
                    !Number.isFinite(world.getTerrainHeight(position.x, position.z))) {
                    showResult(vi ? 'Không đọc được đồ họa hoặc địa hình. Hãy thử lại.' : 'Rendering or terrain check failed. Try again.');
                    return;
                }
            }

            const objectiveType = isVersion ? 'inspect_hub_kiosk' : 'run_world_diagnostics';
            const quests = world?.questManager;
            const wasObjective = quests?.quests.some(quest => quest.isActive && quest.currentStep?.type === objectiveType);
            const event = await quests?.recordEvent(objectiveType);
            const completed = event?.completedSteps?.length > 0;
            let message = isVersion
                ? `TeleTerm ${release.version}`
                : (vi ? 'Kết nối, đồ họa và địa hình hoạt động.' : 'Connection, rendering and terrain passed.');
            if (completed) {
                message += vi ? ' Đã ghi nhận nhiệm vụ.' : ' Objective completed.';
            } else if (wasObjective || !event?.success) {
                message += vi ? ' Chưa ghi nhận tiến độ. Hãy thử lại khi đứng cạnh trạm.' :
                    ' Progress could not be saved. Try again beside the kiosk.';
            }
            showResult(message);
        } catch (error) {
            showResult(vi ? 'Không kết nối được máy chủ game. Hãy thử lại.' : 'The game server did not respond. Try again.');
        } finally {
            this.checkInProgress = false;
            this.panelActions.removeAttribute('aria-busy');
        }
    }

    update(delta) {
        // Blink cursor when focused
        if (this.isFocused) {
            this.cursorBlink += delta;
            if (this.cursorBlink >= 0.5) {
                this.cursorBlink = 0;
                this.isCursorVisible = !this.isCursorVisible;
                this.isDirty = true;
            }
        }

        if (this.isDirty) {
            this.renderCanvas();
        }
    }

    dispose() {
        this.setFocus(false);
        this.panel?.remove();
        if (this.boundKeydown) {
            window.removeEventListener('keydown', this.boundKeydown, true);
        }
        if (this.screenTexture) this.screenTexture.dispose();
        if (this.group) this.scene.remove(this.group);
    }
}
