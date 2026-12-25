/**
 * The owner's review of photos, ten communities a page (phase1261). PURE —
 * `scripts/admin/photo-review.ts` reads the boards and acts on his answer.
 *
 * Owner 2026-12-25, after marking two of 215 pictures on one page where the
 * boards had asked him for 77 passes: 「以后都用这种方式 我只review 照片 每次review
 * 10个社区的照片在一个页面里」, and of what follows his look: 「然后好了就自动渲染
 * 上线」. So a page shows, for ten communities, the pictures of each waiting
 * board that he has not seen; he taps the ones that will not do and sends one
 * line back; a board with nothing marked is passed for him, a board with a
 * mark is sent back as /review sends it, and what comes back shows only its
 * new pictures on a later page.
 *
 * The page's words are Chinese: it is his own page, like every page under
 * /demos, not product UI.
 */

/** Communities a page holds. */
export const PAGE_FILMS = 10;

export interface PageShot {
  /** 1-based shot number on the board. */
  position: number;
  photoId: string;
  /** The place the film's label names. */
  label: string;
  /** The line it plays under. */
  line: string;
  url: string;
}

export interface PageFilm {
  slug: string;
  name: string;
  city: string;
  board: string;
  /** The board's shots in film order, as they stood when the page was made. */
  photoIds: string[];
  /** Pictures of the film on show, or null where there is none yet. */
  was: number | null;
  /** The shots he has not seen. */
  shown: PageShot[];
}

export interface PhotoPage {
  /** `photo-review-007`: the folder under /demos, and what his line names. */
  name: string;
  films: PageFilm[];
}

/** The shots of a board he has not seen, by position from 1. */
export const unseenShots = (photoIds: readonly string[], seen: ReadonlySet<string>): number[] =>
  photoIds.flatMap((id, i) => (seen.has(id) ? [] : [i + 1]));

/** What a mark on the page is on a board (`board-view.ts`, his two kinds). */
export const MARK_REASON = {
  bad: 'Other: the photo',
  off: 'Other: not for this film',
} as const;

const HEAD = '照片审核';

/** The line the page gives him to send back. */
export function writeLine(page: string, bad: readonly string[], off: readonly string[]): string {
  const parts = [
    bad.length ? `不行: ${bad.join(', ')}` : '',
    off.length ? `不在这部: ${off.join(', ')}` : '',
  ].filter(Boolean);
  return `${HEAD} ${page} | ${parts.length ? parts.join(' | ') : '全部可以'}`;
}

/** His line read back, or null when it is not one. */
export function readLine(line: string): { page: string; bad: string[]; off: string[] } | null {
  const [head, ...rest] = line.split('|').map((part) => part.trim());
  const page = head?.startsWith(HEAD) ? head.slice(HEAD.length).trim() : '';
  if (!/^photo-review-\d+$/.test(page) || rest.length === 0) return null;
  const keys = (name: string) =>
    rest
      .filter((part) => part.startsWith(`${name}:`))
      .flatMap((part) => part.slice(name.length + 1).split(','))
      .map((key) => key.trim())
      .filter(Boolean);
  const bad = keys('不行');
  const off = keys('不在这部');
  if (bad.length + off.length === 0 && !rest.includes('全部可以')) return null;
  return { page, bad, off };
}

export const keyOf = (slug: string, position: number): string => `${slug}#${position}`;

/**
 * His marks, board by board: every film of the page, with the shots to send
 * back (none: the board is passed). `unknown` are keys the page never showed.
 */
export function marksOf(
  page: PhotoPage,
  answer: { bad: readonly string[]; off: readonly string[] },
): {
  films: Array<{
    film: PageFilm;
    marks: Array<{ position: number; reason: string }>;
  }>;
  unknown: string[];
} {
  const shown = new Set(
    page.films.flatMap((film) => film.shown.map((s) => keyOf(film.slug, s.position))),
  );
  const reasonOf = new Map<string, string>([
    ...answer.off.map((key) => [key, MARK_REASON.off] as const),
    ...answer.bad.map((key) => [key, MARK_REASON.bad] as const),
  ]);
  return {
    films: page.films.map((film) => ({
      film,
      marks: film.shown.flatMap((s) => {
        const reason = reasonOf.get(keyOf(film.slug, s.position));
        return reason ? [{ position: s.position, reason }] : [];
      }),
    })),
    unknown: [...reasonOf.keys()].filter((key) => !shown.has(key)),
  };
}

const esc = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The page itself. */
export function pageHtml(page: PhotoPage): string {
  const total = page.films.reduce((n, film) => n + film.shown.length, 0);
  const sections = page.films
    .map((film) => {
      const figures = film.shown
        .map(
          (s) =>
            `<figure data-key="${esc(keyOf(film.slug, s.position))}" data-s="0"><img loading="lazy" src="${esc(s.url)}" alt=""><span class="state"></span><figcaption><b>${esc(s.label)}</b> · 第 ${s.position} 张<br><i>${esc(s.line.slice(0, 110))}</i></figcaption></figure>`,
        )
        .join('');
      const what =
        film.was === null
          ? `新片 · ${film.photoIds.length} 张`
          : `已上线 ${film.was} 张 → ${film.photoIds.length} 张`;
      return `<section><h2>${esc(film.name)} <small>${esc(film.city)} · ${what} · 这里看 ${film.shown.length} 张</small></h2><div class="grid">${figures}</div></section>`;
    })
    .join('\n');
  return `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>照片审核 ${esc(page.name)}</title>
<style>
:root{--ink:#16211c;--soft:#5d6b64;--line:#dfe5e1;--green:#0E4534;--bg:#f6f7f5;--red:#c62828;--amber:#b26a00}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 -apple-system,"PingFang SC","Helvetica Neue",sans-serif}
main{max-width:1200px;margin:0 auto;padding:18px 12px 190px}
h1{font-size:24px;line-height:1.25;margin:6px 0 10px}h2{font-size:18px;margin:0 0 10px}small{font-weight:400;color:var(--soft);font-size:13px}
section{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 12px;margin:14px 0}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:10px}
figure{margin:0;position:relative;border-radius:9px;overflow:hidden;background:#eef1ee;border:3px solid transparent;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none}
figure[data-s="1"]{border-color:var(--red)}figure[data-s="2"]{border-color:var(--amber)}
figure[data-s="1"] img,figure[data-s="2"] img{opacity:.45}
img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover}
figcaption{font-size:12px;line-height:1.35;padding:6px 7px;color:var(--soft)}figcaption b{color:var(--ink)}figcaption i{font-style:normal;font-family:Georgia,serif}
.state{position:absolute;top:8px;left:8px;font-size:13px;font-weight:700;color:#fff;padding:2px 9px;border-radius:11px;display:none}
figure[data-s="1"] .state{display:block;background:var(--red)}figure[data-s="2"] .state{display:block;background:var(--amber)}
.key{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:14px;margin:8px 0}.key span::before{content:"";display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px;background:var(--c)}
#bar{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid var(--line);padding:10px 12px calc(10px + env(safe-area-inset-bottom));box-shadow:0 -4px 16px rgba(0,0,0,.08)}
#bar div{max-width:1200px;margin:0 auto;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
#count{font-size:14px;flex:1 1 180px}button{font:inherit;font-weight:600;background:var(--green);color:#fff;border:0;border-radius:9px;padding:10px 16px}
textarea{width:100%;max-width:1200px;display:block;margin:8px auto 0;font:13px/1.4 ui-monospace,Menlo,monospace;border:1px solid var(--line);border-radius:8px;padding:8px;height:58px;resize:none}
</style></head><body><main>
<h1>照片审核：${page.films.length} 个小区，${total} 张照片</h1>
<p>只看照片：好的不用管，不好的点一下。每张下面的小字是它配的那句旁白。</p>
<div class="key"><span style="--c:var(--red)">点一下 = 照片本身不行（哪儿都不用）</span><span style="--c:var(--amber)">点两下 = 照片可以，但不该在这部片</span><span style="--c:#cfd6d1">点三下 = 取消</span></div>
<p>看完点最下面的「复制结果」，把那行字发给我。没标的小区直接渲染上线；标了的换掉那几张，换上来的新照片下一页再给你看。</p>
${sections}
</main>
<div id="bar"><div><span id="count"></span><button id="copy" type="button">复制结果</button></div><textarea id="out" readonly></textarea></div>
<script>
const figs=[...document.querySelectorAll("figure")],K=${JSON.stringify(page.name)};
let saved={};try{saved=JSON.parse(localStorage.getItem(K)||"{}")}catch(e){}
function render(){const bad=[],off=[];for(const f of figs){const s=f.dataset.s;f.querySelector(".state").textContent=s==="1"?"不行":s==="2"?"不在这部":"";if(s==="1")bad.push(f.dataset.key);if(s==="2")off.push(f.dataset.key)}
 document.getElementById("count").textContent="共 "+figs.length+" 张 · 不行 "+bad.length+" · 不该在这部 "+off.length;
 document.getElementById("out").value=${JSON.stringify(`${HEAD} ${page.name} | `)}+((bad.length||off.length)?[bad.length?"不行: "+bad.join(", "):"",off.length?"不在这部: "+off.join(", "):""].filter(Boolean).join(" | "):"全部可以");
 try{const o={};for(const f of figs)if(f.dataset.s!=="0")o[f.dataset.key]=f.dataset.s;localStorage.setItem(K,JSON.stringify(o))}catch(e){}}
for(const f of figs){if(saved[f.dataset.key])f.dataset.s=saved[f.dataset.key];f.onclick=()=>{f.dataset.s=String((Number(f.dataset.s)+1)%3);render()}}
document.getElementById("copy").onclick=async()=>{const t=document.getElementById("out");t.select();try{await navigator.clipboard.writeText(t.value)}catch(e){document.execCommand("copy")}document.getElementById("copy").textContent="已复制，发给我"};
render();
</script></body></html>
`;
}
