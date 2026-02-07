console.log("GhostSub: UI module loaded");

window.GhostSubUI = class GhostSubUI {
    constructor() {
        this.overlays = new WeakMap(); // Map video element to overlay instance
    }

    /**
     * Initialize overlay for a video element
     * @param {HTMLVideoElement} video 
     * @param {Function} onFileDrop callback(file)
     */
    init(video, onFileDrop, onOffsetChange) {
        if (this.overlays.has(video)) return this.overlays.get(video);

        console.log("GhostSub: Initializing overlay for video", video);


        // Find or create a container. 
        // Ideally we want to be inside the video's parent, but absolute positioning 
        // over the video requires the parent to be relative/absolute.
        const parent = video.parentElement;
        if (!parent) return;

        // Create Shadow Host
        const host = document.createElement('div');
        host.className = 'ghost-sub-host';
        host.style.position = 'absolute';
        host.style.top = '0';
        host.style.left = '0';
        host.style.width = '100%';
        host.style.height = '100%';
        host.style.pointerEvents = 'none'; // Let clicks pass through by default
        host.style.zIndex = '2147483647'; // Max z-index
        
        // Ensure parent is positioned to anchor our absolute overlay
        const parentStyle = window.getComputedStyle(parent);
        if (parentStyle.position === 'static') {
             // Be careful changing site layout. 
             // Maybe we should just use the video's bounding rect?
             // But if video resizes, we need to follow.
             // Let's try appending to parent and hope it works for now.
             // Many players (YouTube, Netflix) use a container that is relative/absolute.
        }

        // Insert after video (to be on top in DOM order, though z-index helps)
        if (video.nextSibling) {
            parent.insertBefore(host, video.nextSibling);
        } else {
            parent.appendChild(host);
        }

        const shadow = host.attachShadow({ mode: 'open' });
        
        // Add Styles
        const style = document.createElement('style');
        style.textContent = `
            :host {
                display: block;
                position: absolute;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                pointer-events: none;
                overflow: hidden;
            }
            .subtitle-layer {
                position: absolute;
                bottom: 10%;
                left: 0;
                width: 100%;
                text-align: center;
                pointer-events: none;
            }
            .subtitle-text {
                background: rgba(0, 0, 0, 0.7);
                color: #fff;
                padding: 4px 8px;
                border-radius: 4px;
                font-size: 24px;
                line-height: 1.4;
                display: inline-block;
                max-width: 90%;
                text-shadow: 1px 1px 2px black;
                white-space: pre-wrap;
            }
            .drop-zone {
                position: absolute;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.7);
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 24px;
                color: white;
                pointer-events: none; /* Default none, auto when dragging */
                opacity: 0;
                transition: opacity 0.2s;
                z-index: 100;
                backdrop-filter: blur(2px);
            }
            .drop-zone.active {
                opacity: 1;
                pointer-events: auto;
            }
            .drop-zone.drag-over {
                background: rgba(0, 200, 0, 0.4);
                border: 4px dashed #fff;
                box-sizing: border-box;
            }
            .toast {
                position: absolute;
                top: 20%;
                left: 50%;
                transform: translateX(-50%);
                background: rgba(0, 0, 0, 0.8);
                color: white;
                padding: 8px 16px;
                border-radius: 4px;
                font-size: 18px;
                opacity: 0;
                transition: opacity 0.3s;
                pointer-events: none;
                z-index: 10;
            }
            .toast.visible {
                opacity: 1;
            }
            .toolbar {
                position: absolute;
                top: 10px;
                right: 10px;
                background: rgba(0, 0, 0, 0.7);
                border-radius: 4px;
                padding: 5px;
                display: flex;
                gap: 5px;
                align-items: center;
                opacity: 0;
                transition: opacity 0.3s;
                pointer-events: auto;
                z-index: 20;
            }
            :host(:hover) .toolbar {
                opacity: 1;
            }
            .toolbar-btn {
                background: none;
                border: 1px solid rgba(255, 255, 255, 0.3);
                color: white;
                cursor: pointer;
                font-size: 14px;
                padding: 2px 6px;
                border-radius: 3px;
                user-select: none;
            }
            .toolbar-btn:hover {
                background: rgba(255, 255, 255, 0.2);
            }
            .toolbar-text {
                color: white;
                font-size: 14px;
                margin: 0 5px;
                user-select: none;
            }
            .toolbar-title {
                font-weight: bold;
                margin-right: 10px;
                font-size: 12px;
                opacity: 0.8;
            }
        `;
        shadow.appendChild(style);

        // Subtitle Container
        const subtitleLayer = document.createElement('div');
        subtitleLayer.className = 'subtitle-layer';
        const subtitleText = document.createElement('span');
        subtitleText.className = 'subtitle-text';
        subtitleText.textContent = ''; // Empty initially
        subtitleLayer.appendChild(subtitleText);
        shadow.appendChild(subtitleLayer);

        // Toolbar
        const toolbar = document.createElement('div');
        toolbar.className = 'toolbar';
        toolbar.innerHTML = `
            <span class="toolbar-title">GhostSub</span>
            <span class="toolbar-text" id="offset-display">0.0s</span>
            <button class="toolbar-btn" id="btn-minus" title="Earlier (-0.5s)">-</button>
            <button class="toolbar-btn" id="btn-plus" title="Later (+0.5s)">+</button>
            <button class="toolbar-btn" id="btn-help" title="Help">?</button>
        `;
        shadow.appendChild(toolbar);

        // Bind Toolbar Events
        const btnMinus = toolbar.querySelector('#btn-minus');
        const btnPlus = toolbar.querySelector('#btn-plus');
        const btnHelp = toolbar.querySelector('#btn-help');
        const offsetDisplay = toolbar.querySelector('#offset-display');

        // We need to notify content.js about changes. 
        // Since init takes onFileDrop, maybe we should expand it or add an event listener system?
        // For MVP, let's attach a custom event to the video element that content.js listens to?
        // Or simply accept an 'onOffsetChange' callback.
        
        // Let's modify init to return the UI controller with methods to update display
        
        btnMinus.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent pausing video
            this.triggerOffsetChange(video, -0.5);
        });

        btnPlus.addEventListener('click', (e) => {
            e.stopPropagation();
            this.triggerOffsetChange(video, 0.5);
        });

        btnHelp.addEventListener('click', (e) => {
            e.stopPropagation();
            this.showToast(video, "Shortcuts: [ -0.5s | ] +0.5s | Drag .srt to load");
        });

        // Drop Zone
        const dropZone = document.createElement('div');
        dropZone.className = 'drop-zone';
        dropZone.innerHTML = `
            <div style="text-align: center;">
                <div style="font-size: 48px; margin-bottom: 20px;">📂</div>
                <div>Drop Subtitles Here</div>
                <div style="font-size: 14px; opacity: 0.8; margin-top: 10px;">.srt files only</div>
            </div>
        `;
        shadow.appendChild(dropZone);

        // Drag & Drop Events
        // We need to listen on the document or a larger area because the overlay might be pointer-events: none
        // But we enabled pointer-events: auto on .drop-zone.
        // The issue is: .drop-zone opacity is 0. Does it catch events?
        // Yes, if pointer-events is auto. But we want it to be 'none' when not dragging?
        // No, if it's 'auto', it blocks interaction with video controls.
        // So drop-zone must be 'none' usually, and only 'auto' when dragging?
        // That's a chicken-and-egg problem.
        
        // Better approach: Listen to dragenter on document/window to show the drop zone.
        
        this.setupDragDrop(host, dropZone, onFileDrop);
        
        // Store callbacks
        this.offsetChangeCallbacks = this.offsetChangeCallbacks || new WeakMap();
        if (onOffsetChange) {
            this.offsetChangeCallbacks.set(video, onOffsetChange);
        }

        const overlay = { host, shadow, subtitleText, dropZone, offsetDisplay };
        this.overlays.set(video, overlay);
        return overlay;
    }

    triggerOffsetChange(video, amount) {
        const cb = this.offsetChangeCallbacks.get(video);
        if (cb) cb(amount);
    }

    updateOffsetDisplay(video, offset) {
        const overlay = this.overlays.get(video);
        if (overlay && overlay.offsetDisplay) {
            const sign = offset > 0 ? '+' : '';
            overlay.offsetDisplay.textContent = `${sign}${offset.toFixed(1)}s`;
        }
    }

    applyStyle(video, style) {
        const overlay = this.overlays.get(video);
        if (!overlay) return;

        // Apply styles to subtitle text
        if (style.fontSize) {
            overlay.subtitleText.style.fontSize = `${style.fontSize}px`;
        }
        if (style.bottom !== undefined) {
            overlay.subtitleText.parentElement.style.bottom = `${style.bottom}%`;
        }
        if (style.opacity !== undefined) {
            // Background opacity only? Or text? Usually background.
            // Let's assume style.opacity is 0-1
            overlay.subtitleText.style.background = `rgba(0, 0, 0, ${style.opacity})`;
        }
    }

    setupDragDrop(host, dropZone, onFileDrop) {
        let dragCounter = 0;

        // Listen on window to catch drags from outside
        window.addEventListener('dragenter', (e) => {
            // Check if dragging files
            if (e.dataTransfer.types && e.dataTransfer.types.includes('Files')) {
                dragCounter++;
                dropZone.classList.add('active');
            }
        });

        window.addEventListener('dragleave', (e) => {
            if (e.dataTransfer.types && e.dataTransfer.types.includes('Files')) {
                dragCounter--;
                if (dragCounter === 0) {
                    dropZone.classList.remove('active');
                }
            }
        });

        window.addEventListener('dragover', (e) => {
             e.preventDefault();
        });

        window.addEventListener('drop', (e) => {
             e.preventDefault();
             dragCounter = 0;
             dropZone.classList.remove('active');
             dropZone.classList.remove('drag-over');
        });

        // Drop Zone specific events
        dropZone.addEventListener('dragenter', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.add('drag-over');
        });

        dropZone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.remove('drag-over');
        });

        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.stopPropagation();
        });

        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.remove('active');
            dropZone.classList.remove('drag-over');
            dragCounter = 0;
            
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                const file = files[0];
                if (file.name.endsWith('.srt')) {
                    onFileDrop(file);
                } else {
                    console.warn('GhostSub: Not an .srt file');
                    this.showToast(host.parentElement.querySelector('video'), 'Only .srt files supported');
                }
            }
        });
    }

    updateSubtitle(video, text) {
        const overlay = this.overlays.get(video);
        if (overlay) {
            overlay.subtitleText.textContent = text;
            overlay.subtitleText.style.display = text ? 'inline-block' : 'none';
        }
    }

    showToast(video, message) {
        const overlay = this.overlays.get(video);
        if (!overlay) return;

        // Check if toast element exists, if not create it
        if (!overlay.toast) {
            const toast = document.createElement('div');
            toast.className = 'toast';
            overlay.shadow.appendChild(toast);
            overlay.toast = toast;
        }

        overlay.toast.textContent = message;
        overlay.toast.classList.add('visible');

        if (overlay.toastTimer) clearTimeout(overlay.toastTimer);
        overlay.toastTimer = setTimeout(() => {
            overlay.toast.classList.remove('visible');
        }, 2000);
    }
};
