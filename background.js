chrome.runtime.onInstalled.addListener(() => {
  console.log('GhostSub extension installed successfully.');
});

// Handle messages from content script
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'videoDetected') {
        // Update icon to show video detected
        const tabId = sender.tab.id;
        const count = msg.count;
        
        if (count > 0) {
            chrome.action.setBadgeText({ text: count.toString(), tabId: tabId });
            chrome.action.setBadgeBackgroundColor({ color: '#4CAF50', tabId: tabId });
        } else {
            chrome.action.setBadgeText({ text: '', tabId: tabId });
        }
    }
});
