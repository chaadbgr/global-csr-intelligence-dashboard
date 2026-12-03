(function () {
  "use strict";

  var config = window.CSRAdSenseConfig || {};
  var publisherId = String(config.publisherId || "").trim();
  var slots = Array.prototype.slice.call(document.querySelectorAll("[data-adsense-slot]"));
  var pagePath = window.location.pathname.toLowerCase();
  var excludedPath = /(?:^|\/)(?:login|otp|auth|security|payment|checkout|billing|verify|reset-password)(?:\.html)?(?:\/|$)/i.test(pagePath);

  if (!slots.length || excludedPath || document.body.hasAttribute("data-adsense-excluded")) return;
  if (!/^ca-pub-\d{16}$/.test(publisherId)) {
    slots.forEach(function (slot) { slot.hidden = true; });
    return;
  }

  var libraryPromise = null;
  var privatePanelIds = ["findCompaniesForNgo", "proposalMappingTab"];

  function authOverlayIsOpen() {
    var overlay = document.getElementById("csrAuthOverlay");
    return !!(overlay && overlay.classList.contains("open"));
  }

  function privatePanelIsOpen() {
    return privatePanelIds.some(function (id) {
      var panel = document.getElementById(id);
      return !!(panel && !panel.hidden);
    });
  }

  function suppressed() {
    return document.body.hasAttribute("data-adsense-excluded") ||
      authOverlayIsOpen() ||
      privatePanelIsOpen();
  }

  function hasHiddenAncestor(element) {
    for (var node = element; node && node !== document.documentElement; node = node.parentElement) {
      if (node.hidden) return true;
    }
    return false;
  }

  function ensureLibrary() {
    if (libraryPromise) return libraryPromise;
    libraryPromise = new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.async = true;
      script.crossOrigin = "anonymous";
      script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" +
        encodeURIComponent(publisherId);
      script.onload = resolve;
      script.onerror = function () { reject(new Error("AdSense library could not be loaded.")); };
      document.head.appendChild(script);
    });
    return libraryPromise;
  }

  function mountAd(slot, unitId) {
    if (slot.dataset.adsenseRequested === "true") return;
    var ad = document.createElement("ins");
    ad.className = "adsbygoogle";
    ad.style.display = "block";
    ad.setAttribute("data-ad-client", publisherId);
    ad.setAttribute("data-ad-slot", unitId);
    ad.setAttribute("data-ad-format", "auto");
    ad.setAttribute("data-full-width-responsive", "true");
    slot.replaceChildren(ad);
    window.adsbygoogle = window.adsbygoogle || [];
    window.adsbygoogle.push({});
    slot.dataset.adsenseRequested = "true";
  }

  function sync() {
    var verificationOnly = config.verificationOnly === true;
    var servingReady = config.adsEnabled === true &&
      config.siteApproved === true &&
      config.consentConfigured === true;

    if (verificationOnly && !servingReady) {
      slots.forEach(function (slot) { slot.hidden = true; });
      if (suppressed()) return;
      ensureLibrary().catch(function () {});
      return;
    }

    slots.forEach(function (slot) {
      var unitId = String((config.slots || {})[slot.dataset.adsenseSlot] || "").trim();
      var ready = servingReady && /^\d+$/.test(unitId) && !suppressed() && !hasHiddenAncestor(slot);
      if (!ready) {
        slot.hidden = true;
        slot.setAttribute("aria-hidden", "true");
        return;
      }
      slot.hidden = false;
      slot.setAttribute("aria-hidden", "false");
      ensureLibrary().then(function () {
        if (suppressed() || hasHiddenAncestor(slot)) {
          slot.hidden = true;
          slot.setAttribute("aria-hidden", "true");
          return;
        }
        try {
          mountAd(slot, unitId);
        } catch (error) {
          slot.hidden = true;
          slot.setAttribute("aria-hidden", "true");
          console.warn("AdSense slot was not initialized.", error);
        }
      }).catch(function () {
        slot.hidden = true;
        slot.setAttribute("aria-hidden", "true");
      });
    });
  }

  function start() {
    sync();
    var observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "hidden", "data-adsense-excluded"],
      childList: true,
      subtree: true
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
