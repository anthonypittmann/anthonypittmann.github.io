// Track player. Usage:
//   <div class="ap-player" data-src="assets/audio/file.wav" data-title="..." data-artist="..." data-duration="12"></div>
// Plays an ordinary public audio file, so only use it for audio anyone may download.
(() => {
  const PLAY = '<svg class="ap-icon-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z"/></svg>';
  const PAUSE = '<svg class="ap-icon-pause" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"/></svg>';

  const clock = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  };

  const players = [];

  function setUp(el) {
    const name = el.dataset.title || "track";
    el.innerHTML =
      `<button class="ap-button" type="button">${PLAY}${PAUSE}</button>` +
      '<span class="ap-time ap-elapsed">0:00</span>' +
      '<input class="ap-seek" type="range" min="0" step="0.1" value="0">' +
      '<span class="ap-time ap-total">0:00</span>' +
      '<p class="ap-message" role="status"></p>';
    const [button, elapsed, seek, total, message] = el.children;
    seek.setAttribute("aria-label", `Seek in ${name}`);

    const audio = new Audio();
    audio.preload = "none";
    audio.src = el.dataset.src;

    let duration = Number(el.dataset.duration) || 0;
    let dragging = false;

    function draw() {
      seek.max = duration || 1;
      if (!dragging) seek.value = audio.currentTime;
      const shown = Number(seek.value);
      seek.style.setProperty("--ap-progress", `${duration ? (shown / duration) * 100 : 0}%`);
      seek.setAttribute("aria-valuetext", `${clock(shown)} of ${clock(duration)}`);
      elapsed.textContent = clock(shown);
      total.textContent = clock(duration);
    }

    function setState(playing) {
      el.classList.toggle("is-playing", playing);
      button.setAttribute("aria-label", `${playing ? "Pause" : "Play"} ${name}`);
    }

    button.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!audio.paused) return audio.pause();
      message.textContent = "";
      players.forEach((other) => { if (other !== audio) other.pause(); });
      el.dispatchEvent(new CustomEvent("ap:play", { bubbles: true }));
      audio.play().catch((error) => {
        if (error.name !== "AbortError") message.textContent = "Could not play. Try again.";
      });
    });

    seek.addEventListener("input", () => { dragging = true; draw(); });
    seek.addEventListener("change", () => {
      dragging = false;
      audio.currentTime = Number(seek.value);
      draw();
    });

    audio.addEventListener("play", () => setState(true));
    audio.addEventListener("pause", () => setState(false));
    // Some servers report no length; keep the one from the page in that case.
    const measure = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) duration = audio.duration;
      draw();
    };
    audio.addEventListener("loadedmetadata", measure);
    audio.addEventListener("durationchange", measure);
    audio.addEventListener("timeupdate", draw);
    audio.addEventListener("ended", () => { audio.currentTime = 0; draw(); });

    players.push(audio);
    setState(false);
    draw();
  }

  document.querySelectorAll(".ap-player[data-src]:empty").forEach(setUp);
})();
