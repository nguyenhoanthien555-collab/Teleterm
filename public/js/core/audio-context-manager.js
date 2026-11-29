/**
 * Centralized AudioContextManager
 * Provides a single shared AudioContext across the application to prevent browser AudioContext limits,
 * handle autoplay policies with auto-resume on first user gesture, and eliminate audio node leaks.
 */

class AudioContextManager {
    constructor() {
        this._ctx = null;
        this._isUnlocked = false;
        this._unlockListenersAttached = false;
        this._unlockCallbacks = [];
        this._setupAutoresume();
    }

    _setupAutoresume() {
        if (typeof window === 'undefined') return;

        const unlockHandler = () => {
            if (this._ctx && this._ctx.state === 'suspended') {
                this._ctx.resume().then(() => {
                    this._isUnlocked = true;
                    this._notifyUnlocked();
                }).catch(() => {});
            } else if (this._ctx && this._ctx.state === 'running') {
                this._isUnlocked = true;
                this._notifyUnlocked();
            }
        };

        const events = ['click', 'keydown', 'touchstart', 'pointerdown'];
        events.forEach(evt => {
            window.addEventListener(evt, unlockHandler, { passive: true });
        });
        this._unlockListenersAttached = true;
    }

    _notifyUnlocked() {
        while (this._unlockCallbacks.length > 0) {
            const cb = this._unlockCallbacks.shift();
            try { cb(this._ctx); } catch (e) { console.warn('[AudioContextManager] Unlock callback error:', e); }
        }
    }

    /**
     * Get or lazily create the shared AudioContext.
     * @returns {AudioContext|null}
     */
    getContext() {
        if (typeof window === 'undefined') return null;

        if (!this._ctx) {
            const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtxClass) return null;

            try {
                this._ctx = new AudioCtxClass();
                if (this._ctx.state === 'running') {
                    this._isUnlocked = true;
                }
            } catch (err) {
                console.warn('[AudioContextManager] Failed to create AudioContext:', err);
                return null;
            }
        }

        if (this._ctx && this._ctx.state === 'suspended') {
            this._ctx.resume().then(() => {
                this._isUnlocked = true;
                this._notifyUnlocked();
            }).catch(() => {});
        }

        return this._ctx;
    }

    /**
     * Explicitly resume the context.
     * @returns {Promise<void>}
     */
    async resume() {
        const ctx = this.getContext();
        if (ctx && ctx.state === 'suspended') {
            await ctx.resume();
            this._isUnlocked = true;
            this._notifyUnlocked();
        }
    }

    /**
     * Whether the AudioContext is running and ready.
     * @returns {boolean}
     */
    isUnlocked() {
        return this._isUnlocked && this._ctx && this._ctx.state === 'running';
    }

    /**
     * Register a callback to fire once audio is unlocked.
     * @param {Function} cb
     */
    onUnlock(cb) {
        if (this.isUnlocked()) {
            cb(this._ctx);
        } else {
            this._unlockCallbacks.push(cb);
        }
    }
}

export const audioContextManager = new AudioContextManager();

if (typeof window !== 'undefined') {
    window.audioContextManager = audioContextManager;
    window.getSharedAudioContext = () => audioContextManager.getContext();
}
