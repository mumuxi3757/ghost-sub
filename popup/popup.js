document.addEventListener('DOMContentLoaded', () => {
    // UI Elements
    const powerSwitch = document.getElementById('power-switch');
    const mainControls = document.getElementById('main-controls');
    const statusText = document.getElementById('status-text');
    const videoSelect = document.getElementById('video-select');
    const videoSelectGroup = document.getElementById('video-selector-group');
    const fileInput = document.getElementById('file-input');
    const fileName = document.getElementById('file-name');
    
    // Sync UI
    const syncInput = document.getElementById('sync-input');
    const btnSyncMinus = document.getElementById('btn-sync-minus');
    const btnSyncMinus5 = document.getElementById('btn-sync-minus-5');
    const btnSyncPlus = document.getElementById('btn-sync-plus');
    const btnSyncPlus5 = document.getElementById('btn-sync-plus-5');

    // Style UI
    const sizeRange = document.getElementById('size-range');
    const sizeDisplay = document.getElementById('size-display');
    const posRange = document.getElementById('pos-range');
    const posDisplay = document.getElementById('pos-display');
    const opacityRange = document.getElementById('opacity-range');
    const opacityDisplay = document.getElementById('opacity-display');

    // State
    let currentTabId = null;
    let videos = [];
    let currentVideoId = null; // We might use index or some ID

    // Initialize
    init();

    async function init() {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        currentTabId = tab.id;

        // Check if content script is ready and get status
        try {
            const response = await sendMessage({ action: 'getStatus' });
            if (response) {
                updateUI(response);
            } else {
                statusText.textContent = "GhostSub not active on this page";
                powerSwitch.disabled = true;
            }
        } catch (e) {
            console.error("Connection failed", e);
            statusText.textContent = "Please refresh the page";
            powerSwitch.disabled = true;
        }
    }

    // Message Helper
    function sendMessage(msg) {
        return new Promise((resolve, reject) => {
            if (!currentTabId) return reject("No tab");
            chrome.tabs.sendMessage(currentTabId, msg, (response) => {
                if (chrome.runtime.lastError) {
                    reject(chrome.runtime.lastError);
                } else {
                    resolve(response);
                }
            });
        });
    }

    function updateUI(status) {
        // Power
        powerSwitch.checked = status.enabled;
        toggleControls(status.enabled);

        // Videos
        videos = status.videos || [];
        if (videos.length === 0) {
            statusText.textContent = "No videos detected";
            // powerSwitch.disabled = true; // Maybe keep enabled to allow retry?
        } else {
            statusText.textContent = `${videos.length} video(s) detected`;
            powerSwitch.disabled = false;
            
            // Populate selector
            videoSelect.innerHTML = '';
            videos.forEach((v, idx) => {
                const opt = document.createElement('option');
                opt.value = idx; // Use index as ID for simplicity
                opt.textContent = `Video ${idx + 1} (${formatTime(v.duration)})`;
                videoSelect.appendChild(opt);
            });
            
            if (videos.length > 1) {
                videoSelectGroup.style.display = 'block';
            } else {
                videoSelectGroup.style.display = 'none';
            }
        }

        // Current Settings
        if (status.settings) {
            syncInput.value = status.settings.offset || 0;
            sizeRange.value = status.settings.style?.fontSize || 24;
            sizeDisplay.textContent = sizeRange.value + 'px';
            posRange.value = status.settings.style?.bottom || 10;
            posDisplay.textContent = posRange.value + '%';
            opacityRange.value = (status.settings.style?.opacity ?? 0.7) * 100;
            opacityDisplay.textContent = opacityRange.value + '%';
        }
    }

    function toggleControls(enabled) {
        if (enabled) {
            mainControls.classList.remove('disabled');
        } else {
            mainControls.classList.add('disabled');
        }
    }

    function formatTime(seconds) {
        if (!seconds) return "Unknown";
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m}:${s.toString().padStart(2, '0')}`;
    }

    // --- Event Listeners ---

    // Power
    powerSwitch.addEventListener('change', () => {
        const enabled = powerSwitch.checked;
        toggleControls(enabled);
        sendMessage({ action: 'setPower', enabled });
    });

    // File Upload
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            fileName.textContent = file.name;
            const reader = new FileReader();
            reader.onload = (ev) => {
                const content = ev.target.result;
                sendMessage({ 
                    action: 'loadSubtitle', 
                    content: content,
                    filename: file.name,
                    videoIndex: videoSelect.value
                });
            };
            reader.readAsText(file, 'UTF-8');
        }
    });

    // Video Selection
    videoSelect.addEventListener('change', () => {
        // Inform content script to switch active video target if we support that
        // Or just used for file loading target
    });

    // Sync
    function updateSync(delta) {
        let val = parseFloat(syncInput.value) || 0;
        val += delta;
        val = Math.round(val * 10) / 10;
        syncInput.value = val;
        sendMessage({ action: 'setOffset', offset: val, videoIndex: videoSelect.value });
    }

    btnSyncMinus.addEventListener('click', () => updateSync(-0.5));
    btnSyncPlus.addEventListener('click', () => updateSync(0.5));
    btnSyncMinus5.addEventListener('click', () => updateSync(-5.0)); // Larger jump
    btnSyncPlus5.addEventListener('click', () => updateSync(5.0));
    
    syncInput.addEventListener('change', () => {
        const val = parseFloat(syncInput.value) || 0;
        sendMessage({ action: 'setOffset', offset: val, videoIndex: videoSelect.value });
    });

    // Style
    function updateStyle() {
        const style = {
            fontSize: parseInt(sizeRange.value),
            bottom: parseInt(posRange.value),
            opacity: parseInt(opacityRange.value) / 100
        };
        
        sizeDisplay.textContent = style.fontSize + 'px';
        posDisplay.textContent = style.bottom + '%';
        opacityDisplay.textContent = parseInt(opacityRange.value) + '%';

        sendMessage({ action: 'setStyle', style, videoIndex: videoSelect.value });
    }

    sizeRange.addEventListener('input', updateStyle);
    posRange.addEventListener('input', updateStyle);
    opacityRange.addEventListener('input', updateStyle);
});
