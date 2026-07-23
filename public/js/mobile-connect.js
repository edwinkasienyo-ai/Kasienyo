(function () {
  var input = document.getElementById("phoneUrl");
  var copyBtn = document.getElementById("copyBtn");
  var copyMsg = document.getElementById("copyMsg");
  var qrImg = document.getElementById("qrImg");
  var lanList = document.getElementById("lanCandidates");

  function showCopied() {
    if (copyMsg) copyMsg.hidden = false;
  }

  function fallbackCopy() {
    if (!input) return;
    input.select();
    try {
      document.execCommand("copy");
      showCopied();
    } catch (_) {
      /* ignore */
    }
  }

  if (copyBtn && input) {
    copyBtn.addEventListener("click", function () {
      var text = input.value || "";
      if (!text || text.indexOf("YOUR-PC-IP") >= 0) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(showCopied).catch(fallbackCopy);
      } else {
        fallbackCopy();
      }
    });
  }

  function setQrForUrl(url) {
    if (!qrImg || !url) return;
    qrImg.src =
      "https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=" + encodeURIComponent(url);
  }

  function renderCandidates(candidates) {
    if (!lanList || !Array.isArray(candidates) || !candidates.length) return;
    lanList.innerHTML = candidates
      .map(function (row) {
        var tag = row.virtual ? " (virtual — skip on phone)" : " (recommended for Wi-Fi)";
        return "<li><code>" + row.url + "</code>" + tag + "</li>";
      })
      .join("");
    lanList.hidden = false;
  }

  fetch("/api/system/host-lan-url", { credentials: "same-origin" })
    .then(function (res) {
      return res.json();
    })
    .then(function (payload) {
      var url = String(payload?.login_url || "").trim();
      if (input && url) {
        input.value = url;
        setQrForUrl(url);
      }
      renderCandidates(payload?.candidates || []);
      var hint = document.getElementById("lanPrimaryHint");
      if (hint && payload?.host) {
        hint.textContent = "Primary LAN IP on this PC: " + payload.host + " (port " + (payload.port || 5080) + ")";
        hint.hidden = false;
      }
    })
    .catch(function () {
      /* static template fallback */
    });
})();
