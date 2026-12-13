const $ = (sel) => document.querySelector(sel);
const main = $('main'),
  dialog = $('dialog'),
  saved = [false, true];
const mobile = matchMedia('(max-width:760px)');
document.documentElement.lang = en ? 'en' : 'zh-CN';
$('#language').textContent = t('English', '中文');
$('#reset').textContent = t('重置', 'Reset');
$('#about').textContent = t('设计说明', 'Design notes');
$('#hint').textContent = t(
  '三屏均可独立操作。上滑切换社区，点照片看相册，切换偏好看对比。',
  'Try each screen. Swipe up for another film, open photos or change priorities.',
);
$('#note').textContent = t('交互原型 · 数字均为示例', 'Prototype · Sample data');
function showNotes() {
  dialog.querySelector('div').innerHTML =
    t(
      '<h2>搬家前，先住进这里</h2><p><b>发现</b>　先看环境。上滑切换社区，点爱心才会收藏。点画面可以暂停。</p><p><b>详情</b>　先逛一逛，再查数字。点照片打开相册，点「学校」或「费用」跳到关心的内容。</p><p><b>对比</b>　选「通勤优先」或「预算优先」，看结论和指标顺序如何变化。绿色标记较低的价格或较短的车程。</p><small>影片和照片来自项目素材。房价、评级、通勤等均为演示数据，不代表实际情况。</small>',
      '<h2>Live there before you move there.</h2><p>Swipe to see another neighborhood. Tap the video to pause or the heart to save.</p><p>Open the gallery or jump to costs, schools and everyday trips.</p><p>Compare by commute or budget. Green highlights shorter drives and lower prices.</p><small>Project imagery. All values are illustrative.</small>',
    ) +
    '<p><button style="float:none;font-size:15px;text-decoration:underline" onclick="switchLanguage()">' +
    t('Switch to English', '切换到中文') +
    '</button></p>';
  dialog.showModal();
}
function switchLanguage() {
  location.search = en ? '' : '?en';
}
$('#language').onclick = switchLanguage;
$('#about').onclick = showNotes;
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
const views = [];
function setup() {
  main.replaceChildren();
  views.length = 0;
  const titles = t(['发现社区', '社区详情', '社区对比'], ['Discover', 'Neighborhood', 'Compare']);
  ['feed', 'detail', 'compare'].forEach((page, i) => {
    if (i && mobile.matches) return;
    const section = document.createElement('section');
    section.innerHTML =
      '<div class="caption"><span>0' +
      (i + 1) +
      '</span>' +
      titles[i] +
      '</div><div class="phone"></div>';
    main.append(section);
    const el = section.lastElementChild;
    const s = {
      el,
      page,
      p: 0,
      h: 820,
      saved,
      stack: [],
      filter: '',
      priority: 0,
      reverse: false,
      image: 0,
      paused: matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
    views.push(s);
    el.addEventListener('click', (e) => {
      if (performance.now() < s.ignoreUntil) return;
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action) act(s, action);
    });
    el.addEventListener('keydown', (e) => {
      if (e.target.matches('input')) return;
      if (e.key === 'Escape') act(s, 'back');
      if (e.key === 'ArrowDown' && s.page === 'feed') act(s, 'next');
      if (['Enter', ' '].includes(e.key) && e.target.dataset.action) {
        e.preventDefault();
        act(s, e.target.dataset.action);
      }
    });
    let start;
    el.addEventListener('pointerdown', (e) => {
      start = [e.clientX, e.clientY];
    });
    el.addEventListener('pointercancel', () => {
      start = null;
    });
    el.addEventListener('pointerup', (e) => {
      if (!start) return;
      const dx = e.clientX - start[0],
        dy = e.clientY - start[1];
      start = null;
      if (s.page === 'feed' && Math.abs(dy) > 48 && Math.abs(dy) > Math.abs(dx)) {
        s.ignoreUntil = performance.now() + 350;
        act(s, 'next');
      } else if (s.page === 'gallery' && Math.abs(dx) > 48) {
        s.ignoreUntil = performance.now() + 350;
        act(s, dx < 0 ? 'nextImg' : 'prevImg');
      }
    });
    el.addEventListener(
      'wheel',
      (e) => {
        if (s.page !== 'feed' || Math.abs(e.deltaY) < 12 || e.ctrlKey) return;
        e.preventDefault();
        const now = performance.now();
        if (!s.lastWheel || now - s.lastWheel > 370) act(s, 'next');
        s.lastWheel = now;
      },
      { passive: false },
    );
    render(s);
  });
}
function navigate(s, page, idx = s.p) {
  const old = s.el.querySelector('.page');
  if (s.page !== page) s.stack.push({ page: s.page, p: s.p, scroll: old.scrollTop });
  if (s.stack.length > 24) s.stack.shift();
  s.page = page;
  s.p = idx;
  render(s);
}
function act(s, a) {
  let box = s.el.querySelector('.page');
  if (a === 'more') return showNotes();
  if (a === 'back') {
    const prev = s.stack.pop() || { page: 'feed', p: s.p, scroll: 0 };
    s.page = prev.page;
    s.p = prev.p;
    return render(s, prev.scroll);
  }
  if (a === 'save') {
    saved[s.p] = !saved[s.p];
    views.forEach((v) => {
      const heart = v.el.querySelector('[data-action="save"]');
      if (heart) {
        const on = saved[v.p];
        heart
          .querySelector('path')
          .setAttribute('fill', on ? (v.page === 'feed' ? white : green) : 'none');
        heart.setAttribute('aria-label', on ? t('取消收藏', 'Unsave') : t('收藏', 'Save'));
      }
      if (v.page === 'saved') render(v);
    });
    return;
  }
  if (a === 'play') {
    const film = box.querySelector('video');
    if (film.paused)
      film.play().catch(() => {
        s.paused = true;
      });
    else film.pause();
    return;
  }
  if (a === 'next') {
    s.p = 1 - s.p;
    return render(s);
  }
  if (a.startsWith('jump')) {
    const y = [273, 656, 897, 1137][Number(a.at(-1))];
    box.scrollTo({ top: (y * box.clientWidth) / 390, behavior: 'smooth' });
    return;
  }
  if (a.startsWith('image')) {
    s.image = Number(a.at(-1));
    return navigate(s, 'gallery');
  }
  if (a === 'nextImg' || a === 'prevImg') {
    s.image = (s.image + (a === 'nextImg' ? 1 : 4)) % 5;
    return render(s);
  }
  if (a.startsWith('open')) return navigate(s, 'detail', Number(a.at(-1)));
  if (a.startsWith('priority')) {
    s.priority = Number(a.at(-1));
    const content = box.querySelector('svg');
    content.outerHTML = compare(s);
    return;
  }
  if (a === 'swap') {
    s.reverse = !s.reverse;
    return render(s);
  }
  if (['detail', 'compare', 'feed', 'search', 'saved'].includes(a)) navigate(s, a);
}
function render(s, scroll = 0) {
  const el = s.el,
    p = places[s.p];
  s.h = mobile.matches ? Math.max(640, Math.round((390 * el.clientHeight) / el.clientWidth)) : 820;
  const box = document.createElement('div');
  box.className = 'page';
  el.querySelector('video')?.pause();
  el.replaceChildren(box);
  if (s.page === 'feed') {
    box.innerHTML =
      '<video muted playsinline loop preload="auto" poster="' +
      p.film +
      '.jpg" src="' +
      p.film +
      '.mp4"></video>' +
      feed(s);
    const v = box.querySelector('video');
    v.muted = true;
    const status = () => {
      s.paused = v.paused;
      box.querySelector('.playicon').innerHTML = icon(
        s.paused ? 'play' : 'pause',
        30,
        s.h - 395,
        16,
        white,
        white,
      );
    };
    v.onpause = v.onplay = () => {
      if (box.isConnected) status();
    };
    v.ontimeupdate = () => {
      if (v.duration)
        box
          .querySelector('.progress rect')
          .setAttribute('width', (316 * v.currentTime) / v.duration);
    };
    if (!s.paused)
      v.play().catch(() => {
        if (box.isConnected) status();
      });
  } else if (s.page === 'detail') {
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
  } else if (s.page === 'gallery') {
    box.innerHTML = gallery(s);
    box.style.touchAction = 'pan-y';
  } else {
    box.innerHTML = collection(s);
    if (s.page === 'search') {
      const input = document.createElement('input');
      input.type = 'search';
      input.placeholder = t('搜索社区或城市', 'Neighborhood or city');
      input.value = s.filter;
      input.style.cssText =
        'position:absolute;top:0;left:18%;width:72%;border:0;background:none;font-size:16px;color:#18372e';
      input.style.top = (90 * box.clientWidth) / 390 + 'px';
      input.style.height = (50 * box.clientWidth) / 390 + 'px';
      input.oninput = () => {
        s.filter = input.value;
        box.querySelector('svg').outerHTML = collection(s);
      };
      box.append(input);
    }
  }
  if (s.page === 'compare' || s.page === 'detail') {
    const isCompare = s.page === 'compare';
    const sticky = document.createElement('div');
    sticky.className = 'top';
    sticky.hidden = true;
    el.append(sticky);
    let active = -1;
    function update() {
      const y = (box.scrollTop * 390) / box.clientWidth;
      sticky.hidden = y < (isCompare ? 200 : 380);
      if (sticky.hidden) return;
      const index = y < 650 ? 0 : y < 890 ? 1 : y < 1090 ? 2 : 3;
      if (index === active) return;
      active = index;
      const back = circle('back', t('返回', 'Back'), 'back', 26, 29);
      if (isCompare) {
        const labels = s.reverse ? [1, 0] : [0, 1];
        sticky.innerHTML = svg(
          labels
            .map((id, i) =>
              hit(
                'open' + id,
                places[id].name,
                14 + 185 * i,
                2,
                172,
                52,
                txt(i ? 368 : 22, 35, places[id].name, 18, ink, 500, i ? 'end' : 'start', serif),
              ),
            )
            .join('') +
            circle('swap', t('交换位置', 'Swap places'), 'swap', 195, 29) +
            rule(57, 0, 390),
          58,
        );
      } else {
        const tabs = t(
          ['周末', '日常', '学校', '费用'],
          ['Weekends', 'Daily life', 'Schools', 'Costs'],
        );
        sticky.innerHTML = svg(
          back +
            mid(195, 35, p.name, 21, ink, 500, serif) +
            tabs
              .map((v, i) =>
                hit(
                  'jump' + i,
                  v,
                  97 * i,
                  54,
                  97,
                  44,
                  mid(i * 97 + 49, 81, v, 14, index === i ? green : gray, index === i ? 600 : 400) +
                    (i === index ? rect(i * 97 + 26, 95, 46, 3, 1, green) : ''),
                ),
              )
              .join('') +
            rule(98, 0, 390),
          99,
        );
      }
    }
    box.onscroll = update;
    box.scrollTop = scroll;
    update();
  } else box.scrollTop = scroll;
}
$('#reset').onclick = () => {
  saved.splice(0, 2, false, true);
  setup();
};
mobile.addEventListener('change', setup);
let resizing;
window.addEventListener('resize', () => {
  if (mobile.matches) {
    clearTimeout(resizing);
    resizing = setTimeout(() => {
      const s = views[0];
      if (!s.el.querySelector('input:focus')) render(s, s.el.querySelector('.page').scrollTop);
    }, 150);
  }
});
setup();
