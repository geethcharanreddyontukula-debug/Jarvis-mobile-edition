
// ===== 3. TOOLS (THE HANDS) =====

async function handleTools(text) {
  const t = String(text || "").toLowerCase().trim();

  // 1. TIME
  if (
    /\btime\b/.test(t) ||
    t.includes("టైమ్") ||
    t.includes("సమయం")
  ) {
    return "The time is " +
      new Date().toLocaleTimeString() + ", Boss.";
  }

  // 2. WEATHER
  if (t.includes("weather") || t.includes("వాతావరణం")) {
    if (!navigator.geolocation) {
      return "Location is not supported by this browser.";
    }

    return await new Promise(resolve => {
      navigator.geolocation.getCurrentPosition(
        async position => {
          try {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;

            const url =
              `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m`;

            const response = await fetch(url);

            if (!response.ok) {
              throw new Error("Weather API error");
            }

            const data = await response.json();

            const temp = data.current.temperature_2m;

            resolve(
              `Current temperature is ${temp} degrees Celsius, Boss.`
            );

          } catch (error) {
            resolve("Weather service error, Boss.");
          }
        },

        () => resolve(
          "Please allow location permission, Boss."
        )
      );
    });
  }

  // 3. TIMER
  const timerMatch = t.match(
    /(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|సెకన్లు|నిమిషాలు|గంటలు)/i
  );

  if (
    (t.includes("timer") || t.includes("టైమర్")) &&
    timerMatch
  ) {
    const amount = parseInt(timerMatch[1]);
    const unit = timerMatch[2].toLowerCase();

    if (amount <= 0) {
      return "Please enter a valid timer duration, Boss.";
    }

    let factor = 60000;

    if (
      /^(hours?|hrs?|గంటలు)/.test(unit)
    ) {
      factor = 3600000;
    } else if (
      /^(seconds?|secs?|సెకన్లు)/.test(unit)
    ) {
      factor = 1000;
    }

    const duration = amount * factor;

    setTimeout(() => {
      if (typeof speak === "function") {
        speak(`టైమర్ పూర్తైంది! ${amount} ${unit} అయ్యాయి.`);
      }
    }, duration);

    return `Timer set for ${amount} ${unit}, Boss.`;
  }

  // 4. TELUGU TRANSLATOR
  if (
    t.includes("translate") ||
    t.includes("అనువదించు")
  ) {
    const q = text
      .replace(/translate\s*/i, "")
      .replace(/\s*to\s+telugu\s*$/i, "")
      .replace(/అనువదించు/g, "")
      .trim() || "hello";

    try {
      const url =
        "https://api.mymemory.translated.net/get?q=" +
        encodeURIComponent(q) +
        "&langpair=en|te";

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error("Translation error");
      }

      const data = await response.json();

      return "In Telugu: " +
        data.responseData.translatedText;

    } catch (error) {
      return "Translate error, Boss.";
    }
  }

  // 5. YOUTUBE SEARCH
  if (
    t.startsWith("play ") ||
    t.startsWith("youtube ")
  ) {
    const q = text
      .replace(/^play\s+/i, "")
      .replace(/^youtube\s+(search\s+)?/i, "")
      .trim();

    if (!q) {
      return "Please tell me what to play, Boss.";
    }

    const url =
      "https://www.youtube.com/results?search_query=" +
      encodeURIComponent(q);

    window.open(url, "_blank");

    return "Searching YouTube for " + q + ", Boss.";
  }

  // NO TOOL MATCH
  return null;
}
