const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function splitIntoWords(el) {
  const words = el.textContent.trim().split(/\s+/);
  el.innerHTML = words
    .map(
      (word, i) =>
        `<span class="word"><span class="word-inner" style="--i:${i}">${word}</span></span>`
    )
    .join(" ");
}

async function startReveals() {
  if (!window.IntersectionObserver) return;
  const observer = new IntersectionObserver(
    (entries) => {
      clearTimeout(fallback);
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15, rootMargin: "0px 0px -10% 0px" }
  );

  // Stage the entrance before fonts swap, but never wait indefinitely
  // for the font network or an observer that fails to deliver.
  const root = document.documentElement;
  const showAll = () => {
    observer.disconnect();
    root.classList.remove("reveal-ready");
  };
  const fallback = setTimeout(showAll, 3000);
  document.querySelectorAll(".flow-words").forEach(splitIntoWords);
  root.classList.add("reveal-ready");
  try {
    await document.fonts?.ready;
    if (!root.classList.contains("reveal-ready")) return;
    document.querySelectorAll(".reveal, .flow-words").forEach((el) => observer.observe(el));
  } catch (error) {
    clearTimeout(fallback);
    showAll();
    throw error;
  }
}

startReveals().catch((error) => console.warn("Skipping scroll reveals", error));

const nav = document.querySelector(".nav");
let lastScrollY = window.scrollY;

window.addEventListener(
  "scroll",
  () => {
    const y = window.scrollY;
    if (Math.abs(y - lastScrollY) < 5) return;

    if (y <= 80) {
      nav.classList.remove("nav--hidden");
    } else if (y > lastScrollY) {
      nav.classList.add("nav--hidden");
    } else {
      nav.classList.remove("nav--hidden");
    }

    lastScrollY = y;
  },
  { passive: true }
);

const tracklistRows = document.querySelectorAll(".tracklist__row");

// Selecting a row (by hover on desktop, or tap on mobile) highlights it,
// lights up its tags, and swaps in its cover art -- and all of that stays
// in place once the pointer leaves, showing whichever track was selected
// last, rather than reverting the moment you stop hovering.
function selectRow(row) {
  // Only one song is highlighted across the whole page, so moving from
  // Credits down to Original Releases clears the one above. Each section
  // keeps its own cover on the right, so that part stays per section.
  const section = row.closest(".work") || document;
  document.querySelectorAll(".tracklist__row").forEach((r) => r.classList.remove("is-touched"));
  row.classList.add("is-touched");

  const item = section.querySelector(
    `.work__preview-item[data-cover="${row.dataset.cover}"]`
  );
  if (item) {
    section.querySelectorAll(".work__preview-item").forEach((el) => el.classList.remove("is-active"));
    item.classList.add("is-active");
    section.querySelector(".work__preview-title").textContent =
      row.querySelector(".tracklist__title").textContent;
    section.querySelector(".work__preview-artist").textContent =
      row.querySelector(".tracklist__artist").textContent;
  }
}

// Tapping a row to select it (the touch equivalent of hover) is
// deliberately not wired up here -- only on hover-capable (mouse)
// devices. On iPhone it produced a second, independent "selected" row
// alongside the scroll-tracked .in-frame row below, showing two
// divider lines lit at once. The play button's own click handler still
// calls selectRow() regardless of device -- that's an explicit action,
// not an implicit "tap the row" one, and is left alone.
const hasHover = window.matchMedia("(hover: hover)").matches;

tracklistRows.forEach((row, i) => {
  row.style.setProperty("--i", i);
  // Phones fire a fake "mouseenter" on tap, which left a tapped row lit
  // while scrolling lit another one -- so hover is mouse-only too.
  if (hasHover) {
    // (hover itself is handled by the cover code further down, so the
    // cover can fold up before it swaps to the new song)
    row.addEventListener("click", () => selectRow(row));
  }
});

// Desktop: the cover only shows while a song is hovered, one at a time.
// It sits at the top of its section and sticks while you scroll through it.
// Hovering a song drops that section's cover down from a thin line; moving
// to another song folds it up, swaps the artwork and drops it again; moving
// off the songs folds it away.
//
// Animations are never cut off: each fold or drop plays to the end, then
// the cover catches up with wherever the mouse is *now* (songs skipped over
// on the way are ignored). Which song is hovered is tracked in one place
// from the mouse moving (a Spotify player counts as its song), the mouse
// leaving the page, and scrolling (re-checks what's under the mouse).
if (hasHover) {
  // Timings match style.css. Open: the line draws (0.3s), then the cover
  // drops (0.5s). Close: the cover folds up while the line shrinks away
  // (both 0.5s) -- the next drop only starts once both are fully gone.
  const OPEN_MS = 820;
  const CLOSE_MS = 540;
  let hovered = null;   // the song under the mouse right now
  let shown = null;     // { preview, cover } currently dropped down, or null
  let busy = false;     // an animation is playing
  let animationTimer;
  let nullTimer = null;
  let mouseX = -1;
  let mouseY = -1;

  const settle = (ms) => {
    if (reducedMotion.matches) {
      step();
      return;
    }
    busy = true;
    animationTimer = setTimeout(() => { busy = false; step(); }, ms);
  };

  // Move one animation closer to matching `hovered`, then wait for it.
  const step = () => {
    if (busy) return;
    const target = hovered;
    if (!target) {
      if (shown) {
        shown.preview.classList.remove("is-open");
        shown = null;
        settle(CLOSE_MS);
      }
      return;
    }
    const preview = target.closest(".work__body").querySelector(".work__preview");
    if (shown && shown.preview === preview && shown.cover === target.dataset.cover) return;
    if (shown) {
      shown.preview.classList.remove("is-open"); // fold the old one first
      shown = null;
      settle(CLOSE_MS);
      return;
    }
    selectRow(target); // swap the artwork while folded...
    preview.classList.add("is-open"); // ...and drop it down
    shown = { preview, cover: target.dataset.cover };
    settle(OPEN_MS);
  };

  reducedMotion.addEventListener?.("change", () => {
    if (!reducedMotion.matches) return;
    clearTimeout(animationTimer);
    busy = false;
    step();
  });

  const setHovered = (row) => {
    clearTimeout(nullTimer);
    if (!row) {
      // short grace period so crossing the gap between two songs doesn't count
      nullTimer = setTimeout(() => { hovered = null; step(); }, 150);
      return;
    }
    if (row === hovered) return;
    hovered = row;
    // the song lights up straight away; the cover follows when it can
    document.querySelectorAll(".tracklist__row").forEach((r) => r.classList.toggle("is-touched", r === row));
    step();
  };

  const rowAt = (x, y) => {
    const el = x < 0 ? null : document.elementFromPoint(x, y);
    return el ? el.closest(".tracklist__row") : null;
  };

  document.addEventListener("mouseover", (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    setHovered(e.target.closest ? e.target.closest(".tracklist__row") : null);
  });
  document.addEventListener("mousemove", (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  }, { passive: true });
  document.documentElement.addEventListener("mouseleave", () => {
    mouseX = -1;
    setHovered(null);
  });
  let ticking = false;
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      setHovered(rowAt(mouseX, mouseY));
    });
  }, { passive: true });
}

// Touch devices have no :hover, so the divider line there (v39 made it
// hover-only on desktop) instead tracks whichever row is currently
// centered in the viewport, continuously updating as the user scrolls.
// This is now the only thing driving the line on touch (see above).
//
// This used to be an IntersectionObserver with a thin rootMargin band,
// but that stopped working reliably on iOS Safari specifically for the
// Spotify row -- a cross-origin iframe inside the observed element
// appears to make isIntersecting unreliable there (a known category of
// WebKit bugs, not something specific to our markup). Plain scroll-
// position math sidesteps that entirely: on every scroll tick, find
// whichever row's own center is closest to the viewport's center and
// mark only that one in-frame. No IntersectionObserver involved.
if (!hasHover) {
  function updateInFrameRow() {
    const viewportCenter = window.innerHeight / 2;
    let closestRow = null;
    let closestDistance = Infinity;

    tracklistRows.forEach((row) => {
      const rect = row.getBoundingClientRect();
      // Only the song crossing the middle of the screen lights up, so in the
      // gap between sections nothing is lit, and the next song (e.g. Up Down)
      // only lights once it has scrolled up to the middle.
      if (rect.top > viewportCenter || rect.bottom < viewportCenter) return;
      const rowCenter = rect.top + rect.height / 2;
      const distance = Math.abs(rowCenter - viewportCenter);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestRow = row;
      }
    });

    tracklistRows.forEach((row) => {
      row.classList.toggle("in-frame", row === closestRow);
      // Only one song lit across both sections: once scrolling moves on
      // to another song, drop any highlight left from playing this one.
      if (closestRow && row !== closestRow) row.classList.remove("is-touched");
    });
  }

  // Same idea as the tracklist rows above, but for the single contact
  // email link rather than picking among several -- just checks
  // whether it's currently sitting within a band around vertical
  // center of the screen.
  const contactEmail = document.querySelector(".contact__email");
  function updateEmailInFrame() {
    if (!contactEmail) return;
    const rect = contactEmail.getBoundingClientRect();
    const bandTop = window.innerHeight * 0.45;
    const bandBottom = window.innerHeight * 0.55;
    const inBand = rect.bottom > bandTop && rect.top < bandBottom;
    contactEmail.classList.toggle("in-frame", inBand);
  }

  let frameTickScheduled = false;
  window.addEventListener(
    "scroll",
    () => {
      if (frameTickScheduled) return;
      frameTickScheduled = true;
      requestAnimationFrame(() => {
        updateInFrameRow();
        updateEmailInFrame();
        frameTickScheduled = false;
      });
    },
    { passive: true }
  );

  updateInFrameRow();
  updateEmailInFrame();
}

function formatTime(seconds) {
  if (!isFinite(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

// Replace each ordinary track link only once its titled player is ready to insert.
document.querySelectorAll(".tracklist__player[data-spotify-track]").forEach((player) => {
  // The rounding/clipping lives on this wrapper div, not the iframe
  // itself -- rounding an iframe directly can leave a 1px corner gap
  // (iframes get their own GPU compositing layer, and the rounded clip
  // mask doesn't always cover the highest-curvature point cleanly). A
  // plain div doesn't have that issue, so the iframe sits inside it as
  // a full-bleed rectangle and the wrapper does the actual rounding.
  const wrap = document.createElement("div");
  wrap.className = "spotify-embed";

  const iframe = document.createElement("iframe");
  const row = player.closest(".tracklist__row");
  const title = row?.querySelector(".tracklist__title")?.textContent.trim();
  const artist = row?.querySelector(".tracklist__artist")?.textContent.trim();
  iframe.src = `https://open.spotify.com/embed/track/${player.dataset.spotifyTrack}?utm_source=generator&theme=0`;
  iframe.title = title && artist ? `Spotify player: ${title} by ${artist}` : "Spotify music player";
  iframe.width = "100%";
  iframe.height = "152";
  iframe.frameBorder = "0";
  iframe.loading = "lazy";
  iframe.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";

  wrap.appendChild(iframe);
  player.replaceChildren(wrap);
});

// Playing a track selects its row, like hovering does.
document.addEventListener("ap:play", (event) => {
  const row = event.target.closest(".tracklist__row");
  if (row) selectRow(row);
});

// Share the same landing position for clicks, direct links and history.
function landOn(target, smooth) {
  const centered = target.id === "latest-track";
  if (centered && hasHover) {
    tracklistRows.forEach((row) => row.classList.toggle("is-touched", row === target));
  }
  target.focus({ preventScroll: true });

  // Layout offsets exclude the 16px transform of a row still revealing.
  let top = 0;
  for (let el = target; el; el = el.offsetParent) top += el.offsetTop;
  top -= centered ? (window.innerHeight - target.offsetHeight) / 2 : nav.offsetHeight;
  window.scrollTo({ top, behavior: smooth && !reducedMotion.matches ? "smooth" : "auto" });
}

document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;

    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    event.preventDefault();
    landOn(target, true);
  });
});

function restoreAnchor() {
  const target = document.getElementById(location.hash.slice(1));
  if (target?.matches('main [tabindex="-1"]')) landOn(target, false);
}
window.addEventListener("hashchange", restoreAnchor);
if (location.hash) {
  const initialHash = location.hash;
  window.addEventListener("load", () => {
    if (location.hash === initialHash) restoreAnchor();
  }, { once: true });
}

// Underline the menu item for the section you're in.
const navSections = [...document.querySelectorAll('.nav__links a[href^="#"]')]
  .map((link) => ({ link, section: document.querySelector(link.getAttribute("href")) }))
  .filter((item) => item.section);
const sweepLinks = document.querySelectorAll(".link-sweep");

function updateScrollMarks() {
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  let current = null;
  navSections.forEach((item) => {
    if (item.section.getBoundingClientRect().top <= window.innerHeight * 0.4) current = item;
  });
  if (atBottom) current = navSections[navSections.length - 1];
  navSections.forEach((item) => item.link.classList.toggle("is-current", item === current));

  // Phones have no hover: draw the line once the link is comfortably on screen.
  sweepLinks.forEach((link) => {
    const rect = link.getBoundingClientRect();
    link.classList.toggle("in-frame", rect.top < window.innerHeight * 0.9 && rect.bottom > 0);
  });
}
window.addEventListener("scroll", () => requestAnimationFrame(updateScrollMarks), { passive: true });
updateScrollMarks();

// Clicking the email address copies it instead of opening a mail app.
document.querySelectorAll(".contact__email").forEach((link) => {
  const text = link.querySelector(".reveal-text");
  const address = link.getAttribute("href").replace("mailto:", "");
  let reset;
  text.setAttribute("aria-live", "polite");
  link.addEventListener("click", async (event) => {
    event.preventDefault();
    try {
      await navigator.clipboard.writeText(address);
    } catch {
      window.location.href = link.href; // copying is blocked: fall back to email
      return;
    }
    // hold the width so the underline doesn't jump while the word is short
    link.style.minWidth = `${link.offsetWidth}px`;
    text.textContent = "Copied \u2713";
    clearTimeout(reset);
    reset = setTimeout(() => {
      text.textContent = address;
      link.style.minWidth = "";
    }, 1800);
  });
});

// Live Saskatoon clock. Saskatchewan stays on the same time all year.
const clockEl = document.querySelector(".footer__time");
if (clockEl) {
  const format = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Regina", hour: "numeric", minute: "2-digit" });
  let shown = "";
  const tick = () => {
    const now = format.format(new Date());
    if (now !== shown) {
      shown = now;
      const [hours, rest] = now.split(":");
      clockEl.innerHTML = `Saskatoon ${hours}<span class="footer__colon">:</span>${rest}`;
    }
    // wake just after the next whole second, so the minute flips on time
    setTimeout(tick, 1000 - (Date.now() % 1000) + 20);
  };
  tick();
}

// Rows slide in one after another; after that, hovering shouldn't inherit the delay.
document.querySelectorAll(".tracklist__row").forEach((row) => {
  row.addEventListener("transitionend", (event) => {
    if (event.target === row && event.propertyName === "transform") row.classList.add("is-revealed");
  });
});

// Phones: lift the hero card once it scrolls toward the middle of the screen.
const heroCard = document.querySelector(".latest");
if (heroCard && !window.matchMedia("(hover: hover)").matches) {
  const update = () => {
    const rect = heroCard.getBoundingClientRect();
    const middle = rect.top + rect.height / 2;
    heroCard.classList.toggle("in-frame", middle > window.innerHeight * 0.2 && middle < window.innerHeight * 0.68);
  };
  window.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
  update();
}
// iOS only shows pressed (:active) styles when a touch listener exists.
document.addEventListener("touchstart", () => {}, { passive: true });

// Phones: the About bubble pops while it is in the middle of the screen.
const aboutCard = document.querySelector(".about__card");
if (aboutCard && !window.matchMedia("(hover: hover)").matches) {
  const update = () => {
    const rect = aboutCard.getBoundingClientRect();
    aboutCard.classList.toggle("in-frame", rect.top < window.innerHeight * 0.55 && rect.bottom > window.innerHeight * 0.45);
  };
  window.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
  update();
}
