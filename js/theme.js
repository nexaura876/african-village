// Day and night design. Runs before the page is drawn, so the wrong colours never flash.
(() => {
  const root = document.documentElement, night = matchMedia("(prefers-color-scheme: dark)");
  let choice = null; try { choice = localStorage.getItem("av_theme"); } catch {}
  const apply = () => {
    root.dataset.theme = choice || (night.matches ? "dark" : "light");
    document.querySelector('meta[name="theme-color"]').content = root.dataset.theme === "dark" ? "#0d1713" : "#f3f7f4";
    dispatchEvent(new Event("theme"));
  };
  window.toggleTheme = () => {
    choice = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("av_theme", choice); } catch {}
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (document.startViewTransition && !calm) document.startViewTransition(apply).ready.catch(() => {}); else apply(); // day fades into night
  };
  night.addEventListener("change", apply); // follows the phone until somebody taps the button
  apply();

  // Visitors who read English or Danish should not see the German text first: the page waits a moment until ui.js has put their texts in.
  if ("translated" in document.currentScript.dataset) {
    let lang = null; try { lang = localStorage.getItem("av_lang"); } catch {}
    root.classList.toggle("wait", ["en", "da"].includes(lang || (navigator.language || "").slice(0, 2)));
  }
})();
