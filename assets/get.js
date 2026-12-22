// The page ads open (/get/). Two small jobs, nothing stored and nothing sent:
// 1. /get/?a=aunz puts that campaign's name in the App Store links (Apple's own campaign
//    token, "ma_aunz"), so App Store Connect can count the downloads it brought.
// 2. The bar with the App Store button shows while no other App Store button is on screen.
(function () {
  "use strict";
  var name = new URLSearchParams(location.search).get("a") || "";
  if (/^[a-z0-9]{1,24}$/.test(name)) {
    document.querySelectorAll("a[data-appstore]").forEach(function (a) {
      var url = new URL(a.href);
      url.searchParams.set("ct", "ma_" + name);
      a.href = url.href;
    });
  }

  var bar = document.querySelector("[data-bar]");
  var spots = document.querySelectorAll("[data-cta]");
  if (!bar || !("IntersectionObserver" in window)) return;
  var seen = new Set();
  var watch = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); });
    bar.hidden = seen.size > 0;
  });
  spots.forEach(function (s) { watch.observe(s); });
})();
