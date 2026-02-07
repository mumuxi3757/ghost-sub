console.log("GhostSub: Parser module loaded");

window.GhostSubParser = class SrtParser {
    constructor() {
        console.log("GhostSubParser initialized");
    }

    /**
     * Parse SRT string into array of objects
     * @param {string} srtContent 
     * @returns {Array<{id: string, start: number, end: number, text: string}>}
     */
    parse(srtContent) {
        if (!srtContent) return [];
        
        const subtitles = [];
        // Normalize line endings
        const normalized = srtContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        const blocks = normalized.trim().split(/\n\s*\n/);
        
        blocks.forEach(block => {
            const lines = block.split('\n');
            if (lines.length < 2) return; // Invalid block or just an index

            // Some blocks might be malformed. We look for the arrow "-->"
            let timeLineIndex = 1;
            if (!lines[1].includes('-->')) {
                // Sometimes index is missing or merged? 
                // Let's try to find the line with -->
                timeLineIndex = lines.findIndex(l => l.includes('-->'));
            }
            
            if (timeLineIndex === -1) return;

            const timeLine = lines[timeLineIndex].trim();
            
            // Regex for time: 00:00:20,000 --> 00:00:24,400
            // Some SRTs might use slightly different formats, be robust.
            const timeMatch = timeLine.match(/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/);
            
            if (timeMatch) {
                const start = this.timeToSeconds(timeMatch[1], timeMatch[2], timeMatch[3], timeMatch[4]);
                const end = this.timeToSeconds(timeMatch[5], timeMatch[6], timeMatch[7], timeMatch[8]);
                
                // Text is the rest of the lines
                const textLines = lines.slice(timeLineIndex + 1);
                const text = textLines.join('\n')
                    .replace(/<[^>]*>/g, '') // Remove HTML tags like <b>, <i>, <font>
                    .replace(/\{[^}]*\}/g, ''); // Remove ASS style tags if any
                
                if (text.trim()) {
                    subtitles.push({
                        id: lines[0].trim(),
                        start,
                        end,
                        text: text.trim()
                    });
                }
            }
        });
        
        return subtitles;
    }

    timeToSeconds(h, m, s, ms) {
        return parseInt(h, 10) * 3600 + parseInt(m, 10) * 60 + parseInt(s, 10) + parseInt(ms, 10) / 1000;
    }
};
