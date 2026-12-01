(() => {
  "use strict";

  const style = document.createElement("style");
  style.textContent = `
    .back-to-top {
      position: fixed;
      right: 22px;
      bottom: calc(22px + env(safe-area-inset-bottom, 0px));
      z-index: 50;
      display: grid;
      place-items: center;
      width: 50px;
      height: 50px;
      padding: 0;
      border: 1px solid #5ce1e6;
      border-radius: 50%;
      background: rgba(7, 17, 31, 0.94);
      color: #5ce1e6;
      box-shadow: 0 8px 26px rgba(0, 0, 0, 0.38), 0 0 18px rgba(92, 225, 230, 0.16);
      cursor: pointer;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transform: translateY(10px);
      transition: opacity 180ms ease, transform 180ms ease, border-color 180ms ease, background 180ms ease;
      -webkit-tap-highlight-color: transparent;
    }
    .back-to-top.is-visible {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
      transform: translateY(0);
    }
    .back-to-top:hover {
      border-color: #ffffff;
      background: #12324a;
      color: #ffffff;
    }
    .back-to-top:focus-visible {
      outline: 3px solid rgba(92, 225, 230, 0.5);
      outline-offset: 4px;
    }
    .back-to-top svg {
      width: 22px;
      height: 22px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    @media (max-width: 600px) {
      .back-to-top {
        right: 15px;
        bottom: calc(15px + env(safe-area-inset-bottom, 0px));
        width: 46px;
        height: 46px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .back-to-top { transition: none; }
    }
  `;
  document.head.appendChild(style);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "back-to-top";
  button.setAttribute("aria-label", "Back to top");
  button.title = "Back to top";
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 19V5"></path><path d="m5 12 7-7 7 7"></path></svg>';
  document.body.appendChild(button);

  const updateVisibility = () => {
    button.classList.toggle("is-visible", window.scrollY > 320);
  };

  window.addEventListener("scroll", updateVisibility, { passive: true });
  button.addEventListener("click", () => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
  });

  updateVisibility();
})();
