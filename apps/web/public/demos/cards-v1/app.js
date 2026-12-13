const $ = (q) => document.querySelector(q);
const mobile = matchMedia('(max-width:900px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const saved = [false, true],
  views = [];
const dialog = $('dialog'),
  main = $('main');
let selected = Math.max(0, letters.indexOf(location.hash.slice(1, 2).toUpperCase()));
let current = 0;
document.documentElement.lang = en ? 'en' : 'zh-CN';
$('nav .info').textContent = t('示例 ⓘ', 'Info');
$('#prior').textContent = t('上一版', 'Previous demo');
$('#prior').href += location.search;
$('#next').textContent = t('换个社区 ↕', 'Next place ↕');
$('#next').onclick = () => switchPlace();
$('#language').textContent = t('English', '中文');
$('#language').onclick = () => {
  location.search = en ? '' : '?en';
};
$('header .info').textContent = t('操作说明', 'How to use');
$('footer span').textContent = t(
  '上下滑动视频同步切换社区。点画面暂停，点场景名打开相册。',
  'Swipe vertically to change all four places. Tap to pause or tap the scene title for photos.',
);
$('footer span:last-child').textContent = t(
  '交互原型 · 数字和房源均为示例',
  'Prototype · Sample data and fictional homes',
);
function notes() {
  dialog.querySelector('div').innerHTML =
    t(
      '<h2>同一个社区，四种看法</h2><p>在视频上左右滑动切方案，或者点顶部字母。上下滑动换社区，点画面暂停。</p><p><b>A</b>　先看数字，再选房源或社区详情。</p><p><b>B</b>　点白色信息卡或从卡片往上拉看详情。点视频隐藏信息卡，再点恢复。</p><p><b>C</b>　先看影像，价格和通勤放在画面下方。</p><p><b>D</b>　点视频右上角展开，再点左上角收起。</p><small>影片与照片取自项目。房价、评级和通勤均为示例，房源为虚构数据。</small>',
      '<h2>Four ways to browse</h2><p>Swipe up for another neighborhood. On mobile, swipe sideways for a new design. Tap to pause.</p><p>A · Compare numbers first. B · Pull up the white panel for details or tap the film to hide the panel. C · Read the story first. D · Expand the film with the top-right control.</p><small>Project footage. Sample figures and fictional homes.</small>',
    ) +
    '<a href="../life-v1/index.html' +
    location.search +
    '">' +
    t('看上一版', 'Previous demo') +
    '</a><a href="' +
    (en ? '?' : '?en') +
    '#' +
    letters[selected] +
    '">' +
    t('English', '中文') +
    '</a><a href="preview.jpg">' +
    t('四屏对照图', 'All layouts') +
    '</a>';
  dialog.showModal();
}
document.querySelectorAll('.info').forEach((b) => {
  b.onclick = notes;
});
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
const tabs = $('nav div');
tabs.innerHTML = variants
  .map(
    (name, i) =>
      '<button aria-label="' +
      name +
      '">' +
      letters[i] +
      (en ? '' : ' ' + name.slice(0, 2)) +
      '</button>',
  )
  .join('');
Array.from(tabs.children).forEach((button, i) => {
  button.onclick = () => choose(i);
});
function mark() {
  Array.from(tabs.children).forEach((button, i) =>
    button.setAttribute('aria-pressed', String(i === selected)),
  );
}
function choose(i) {
  selected = (i + 4) % 4;
  history.replaceState(null, '', '#' + letters[selected]);
  mark();
  const s = views[0];
  s.variant = selected;
  s.full = false;
  s.stack = [];
  if (s.page === 'feed') paint(s);
  else {
    s.page = 'feed';
    render(s);
  }
}
function switchPlace() {
  current = 1 - current;
  for (const s of views) {
    s.p = current;
    s.stack = [];
    s.page = 'feed';
    s.progress = 0;
    render(s);
  }
}
function paint(s) {
  const el = s.el.querySelector('.film'),
    video = el.querySelector('video');
  const [x, y, w, h, r] = bounds(s);
  Object.assign(video.style, {
    top: (y / s.h) * 100 + '%',
    left: x / 3.9 + '%',
    width: w / 3.9 + '%',
    height: (h / s.h) * 100 + '%',
    borderRadius: (r / w) * 100 + '% / ' + (r / h) * 100 + '%',
  });
  el.querySelector('svg')?.remove();
  el.insertAdjacentHTML('beforeend', card(s));
}
function mountFilm(s, box) {
  box.classList.add('film');
  const v = document.createElement('video');
  v.muted = true;
  v.loop = true;
  v.playsInline = true;
  const f = '../life-v1/' + places[s.p].film;
  v.poster = f + '.jpg';
  v.src = f + '.mp4';
  box.append(v);
  paint(s);
  const status = () => {
    if (!box.isConnected) return;
    s.paused = v.paused;
    box.querySelector('.playicon').innerHTML = icon(
      s.paused ? 'play' : 'pause',
      0,
      0,
      16,
      white,
      white,
    );
  };
  v.onpause = v.onplay = status;
  v.onloadedmetadata = () => {
    if (s.progress && Number.isFinite(v.duration)) v.currentTime = v.duration * s.progress;
  };
  v.ontimeupdate = () => {
    if (!v.duration || !box.isConnected) return;
    s.progress = v.currentTime / v.duration;
    const bar = box.querySelector('.progress');
    bar.querySelector('rect').setAttribute('width', Number(bar.dataset.width) * s.progress);
  };
  if (!s.paused) v.play().catch(status);
}
function render(s, scroll = 0) {
  const el = s.el;
  s.h = mobile.matches ? Math.max(540, Math.round((el.clientHeight * 390) / el.clientWidth)) : 820;
  const box = document.createElement('div');
  box.className = 'page';
  const old = el.querySelector('video');
  if (old) {
    old.onpause = null;
    old.pause();
  }
  el.replaceChildren(box);
  if (s.page === 'feed') mountFilm(s, box);
  else if (s.page === 'detail') {
    box.innerHTML = detail(s);
    el.insertAdjacentHTML(
      'beforeend',
      bottom(
        'compare',
        t('与 ' + places[1 - s.p].name + ' 对比', 'Compare with ' + places[1 - s.p].name),
      ),
    );
  } else if (s.page === 'compare') {
    box.innerHTML = compare(s);
    el.insertAdjacentHTML('beforeend', svg(nav('compare', 0), 80, 'dock'));
  } else if (s.page === 'homes') box.innerHTML = homes(s);
  else if (s.page === 'gallery') {
    box.style.touchAction = 'pan-y';
    box.innerHTML = gallery(s);
  } else {
    box.innerHTML = collection(s);
    if (s.page === 'search') {
      const input = document.createElement('input');
      input.type = 'search';
      input.placeholder = t('社区或城市', 'Community or city');
      input.value = s.filter;
      input.style.cssText =
        'position:absolute;left:18%;width:72%;border:0;background:none;font-size:16px;color:#18372e';
      input.style.top = (90 * box.clientWidth) / 390 + 'px';
      input.style.height = (50 * box.clientWidth) / 390 + 'px';
      input.oninput = () => {
        s.filter = input.value;
        box.querySelector('svg').outerHTML = collection(s);
      };
      box.append(input);
    }
  }
  box.scrollTop = scroll;
}
function openPage(s, page, p = s.p) {
  if (s.page !== page)
    s.stack.push({ page: s.page, p: s.p, scroll: s.el.querySelector('.page').scrollTop });
  if (s.stack.length > 16) s.stack.shift();
  if (s.p !== p) s.progress = 0;
  s.page = page;
  s.p = p;
  render(s);
}
function act(s, a) {
  const box = s.el.querySelector('.page');
  if (a === 'back') {
    if (s.page === 'feed' && s.full) {
      s.full = false;
      return paint(s);
    }
    const prev = s.stack.pop() || { p: current, page: 'feed', scroll: 0 };
    s.page = prev.page;
    s.p = prev.p;
    return render(s, prev.scroll);
  }
  if (a === 'save') {
    saved[s.p] = !saved[s.p];
    for (const v of views) {
      if (v.page === 'saved') render(v);
      const heart = v.el.querySelector('[data-action=save]');
      if (!heart) continue;
      const path = heart.querySelector('path');
      path.setAttribute('fill', saved[v.p] ? path.getAttribute('stroke') : 'none');
      heart.setAttribute('aria-label', saved[v.p] ? t('取消收藏', 'Unsave') : t('收藏', 'Save'));
    }
    return;
  }
  if (a === 'expand' || (a === 'play' && s.variant === 1 && !s.control)) {
    s.full = !s.full;
    return paint(s);
  }
  if (a === 'play') {
    const v = box.querySelector('video');
    if (v.paused) v.play().catch(() => v.onpause());
    else v.pause();
    return;
  }
  if (a === 'feed') {
    s.stack = [];
    s.full = false;
    return openPage(s, 'feed', current);
  }
  if (a.startsWith('jump'))
    return box.scrollTo({
      top: ([273, 733, 975, 1215][Number(a.at(-1))] * box.clientWidth) / 390,
      behavior: reduced.matches ? 'auto' : 'smooth',
    });
  if (a.startsWith('image')) {
    s.image = Number(a.at(-1));
    return openPage(s, 'gallery');
  }
  if (a === 'prevImg' || a === 'nextImg') {
    s.image = (s.image + (a === 'nextImg' ? 1 : 4)) % 5;
    return render(s);
  }
  if (a.startsWith('open')) return openPage(s, 'detail', Number(a.at(-1)));
  if (a.startsWith('priority')) {
    s.priority = Number(a.at(-1));
    box.querySelector('svg').outerHTML = compare(s);
    return;
  }
  if (a === 'swap') {
    s.reverse = !s.reverse;
    return render(s);
  }
  if (['search', 'saved', 'compare', 'detail', 'homes'].includes(a)) openPage(s, a);
}
function listen(s) {
  let start;
  const el = s.el;
  function click(e) {
    const target = e.target.closest('[data-action]');
    if (!target || performance.now() < s.ignoreUntil) return;
    s.control = !!target.querySelector('.playicon');
    act(s, target.dataset.action);
  }
  el.onclick = click;
  el.onkeydown = (e) => {
    if (e.target.matches('input')) return;
    if (['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      click(e);
    }
    if (e.key === 'Escape') act(s, 'back');
    if (e.key === 'ArrowDown' && s.page === 'feed') switchPlace();
  };
  el.onpointerdown = (e) => {
    start = {
      x: e.clientX,
      y: e.clientY,
      sheet: s.page === 'feed' && s.variant === 1 && !!e.target.closest('[data-action=detail]'),
    };
  };
  el.onpointercancel = () => {
    start = null;
  };
  el.onpointerup = (e) => {
    if (!start) return;
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y,
      sheet = start.sheet;
    start = null;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 42) return;
    s.ignoreUntil = performance.now() + 350;
    if (s.page === 'gallery' && horizontal) return act(s, dx < 0 ? 'nextImg' : 'prevImg');
    if (s.page !== 'feed') return;
    if (horizontal) {
      if (mobile.matches) choose(selected + (dx < 0 ? 1 : -1));
      return;
    }
    if (sheet && dy < 0) return act(s, 'detail');
    switchPlace();
  };
  el.addEventListener(
    'wheel',
    (e) => {
      if (s.page !== 'feed' || Math.abs(e.deltaY) < 12 || e.ctrlKey) return;
      e.preventDefault();
      const now = performance.now();
      if (!s.wheel || now - s.wheel > 400) switchPlace();
      s.wheel = now;
    },
    { passive: false },
  );
}
function setup() {
  main.replaceChildren();
  views.length = 0;
  mark();
  for (const i of mobile.matches ? [selected] : [0, 1, 2, 3]) {
    const section = document.createElement('section');
    section.innerHTML =
      '<div class="caption"><b>' +
      letters[i] +
      '</b>' +
      variants[i] +
      '</div><div class="phone"></div>';
    main.append(section);
    const s = {
      el: section.lastElementChild,
      variant: i,
      page: 'feed',
      p: current,
      stack: [],
      saved,
      priority: 0,
      filter: '',
      paused: reduced.matches,
      full: false,
      progress: 0,
    };
    views.push(s);
    listen(s);
    render(s);
  }
}
mobile.addEventListener('change', setup);
let timer;
window.addEventListener('resize', () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!mobile.matches) return;
    const s = views[0];
    if (s.page === 'feed') {
      s.h = Math.max(540, Math.round((s.el.clientHeight * 390) / s.el.clientWidth));
      paint(s);
    } else if (!s.el.querySelector('input:focus')) render(s, s.el.querySelector('.page').scrollTop);
  }, 100);
});
setup();
