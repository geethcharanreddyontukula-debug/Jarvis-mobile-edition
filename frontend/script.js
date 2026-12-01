
"use strict";

// ===================================
// J.A.R.V.I.S - MAIN SYSTEM
// ===================================

// నీ Gemini API Key ఇక్కడ పెట్టు
const API_KEY = "YOUR_GEMINI_API_KEY_HERE";

const MODEL = "gemini-2.5-flash";
const API_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const chat = document.getElementById("chat");
const msg = document.getElementById("msg");
const sendBtn = document.getElementById("send");
const micBtn = document.getElementById("mic-btn");
const camBtn = document.getElementById("cam-btn");
const clearBtn = document.getElementById("clear-btn");
const imgInput = document.getElementById("img-input");

const MEMORY_KEY = "jarvis_chat_memory";

let busy = false;
let selectedImage = null;

// ===================================
// CHAT MEMORY
// ===================================

let history = [];

try {
  history = JSON.parse(localStorage.getItem(MEMORY_KEY) || "[]");
  if (!Array.isArray(history)) history = [];
} catch {
  history = [];
}

function saveMemory() {
  try {
    localStorage.setItem(
      MEMORY_KEY,
      JSON.stringify(history.slice(-20))
    );
  } catch (e) {
    console.error("Memory save error:", e);
  }
}

function addMessage(sender, text) {
  const item = document.createElement("p");

  item.textContent = sender + ": " + text;

  chat.appendChild(item);
  chat.scrollTop = chat.scrollHeight;
}

function restoreChat() {
  chat.innerHTML = "";

  history.forEach(item => {
    addMessage(item.role === "user" ? "YOU" : "JARVIS", item.text);
  });
}

restoreChat();

// ===================================
// VOICE OUTPUT
// ===================================

function speak(text) {
  if (!("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = "te-IN";
  speech.rate = 1;

  window.speechSynthesis.speak(speech);
}

// ===================================
// TOOLS
// ===================================

async function handleTools(text) {

  const t = String(text || "").toLowerCase().trim();

  // TIME
  if (
    /\btime\b/.test(t) ||
    t.includes("టైమ్") ||
    t.includes("సమయం")
  ) {
    return "ప్రస్తుతం సమయం " +
      new Date().toLocaleTimeString("en-IN") +
      ", Boss.";
  }

  // WEATHER
  if (t.includes("weather") || t.includes("వాతావరణం")) {

    if (!navigator.geolocation) {
      return "Location not supported.";
    }

    return new Promise(resolve => {

      navigator.geolocation.getCurrentPosition(
        async position => {

          try {

            const lat = position.coords.latitude;
            const lon = position.coords.longitude;

            const url =
              `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m`;

            const response = await fetch(url);

            if (!response.ok) throw new Error();

            const data = await response.json();

            resolve(
              "ప్రస్తుత ఉష్ణోగ్రత " +
              data.current.temperature_2m +
              " డిగ్రీల సెల్సియస్, Boss."
            );

          } catch {
            resolve("Weather service error.");
          }

        },
        () => resolve("Location permission ఇవ్వండి, Boss.")
      );

    });
  }

  // TIMER
  const timerMatch = t.match(
    /(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|సెకన్లు|నిమిషాలు|గంటలు)/
  );

  if (
    (t.includes("timer") || t.includes("టైమర్")) &&
    timerMatch
  ) {

    const amount = Number(timerMatch[1]);
    const unit = timerMatch[2];

    let factor = 60000;

    if (/^(seconds?|secs?|సెకన్లు)/.test(unit)) {
      factor = 1000;
    }

    if (/^(hours?|hrs?|గంటలు)/.test(unit)) {
      factor = 3600000;
    }

    setTimeout(() => {
      speak("టైమర్ పూర్తైంది Boss!");
    }, amount * factor);

    return `${amount} ${unit} Timer Started, Boss.`;
  }

  // TRANSLATE
  if (
    t.includes("translate") ||
    t.includes("అనువదించు")
  ) {

    const q = text
      .replace(/translate/i, "")
      .replace(/to telugu/i, "")
      .replace(/అనువదించు/g, "")
      .trim();

    if (!q) return "ఏ పదాన్ని అనువదించాలి, Boss?";

    try {

      const url =
        "https://api.mymemory.translated.net/get?q=" +
        encodeURIComponent(q) +
        "&langpair=en|te";

      const response = await fetch(url);
      const data = await response.json();

      return "తెలుగు అనువాదం: " +
        data.responseData.translatedText;

    } catch {
      return "Translation failed.";
    }
  }

  // YOUTUBE
  if (
    t.startsWith("play ") ||
    t.startsWith("youtube ")
  ) {

    const q = text
      .replace(/^play\s+/i, "")
      .replace(/^youtube\s+(search\s+)?/i, "")
      .trim();

    if (!q) return "ఏ వీడియో ప్లే చేయాలి Boss?";

    window.open(
      "https://www.youtube.com/results?search_query=" +
      encodeURIComponent(q),
      "_blank"
    );

    return "YouTube లో వెతుకుతున్నాను Boss.";
  }

  return null;
}

// ===================================
// GEMINI AI
// ===================================

async function askGemini(text, imageFile = null) {

  const parts = [{ text }];

  if (imageFile) {

    const base64 = await new Promise((resolve, reject) => {

      const reader = new FileReader();

      reader.onload = () => {
        resolve(reader.result.split(",")[1]);
      };

      reader.onerror = reject;

      reader.readAsDataURL(imageFile);

    });

    parts.push({
      inline_data: {
        mime_type: imageFile.type,
        data: base64
      }
    });
  }

  const contents = history
    .slice(-10)
    .map(item => ({
      role: item.role,
      parts: [{ text: item.text }]
    }));

  contents.push({
    role: "user",
    parts
  });

  let response;

  // Automatic retry for temporary server errors
  for (let attempt = 0; attempt < 3; attempt++) {

    response = await fetch(API_URL, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": API_KEY
      },

      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: "You are JARVIS, a helpful personal AI assistant. Address the user as Boss. Reply in Telugu when the user speaks Telugu."
          }]
        },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1500
        }
      })
    });

    if (response.ok) break;

    if (
      ![429, 500, 502, 503, 504].includes(response.status) ||
      attempt === 2
    ) {
      const errorData = await response.json().catch(() => ({}));

      throw new Error(
        errorData.error?.message || "API Error " + response.status
      );
    }

    await new Promise(resolve =>
      setTimeout(resolve, 1500 * (attempt + 1))
    );
  }

  const data = await response.json();

  const answer = data.candidates?.[0]?.content?.parts
    ?.map(part => part.text || "")
    .join("");

  if (!answer) {
    throw new Error("AI response empty.");
  }

  return answer;
}

// ===================================
// EXECUTE BUTTON
// ===================================

async function sendMessage(imageFile = null) {

  const text = msg.value.trim();

  if (!text && !imageFile) return;
  if (busy) return;

  if (
    API_KEY === "YOUR_GEMINI_API_KEY_HERE" ||
    !API_KEY
  ) {
    addMessage("JARVIS", "Gemini API Key పెట్టండి Boss.");
    return;
  }

  busy = true;
  sendBtn.disabled = true;

  addMessage("YOU", text || "ఈ ఫోటోను విశ్లేషించు");

  msg.value = "";

  try {

    let answer = null;

    if (!imageFile) {
      answer = await handleTools(text);
    }

    if (answer === null) {
      answer = await askGemini(
        text || "Describe this image.",
        imageFile
      );
    }

    addMessage("JARVIS", answer);

    history.push(
      { role: "user", text: text || "Image analysis request" },
      { role: "model", text: answer }
    );

    history = history.slice(-20);

    saveMemory();
    speak(answer);

  } catch (error) {

    addMessage("JARVIS", "ERROR: " + error.message);

    console.error(error);

  } finally {

    busy = false;
    sendBtn.disabled = false;
    selectedImage = null;
  }
}

sendBtn.addEventListener("click", () => {
  sendMessage(selectedImage);
});

msg.addEventListener("keydown", event => {

  if (event.key === "Enter") {
    event.preventDefault();
    sendMessage(selectedImage);
  }

});

// ===================================
// MICROPHONE
// ===================================

const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

let recognition = null;

if (SpeechRecognition) {

  recognition = new SpeechRecognition();

  recognition.lang = "te-IN";
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onresult = event => {

    const voiceText =
      event.results[0][0].transcript;

    msg.value = voiceText;

    sendMessage();
  };

  recognition.onerror = event => {
    addMessage("JARVIS", "MIC ERROR: " + event.error);
  };

  recognition.onend = () => {
    micBtn.disabled = false;
  };

}

micBtn.addEventListener("click", () => {

  if (!recognition) {
    addMessage("JARVIS", "ఈ Browser లో Voice Recognition support లేదు.");
    return;
  }

  try {
    micBtn.disabled = true;
    recognition.start();
  } catch (error) {
    micBtn.disabled = false;
    addMessage("JARVIS", error.message);
  }

});

// ===================================
// CAMERA / IMAGE
// ===================================

camBtn.addEventListener("click", () => {
  imgInput.click();
});

imgInput.addEventListener("change", event => {

  const file = event.target.files[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    addMessage("JARVIS", "Please select an image.");
    return;
  }

  selectedImage = file;

  addMessage("JARVIS", "Image selected. Analyzing...");

  sendMessage(file);

  imgInput.value = "";

});

// ===================================
// CLEAR MEMORY
// ===================================

clearBtn.addEventListener("click", () => {

  if (busy) return;

  history = [];

  localStorage.removeItem(MEMORY_KEY);

  chat.innerHTML = "";

  window.speechSynthesis?.cancel();

  addMessage("JARVIS", "Memory cleared successfully, Boss.");

});

// ===================================
// SYSTEM READY
// ===================================

console.log("J.A.R.V.I.S SYSTEM LOADED");
