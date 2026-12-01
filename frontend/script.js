
/* ===== 1. API KEY ===== */
let API_KEY = localStorage.getItem('jarvis_key');

if (!API_KEY) {
    API_KEY = prompt('Enter your Gemini API Key:');
    if (API_KEY) {
        localStorage.setItem('jarvis_key', API_KEY);
    }
}

const MODELS = [
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
    "gemini-flash-latest"
];

/* ===== 2. MEMORY ===== */
let MEMORY = JSON.parse(localStorage.getItem('jarvis_memory') || '[]');

function saveMemory() {
    localStorage.setItem('jarvis_memory', JSON.stringify(MEMORY));
}

/* ===== 3. ELEMENTS ===== */
const chat = document.getElementById('chat');
const input = document.getElementById('msg');
const micBtn = document.getElementById('mic-btn');
const clearBtn = document.getElementById('clear-btn');
const camBtn = document.getElementById('cam-btn');
const imgInput = document.getElementById('img-input');

/* ===== 4. LOAD MEMORY ===== */
MEMORY.forEach(m => {
    add(
        (m.role === 'user' ? 'YOU: ' : 'J.A.R.V.I.S: ') + m.text,
        m.role === 'user' ? 'user' : 'ai'
    );
});

/* ===== 5. GEMINI BRAIN ===== */
async function callGemini(promptText) {

    const contents = MEMORY.slice(-12).map(m => ({
        role: m.role,
        parts: [{ text: m.text }]
    }));

    contents.push({
        role: 'user',
        parts: [{ text: promptText }]
    });

    let lastErr;

    for (const model of MODELS) {
        try {
            const res = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        contents: contents
                    })
                }
            );

            const data = await res.json();

            if (!res.ok || data.error) {
                lastErr = new Error(
                    data.error?.message || `HTTP Error ${res.status}`
                );

                if (
                    /high demand|temporar|quota|rate|unavailable|deprecated|not found|not supported/i.test(lastErr.message)
                ) {
                    continue;
                }

                throw lastErr;
            }

            if (!data.candidates?.[0]?.content?.parts) {
                lastErr = new Error('No response received from Gemini');
                continue;
            }

            return data.candidates[0].content.parts
                .map(part => part.text || '')
                .join('\n');

        } catch (e) {
            lastErr = e;
        }
    }

    throw lastErr || new Error('All Gemini models failed');
}

/* ===== 6. ASK JARVIS ===== */
async function askGemini(p) {

    const loading = add('J.A.R.V.I.S: Thinking...', 'ai');

    try {
        if (!API_KEY) {
            throw new Error('API Key missing. Reload and enter API key.');
        }

        const reply = await callGemini(p);

        MEMORY.push({ role: 'user', text: p });
        MEMORY.push({ role: 'model', text: reply });

        saveMemory();

        loading.innerText = 'J.A.R.V.I.S: ' + reply;
        speak(reply);

    } catch (e) {
        loading.innerText = 'J.A.R.V.I.S: ERROR - ' + e.message;
    }
}

/* ===== 7. CAMERA / IMAGE ===== */
if (camBtn && imgInput) {

    camBtn.onclick = () => imgInput.click();

    imgInput.onchange = () => {

        const file = imgInput.files[0];
        if (!file) return;

        const reader = new FileReader();

        reader.onload = () => {

            const base64 = reader.result.split(',')[1];

            const q = input.value.trim() ||
                'What do you see? Describe briefly.';

            add('YOU: [IMAGE] ' + q, 'user');

            input.value = '';

            askVision(base64, file.type, q);
        };

        reader.readAsDataURL(file);
    };
}

async function askVision(base64, mime, q) {

    const loading = add('J.A.R.V.I.S: Analyzing image...', 'ai');

    let lastErr;

    for (const model of MODELS) {

        try {

            const res = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        contents: [{
                            parts: [
                                { text: q },
                                {
                                    inline_data: {
                                        mime_type: mime,
                                        data: base64
                                    }
                                }
                            ]
                        }]
                    })
                }
            );

            const data = await res.json();

            if (!res.ok || data.error) {

                lastErr = new Error(
                    data.error?.message || `HTTP Error ${res.status}`
                );

                if (
                    /high demand|temporar|quota|rate|unavailable|deprecated|not found|not supported/i.test(lastErr.message)
                ) {
                    continue;
                }

                throw lastErr;
            }

            if (!data.candidates?.[0]?.content?.parts) {
                lastErr = new Error('No image response received');
                continue;
            }

            const reply = data.candidates[0].content.parts
                .map(part => part.text || '')
                .join('\n');

            loading.innerText = 'J.A.R.V.I.S: ' + reply;

            speak(reply);

            return;

        } catch (e) {
            lastErr = e;
        }
    }

    loading.innerText =
        'J.A.R.V.I.S: ERROR - ' +
        (lastErr?.message || 'Image analysis failed');
}

/* ===== 8. MICROPHONE ===== */
const SR = window.SpeechRecognition ||
    window.webkitSpeechRecognition;

if (SR && micBtn) {

    const rec = new SR();

    rec.lang = 'en-US';

    rec.onresult = (e) => {

        const t = e.results[0][0].transcript;

        add('YOU: ' + t, 'user');

        askGemini(t);
    };

    micBtn.onclick = () => {

        try {
            rec.start();
            micBtn.innerText = 'LISTENING...';
        } catch (e) {
            console.log(e.message);
        }
    };

    rec.onend = () => {
        micBtn.innerText = '🎙️';
    };

    rec.onerror = () => {
        micBtn.innerText = '🎙️';
    };
}

/* ===== 9. VOICE REPLY ===== */
let voices = [];

function loadVoices() {
    voices = speechSynthesis.getVoices();
}

loadVoices();

speechSynthesis.onvoiceschanged = loadVoices;

function speak(t) {

    if (!window.speechSynthesis) return;

    speechSynthesis.cancel();

    const u = new SpeechSynthesisUtterance(t);

    u.rate = 1.05;
    u.pitch = 0.85;

    const v = voices.find(v => v.lang.startsWith('en'));

    if (v) u.voice = v;

    speechSynthesis.speak(u);
}

/* ===== 10. SEND BUTTON ===== */
const sendBtn = document.getElementById('send');

if (sendBtn) {

    sendBtn.onclick = () => {

        const t = input.value.trim();

        if (!t) return;

        add('YOU: ' + t, 'user');

        input.value = '';

        askGemini(t);
    };
}

/* ===== 11. CLEAR MEMORY ===== */
if (clearBtn) {

    clearBtn.onclick = () => {

        MEMORY = [];

        saveMemory();

        chat.innerHTML = '';

        add('SYSTEM: Memory cleared.', 'ai');
    };
}

/* ===== 12. CHAT DISPLAY ===== */
function add(t, w) {

    const d = document.createElement('div');

    d.className = 'msg ' + w;

    d.innerText = t;

    chat.appendChild(d);

    chat.scrollTop = chat.scrollHeight;

    return d;
}
