console.log("GhostSub: Content script loaded");

(function() {
    // Check if dependencies are loaded
    if (!window.GhostSubParser || !window.GhostSubUI) {
        console.error("GhostSub: Dependencies not loaded");
        return;
    }

    const parser = new window.GhostSubParser();
    const ui = new window.GhostSubUI();
    // State
    const processedVideos = new WeakSet();
    const state = {
        enabled: false,
        videos: [], // { element, overlay, data: { subtitles: [], offset: 0, style: {} } }
        settings: {
            offset: 0,
            style: {
                fontSize: 24,
                bottom: 10,
                opacity: 0.7
            }
        }
    };

    function init() {
        console.log("GhostSub: Content script started");
        
        // Initial check
        checkForVideos();

        // Observer for dynamic content
        const observer = new MutationObserver((mutations) => {
            checkForVideos();
        });
        observer.observe(document.body, { childList: true, subtree: true });

        // Message Listener
        chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
            handleMessage(msg, sendResponse);
            return true; // Keep channel open for async response
        });
    }

    function handleMessage(msg, sendResponse) {
        console.log("GhostSub Message:", msg);
        switch (msg.action) {
            case 'getStatus':
                sendResponse({
                    enabled: state.enabled,
                    videos: state.videos.map(v => ({ duration: v.element.duration })),
                    settings: state.settings
                });
                break;
            case 'setPower':
                togglePower(msg.enabled);
                break;
            case 'loadSubtitle':
                loadSubtitleContent(msg.content, msg.filename, msg.videoIndex);
                break;
            case 'setOffset':
                setOffset(msg.offset, msg.videoIndex);
                break;
            case 'setStyle':
                updateStyle(msg.style, msg.videoIndex);
                break;
        }
    }

    function togglePower(enabled) {
        state.enabled = enabled;
        state.videos.forEach(v => {
            if (enabled) {
                v.overlay.host.style.display = 'block';
                // Trigger an update to show subtitles if any
                onTimeUpdate(v.element);
            } else {
                v.overlay.host.style.display = 'none';
            }
        });
        
        // If enabling, show toast on first video
        if (enabled && state.videos.length > 0) {
            ui.showToast(state.videos[0].element, "GhostSub Enabled");
        }
    }

    function loadSubtitleContent(content, filename, videoIndex) {
        try {
            const subtitles = parser.parse(content);
            console.log(`GhostSub: Parsed ${subtitles.length} subtitles`);
            
            // If videoIndex provided, load to specific video, otherwise all?
            // User likely wants to load to the selected video.
            const targetIndex = videoIndex || 0;
            const target = state.videos[targetIndex];
            
            if (target) {
                target.data.subtitles = subtitles;
                ui.updateSubtitle(target.element, `Loaded: ${filename}`);
                setTimeout(() => ui.updateSubtitle(target.element, ""), 2000);
            }
        } catch (e) {
            console.error(e);
        }
    }

    function setOffset(offset, videoIndex) {
        state.settings.offset = offset;
        const targetIndex = videoIndex || 0;
        const target = state.videos[targetIndex];
        
        if (target) {
            target.data.offset = offset;
            ui.updateOffsetDisplay(target.element, offset); // Update on-screen display if visible
            onTimeUpdate(target.element); // Force refresh
        }
    }

    function updateStyle(style, videoIndex) {
        state.settings.style = { ...state.settings.style, ...style };
        // Apply to all videos for consistency, or specific?
        // Let's apply to all for now.
        state.videos.forEach(v => {
            ui.applyStyle(v.element, style);
        });
    }

    function checkForVideos() {
        const videoElements = document.querySelectorAll('video');
        videoElements.forEach(video => {
            if (!processedVideos.has(video)) {
                // Ignore small videos (ads, previews) if necessary
                if (video.offsetWidth < 200 || video.offsetHeight < 100) return;

                processedVideos.add(video);
                setupVideo(video);
            }
        });
    }

    function setupVideo(video) {
        console.log("GhostSub: Setting up video", video);
        
        // Initialize UI overlay (hidden by default if power off)
        const overlay = ui.init(
            video, 
            (file) => handleFileDrop(video, file),
            (amount) => { 
                // Toolbar click - update global state
                const newOffset = (state.settings.offset || 0) + amount;
                setOffset(Math.round(newOffset * 10) / 10);
            }
        );
        
        // Default hidden until power on
        if (!state.enabled) {
            overlay.host.style.display = 'none';
        }

        const videoEntry = {
            element: video,
            overlay: overlay,
            data: { subtitles: [], offset: 0 }
        };
        state.videos.push(videoEntry);
        
        // Initial Style
        ui.applyStyle(video, state.settings.style);

        // Notify background script to update icon
        chrome.runtime.sendMessage({ action: 'videoDetected', count: state.videos.length });

        // Add timeupdate listener
        video.addEventListener('timeupdate', () => onTimeUpdate(video));
    }

    function onTimeUpdate(video) {
        if (!state.enabled) return;

        // Find video data
        const entry = state.videos.find(v => v.element === video);
        if (!entry || entry.data.subtitles.length === 0) return;

        const currentTime = video.currentTime;
        const effectiveTime = currentTime - entry.data.offset;

        const activeSub = entry.data.subtitles.find(sub => 
            effectiveTime >= sub.start && effectiveTime <= sub.end
        );

        if (activeSub) {
            ui.updateSubtitle(video, activeSub.text);
        } else {
            ui.updateSubtitle(video, "");
        }
    }

    function handleFileDrop(video, file) {
        // ... (keep existing logic but update state.enabled = true)
        console.log("GhostSub: File dropped", file.name);
        
        // Auto-enable if file dropped
        if (!state.enabled) togglePower(true);

        const reader = new FileReader();
        reader.onload = (e) => {
            const content = e.target.result;
            loadSubtitleContent(content, file.name, state.videos.findIndex(v => v.element === video));
        };
        reader.readAsText(file, 'UTF-8');
    }

    // Storage Helpers
    function getStorageKey() {
        return window.location.href.split('#')[0];
    }

    function saveOffset(offset) {
        if (!chrome.storage) return;
        const key = getStorageKey();
        chrome.storage.local.set({ [key]: { offset } }, () => {
            console.log("GhostSub: Offset saved", offset);
        });
    }

    function loadOffset(callback) {
        if (!chrome.storage) return;
        const key = getStorageKey();
        chrome.storage.local.get([key], (result) => {
            if (result[key] && typeof result[key].offset === 'number') {
                callback(result[key].offset);
            }
        });
    }

    // Listen for keyboard events
    document.addEventListener('keydown', (e) => {
        // Ignore if user is typing
        if (['INPUT', 'TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable) return;

        if (e.key === '[' || e.key === ']') {
            const adjustment = (e.key === ']') ? 0.5 : -0.5;
            adjustGlobalOffset(adjustment);
        }
    });

    // Helper for toolbar (single video adjustment)
    function adjustOffset(video, amount) {
        const data = videoDataMap.get(video);
        if (data) {
            applyOffset(video, data, amount);
        }
    }

    // Helper for keyboard (all videos adjustment)
    function adjustGlobalOffset(amount) {
        const videos = document.querySelectorAll('video');
        let updated = false;
        let lastOffset = 0;
        
        videos.forEach(video => {
            const data = videoDataMap.get(video);
            if (data) {
                applyOffset(video, data, amount);
                updated = true;
                lastOffset = data.offset;
            }
        });
        
        if (updated) {
            console.log(`GhostSub: Global offset adjusted by ${amount}s`);
            saveOffset(lastOffset);
        }
    }

    function applyOffset(video, data, amount) {
        data.offset += amount;
        // floating point fix
        data.offset = Math.round(data.offset * 10) / 10;
        
        // Show toast
        const sign = data.offset > 0 ? '+' : '';
        ui.showToast(video, `Offset: ${sign}${data.offset.toFixed(1)}s`);
        
        // Update toolbar display
        ui.updateOffsetDisplay(video, data.offset);
        
        // Force update immediately
        onTimeUpdate(video);
    }

    // Start
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
