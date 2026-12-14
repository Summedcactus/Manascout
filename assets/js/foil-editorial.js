/* Keep exact-printing actions available when a static catalogue image fails. */
(() => {
  for (const image of document.querySelectorAll('.foil-editorial-scan img')) {
    const notice = image.nextElementSibling;
    const markFailure = () => {
      image.hidden = true;
      notice.hidden = false;
    };
    image.addEventListener('error', markFailure, { once: true });
    if (image.complete && !image.naturalWidth) markFailure();
  }
})();
