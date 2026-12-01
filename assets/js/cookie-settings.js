/* CookieYes owns consent. This feedback keeps its revisit control useful while it is unavailable. */
document.addEventListener("click", event => {
  const button = event.target.closest?.("button.cky-banner-element");
  if (!button) return;
  let status = button.parentElement.querySelector("[data-cookie-settings-status]");
  if (typeof window.getCkyConsent === "function") {
    status?.remove();
    return;
  }
  if (!status) {
    status = document.createElement("small");
    status.dataset.cookieSettingsStatus = "";
    status.setAttribute("role", "status");
    button.after(status);
  }
  status.textContent = "Cookie settings are unavailable right now. Try again shortly or reload this page.";
});
