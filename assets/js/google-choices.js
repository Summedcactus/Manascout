/* Only referenced by the isolated Privacy & Messaging review build. */
document.querySelector("[data-google-choices]")?.addEventListener("click", () => {
  const status = document.querySelector("[data-choices-status]");
  try {
    if (typeof window.googlefc?.showRevocationMessage !== "function") throw Error();
    window.googlefc.showRevocationMessage();
    status.textContent = "";
  } catch {
    status.textContent = "Privacy choices could not load. Reload this page to try again.";
  }
});
