/* Curated comparison state. All card paint and geometry belong to ManaScoutPrinting. */
((root) => {
  'use strict';

  const renderer = typeof module === 'object' && module.exports
    ? require('./printing-presentation.js') : root.ManaScoutPrinting;
  const canonicalOrigin = 'https://manascout.co.uk';
  const uuidPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/;
  const tickMs = 1000 / 30;
  const inputs = ['view-x', 'view-y', 'light-x', 'light-y'];
  const empty = () => ({ view: [0, 0], light: [0, 0] });
  const fold = value => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  function readPreset(search, presets, fallback) {
    if (!search) return { id: fallback, invalid: false };
    const pairs = [...new URLSearchParams(search)];
    const id = pairs[0]?.[1];
    return pairs.length === 1 && pairs[0][0] === 'preset' && presets.has(id)
      ? { id, invalid: false } : { id: fallback, invalid: true };
  }

  const sharePath = (id, fallback) => renderer.labPath(id, fallback);

  function motionPose(ms) {
    const angle = ms / 14000 * Math.PI * 2;
    return { view: [.24 * Math.sin(angle), -.16 * Math.sin(angle + .48)],
      light: [.82 * Math.sin(angle - .7), .65 * Math.sin(angle - 1.34)] };
  }

  function validExample(example, renderer) {
    if (!uuidPattern.test(example?.card?.id || '') || !renderer.available(example.card).includes(example.finish)) return false;
    const material = renderer.material(example.card, example.finish);
    if (material.profile !== example.profile || material.label !== example.label) return false;
    const scan = renderer.imageUrl(example.scan);
    if (!scan || !new URL(scan).pathname.endsWith(`/${example.card.id}.jpg`)) return false;
    if (typeof example.url !== 'string' || !/^\/(?:card\/[a-z0-9-]+\/)?\?/.test(example.url)) return false;
    const target = new URL(example.url, canonicalOrigin);
    const query = target.searchParams;
    const identityMatches = query.get('printing') === example.card.id && query.get('finish') === example.finish;
    return target.origin === canonicalOrigin && identityMatches && (target.pathname === '/'
      ? query.get('q') === example.card.name : /^\/card\/[a-z0-9-]+\/$/.test(target.pathname));
  }

  function validPair(entries, renderer) {
    if (entries?.length !== 2 || !entries.every(entry => validExample(entry, renderer))) return false;
    const [left, right] = entries;
    if (left.card.id === right.card.id && left.finish === right.finish) return false;
    return left.profile !== right.profile || (left.profile === 'unavailable' && left.label !== right.label);
  }

  function directoryMatches(query, label, aliases) {
    const subject = fold([label, ...aliases].join(' '));
    return fold(query).split(' ').every(word => subject.includes(word));
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { readPreset, sharePath, motionPose, validExample, validPair, directoryMatches };
    return;
  }

  if (!renderer?.setLighting) return;
  const get = id => document.getElementById(id);
  const $ = suffix => get('foil-' + suffix);
  const data = JSON.parse($('lab-data').textContent);
  const presets = new Map(data.presets.map(preset => [preset.id, preset]));
  const gallery = $('gallery');
  const specimens = $('specimens');
  const selector = $('preset');
  const status = $('status');
  const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
  const blueprint = specimens.firstElementChild.cloneNode(true);
  blueprint.querySelector('[data-field="art"]').replaceChildren();
  const controls = inputs.map($);
  const values = controls.map(input => get(`${input.id}-value`));
  const quickLight = $('quick-light');
  let selected = null;
  let hosts = [];
  let showing = false;
  let leaving = false;
  let playing = !reduced.matches;
  let playTime = 0;
  let previous = null;
  let rendered = null;
  let frame = 0;
  let pose = empty();
  let resumeFrom = pose;
  let resumeAt = 0;

  function draw(running) {
    for (const host of hosts) renderer.setLighting(host, { ...pose, paused: !running });
  }

  function motionButton() {
    const button = $('play');
    button.disabled = reduced.matches;
    button.textContent = playing ? 'Pause' : 'Resume';
    button.setAttribute('aria-label', playing ? 'Pause motion' : 'Resume motion');
    $('motion-note').textContent = reduced.matches ? 'Reduced motion is on. The sliders remain available.' :
      playing ? 'The light sweeps across both cards. Adjust a slider to hold the comparison still.' : '';
  }

  function syncInputValues() {
    const axes = [...pose.view, ...pose.light];
    controls.forEach((input, index) => {
      const display = String(Math.round(axes[index] * 100));
      if (input.value !== display) input.value = display;
      if (values[index].textContent !== display) values[index].textContent = display;
    });
    if (quickLight.value !== controls[2].value) quickLight.value = controls[2].value;
  }

  function canAnimate() {
    return playing && !reduced.matches && showing && !document.hidden && !leaving && hosts.length === 2;
  }

  function animate(now) {
    frame = 0;
    if (!canAnimate()) {
      syncMotion();
      return;
    }
    if (previous !== null) playTime += Math.min(50, now - previous);
    previous = now;
    if (rendered === null || now - rendered >= tickMs - 1) {
      rendered = now;
      const target = motionPose(playTime);
      const progress = Math.min(1, (playTime - resumeAt) / 650);
      const ease = progress * progress * (3 - 2 * progress);
      const blend = (from, to) => to.map((value, i) => Math.round((from[i] + (value - from[i]) * ease) * 100) / 100);
      pose = { view: blend(resumeFrom.view, target.view), light: blend(resumeFrom.light, target.light) };
      syncInputValues();
      draw(true);
    }
    frame = root.requestAnimationFrame(animate);
  }

  function syncMotion() {
    if (playing && reduced.matches) {
      playing = false;
      syncInputValues();
      motionButton();
    }
    const active = canAnimate();
    gallery.toggleAttribute('data-auto-playing', active);
    if (active) {
      if (!frame) frame = root.requestAnimationFrame(animate);
    } else {
      if (frame) root.cancelAnimationFrame(frame);
      frame = 0;
      previous = rendered = null;
      draw(false);
    }
  }

  function stampRobots() {
    document.querySelector('meta[name="robots"]').content = location.search
      ? 'noindex,follow' : 'index,follow,max-image-preview:large';
  }

  function slot(example, index, seed) {
    const node = seed || blueprint.cloneNode(true);
    node.dataset.slot = index;
    const card = example.card;
    const identity = `${card.set.toUpperCase()} #${card.collector_number}`;
    const field = name => node.querySelector(`[data-field="${name}"]`);
    field('label').textContent = example.label;
    field('name').textContent = card.name;
    field('set').textContent = `${card.set_name} · ${identity}`;
    const date = document.createElement('time');
    date.dateTime = example.date;
    date.textContent = example.date.slice(0, 4);
    field('credit').replaceChildren(`${card.artist} · ${example.language} · `, date);
    field('finish').textContent = `Physical finish · ${example.finishName}`;
    field('status').textContent = example.status;
    field('preview').hidden = example.profile !== 'unavailable';
    field('evidence').textContent = example.evidence;
    field('catalogue').href = example.catalogue;
    const publisher = field('publisher');
    publisher.hidden = !example.publisher;
    if (example.publisher) publisher.href = example.publisher;
    else publisher.removeAttribute('href');
    const inspect = field('inspect');
    inspect.href = example.url;
    inspect.setAttribute('aria-label', `Inspect this printing of ${card.name}, ${identity}, ${example.label}`);
    const art = field('art');
    if (seed) renderer.enhance(art.querySelector('img'), card, example.finish);
    else art.innerHTML = renderer.markup({ card, finish: example.finish, src: example.scan,
      alt: `${card.name}, ${identity}, illustrated by ${card.artist}` });
    const host = art.querySelector('.ms-physical');
    const image = art.querySelector('img');
    if (!host || !image) return null;
    const fallback = document.createElement('div');
    fallback.className = 'foil-art-unavailable';
    fallback.hidden = true;
    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    message.textContent = 'Artwork unavailable. The exact printing link is below.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Retry artwork';
    let retryAttempts = 0;
    retry.addEventListener('click', () => {
      retry.disabled = true;
      message.textContent = 'Loading artwork…';
      const retryUrl = new URL(example.scan);
      retryUrl.searchParams.set('retry', `${Date.now()}-${++retryAttempts}`);
      image.src = retryUrl.href;
    });
    fallback.append(message, retry);
    art.append(fallback);
    const fail = () => {
      message.textContent = 'Artwork unavailable. The exact printing link is below.';
      retry.disabled = false;
      fallback.hidden = false;
      host.hidden = true;
    };
    image.addEventListener('error', fail);
    image.addEventListener('load', () => {
      const retryFocused = document.activeElement === retry;
      host.hidden = false;
      fallback.hidden = true;
      if (retryFocused) inspect.focus();
    });
    if (image.complete && !image.naturalWidth) fail();
    return { node, host };
  }

  function switchTo(id, updateUrl = false) {
    const preset = presets.get(id);
    const entries = preset?.examples.map(key => data.examples[key]);
    if (!validPair(entries, renderer)) {
      status.textContent = 'That exact comparison is unavailable. Choose another preset or return to the default.';
      if (selected) selector.value = selected;
      return false;
    }
    if (selected !== id) {
      const seeds = selected === null && id === data.default ? [...specimens.children] : [];
      const detached = entries.map((entry, index) => slot(entry, index, seeds[index]));
      if (detached.some(item => !item)) {
        status.textContent = 'This comparison could not be opened. The current exact printings are still available.';
        if (selected) selector.value = selected;
        return false;
      }
      hosts.forEach(renderer.resetLighting);
      hosts = detached.map(item => item.host);
      draw(canAnimate());
      if (!seeds.length) specimens.replaceChildren(...detached.map(item => item.node));
      selected = id;
      $('pair-kind').textContent = preset.kind === 'matched' ? 'Same illustration' : 'Educational comparison';
      $('pair-note').textContent = preset.note;
      $('copy-fallback').hidden = true;
    }
    selector.value = id;
    status.textContent = '';
    if (updateUrl && location.pathname + location.search + location.hash !== sharePath(id, data.default)) {
      history.pushState(null, '', sharePath(id, data.default));
    }
    stampRobots();
    syncMotion();
    return true;
  }

  function restore() {
    const state = readPreset(location.search, presets, data.default);
    const legacy = !location.search && !history.state?.foilDirectory && renderer.labPresetForAnchor(location.hash);
    const requested = legacy || state.id;
    if (!switchTo(requested) && requested !== data.default) {
      switchTo(data.default);
      if (selected === data.default) {
        history.replaceState(null, '', sharePath(selected, data.default));
        stampRobots();
      }
      status.textContent = 'The exact shared comparison is unavailable. Showing the default when available.';
    } else if (state.invalid) {
      status.textContent = 'This comparison link is unsupported. The default comparison is shown.';
    } else if (legacy && legacy !== data.default) {
      history.replaceState(null, '', sharePath(legacy, data.default) + location.hash);
      stampRobots();
    }
  }

  function adjust(input, value) {
    if (playing) {
      playing = false;
      syncInputValues();
    }
    input.value = value;
    const [x, y, lightX, lightY] = controls.map(control => Number(control.value) / 100);
    pose = { view: [x, y], light: [lightX, lightY] };
    syncInputValues();
    motionButton();
    syncMotion();
  }
  controls.forEach(input => input.addEventListener('input', () => adjust(input, input.value)));
  quickLight.addEventListener('input', () => adjust(controls[2], quickLight.value));
  $('play').addEventListener('click', () => {
    playing = !playing;
    if (playing) {
      resumeFrom = pose;
      resumeAt = playTime;
    } else syncInputValues();
    motionButton();
    syncMotion();
  });
  $('reset').addEventListener('click', () => {
    playing = false;
    playTime = 0;
    resumeFrom = pose = empty();
    resumeAt = 0;
    syncInputValues();
    motionButton();
    syncMotion();
    status.textContent = 'Viewing and lighting controls centred.';
  });
  $('default').addEventListener('click', () => {
    playing = !reduced.matches;
    playTime = 0;
    resumeFrom = pose = empty();
    resumeAt = 0;
    syncInputValues();
    motionButton();
    switchTo(data.default, true);
    status.textContent = 'Default Sol Ring comparison restored.';
  });
  selector.addEventListener('change', () => switchTo(selector.value, true));
  $('card-size').addEventListener('click', () => {
    const enabled = gallery.toggleAttribute('data-large-cards');
    $('card-size').setAttribute('aria-pressed', enabled);
  });
  $('copy').addEventListener('click', async () => {
    if (!selected) return;
    const requested = selected;
    const url = new URL(sharePath(requested, data.default), location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      if (selected !== requested) return;
      $('copy-fallback').hidden = true;
      status.textContent = 'Comparison link copied.';
    } catch {
      if (selected !== requested) return;
      const text = $('share-url');
      $('copy-fallback').hidden = false;
      text.value = url;
      text.focus();
      text.select();
      status.textContent = 'Copy the selected comparison link.';
    }
  });

  const cards = Array.from(document.querySelectorAll('.foil-treatment'));
  $('filter').addEventListener('input', () => {
    let visible = 0;
    for (const card of cards) {
      const matches = directoryMatches($('filter').value, card.querySelector('h3').textContent, data.search[card.id]);
      card.hidden = !matches;
      if (matches) visible++;
    }
    $('match-count').textContent = visible ? `${visible} treatments shown` : 'No treatments match. Try another name.';
  });
  document.querySelectorAll('[data-preset]').forEach(button => {
    button.hidden = false;
    button.addEventListener('click', () => {
      if (switchTo(button.dataset.preset, true)) $('comparison-heading').focus();
    });
  });
  document.querySelector('.foil-treatment-jumps').addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const treatment = get(link.hash.slice(1));
    if (!treatment) return;
    event.preventDefault();
    if ($('filter').value) {
      $('filter').value = '';
      $('filter').dispatchEvent(new Event('input'));
    }
    if (location.hash !== link.hash) history.pushState({ foilDirectory: true }, '', location.pathname + location.search + link.hash);
    treatment.querySelector('summary').focus({ preventScroll: true });
    treatment.scrollIntoView({ block: 'start' });
  });

  const outside = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
    showing = entry.isIntersecting;
    syncMotion();
  }, { threshold: .08 }) : null;
  let visibilityFrame = 0;
  function scheduleVisibility() {
    if (outside || visibilityFrame || leaving || document.hidden) return;
    visibilityFrame = root.requestAnimationFrame(() => {
      visibilityFrame = 0;
      const bounds = specimens.getBoundingClientRect();
      showing = bounds.bottom > 0 && bounds.top < root.innerHeight;
      syncMotion();
    });
  }
  if (outside) outside.observe(specimens);
  else {
    root.addEventListener('scroll', scheduleVisibility, { passive: true });
    root.addEventListener('resize', scheduleVisibility);
    scheduleVisibility();
  }
  function preferenceChanged() {
    playing = false;
    syncInputValues();
    motionButton();
    syncMotion();
  }
  if (reduced.addEventListener) reduced.addEventListener('change', preferenceChanged);
  else reduced.addListener(preferenceChanged);
  document.addEventListener('visibilitychange', () => {
    scheduleVisibility();
    syncMotion();
  });
  root.addEventListener('pagehide', () => {
    leaving = true;
    outside?.disconnect();
    if (visibilityFrame) root.cancelAnimationFrame(visibilityFrame);
    visibilityFrame = 0;
    syncMotion();
  });
  root.addEventListener('pageshow', () => {
    leaving = false;
    outside?.observe(specimens);
    scheduleVisibility();
    syncMotion();
  });
  root.addEventListener('popstate', restore);
  restore();
  if (selected) {
    $('quick-controls').removeAttribute('data-pending');
    $('controls').hidden = false;
    $('control-jump').hidden = false;
    $('light-scrub').hidden = false;
    $('card-size').hidden = false;
    $('directory-filter').hidden = false;
    motionButton();
  }
})(typeof window === 'undefined' ? globalThis : window);
