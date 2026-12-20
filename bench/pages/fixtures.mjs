const HEAVY_DOM_CARDS = Array.from({ length: 3000 }, (_, index) => {
  return `<article class="card" data-i="${index}"><div class="badge"><svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="hsl(${index % 360},70%,55%)"/></svg><span>#${index}</span></div><h3>Item Title Number ${index}</h3><p>Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore ${index * 7}.</p><div class="tags"><span>tag-${index % 12}</span><span>cat-${index % 5}</span></div></article>`
}).join('')

const HEAVY_DOM_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>L2 Heavy DOM</title><style>
  :root{--bg:#f5f7fa;--fg:#1a1d23;--accent:#2563eb}
  *{box-sizing:border-box} body{margin:0;padding:16px;background:var(--bg);color:var(--fg);font-family:system-ui,sans-serif}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
  .card{background:#fff;border-radius:10px;padding:12px;box-shadow:0 2px 6px rgba(0,0,0,.08);display:flex;flex-direction:column;gap:6px;border:1px solid #e5e7eb}
  .badge{display:flex;align-items:center;gap:6px;font-weight:600;font-size:12px}
  .card h3{margin:0;font-size:14px;color:var(--accent)} .card p{margin:0;font-size:12px;line-height:1.4;color:#4b5563}
  .tags{display:flex;gap:6px} .tags span{font-size:11px;padding:2px 6px;border-radius:999px;background:#eef2ff;color:#3730a3}
</style></head><body><h1>Heavy DOM (3,000 cards)</h1><main class="grid">${HEAVY_DOM_CARDS}</main></body></html>`

const BIG_DATA = JSON.stringify(
  Array.from({ length: 1500 }, (_, index) => {
    return {
      id: index,
      name: `Component_${index}`,
      score: ((index * 7919) % 10000) / 100,
      category: `Group_${index % 15}`,
      active: index % 3 !== 0,
      desc: `Hydrated reactive record number ${index} with deterministic metadata payload for parser and V8.`
    }
  })
)

const PADDING_FUNCTIONS = Array.from({ length: 400 }, (_, index) => {
  return `function helper_${index}(x){return ((x*${(index % 97) + 3}) ^ ${(index * 131) % 65535}) >>> 0;}`
}).join('\n')

const HEAVY_JS_BUNDLE = `${PADDING_FUNCTIONS}
window.__SPA_DATA = ${BIG_DATA};
(function hydrate() {
  const raw = JSON.stringify(window.__SPA_DATA);
  const parsed = JSON.parse(raw);
  parsed.sort((a, b) => b.score - a.score);
  let checksum = 0;
  for (let i = 0; i < parsed.length; i++) checksum ^= helper_0(parsed[i].id) + helper_17(i);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i];
    const row = document.createElement('div');
    row.className = 'row';
    row.dataset.id = String(item.id);
    row.innerHTML = '<b>' + item.name + '</b><span>' + item.category + '</span><em>' + item.score.toFixed(2) + '</em><small>' + item.desc + '</small>';
    row.addEventListener('click', () => row.classList.toggle('sel'));
    frag.appendChild(row);
  }
  const root = document.getElementById('app');
  root.appendChild(frag);
  root.dataset.checksum = String(checksum);
})();`

const HEAVY_JS_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>L3 Heavy JS</title><style>
  body{font-family:system-ui;margin:16px} .row{display:grid;grid-template-columns:160px 100px 70px 1fr;gap:8px;padding:4px 8px;border-bottom:1px solid #eee;font-size:12px}
</style></head><body><h1>Heavy JS Hydration (1,500 components)</h1><div id="app"></div><script src="/assets/spa.js"></script></body></html>`

const MULTI_RES_CSS = Array.from({ length: 8 }, (_, index) => {
  return `<link rel="stylesheet" href="/assets/style_${index}.css">`
}).join('')

const MULTI_RES_JS = Array.from({ length: 8 }, (_, index) => {
  return `<script defer src="/assets/mod_${index}.js"></script>`
}).join('')

const MULTI_RES_IMAGES = Array.from({ length: 8 }, (_, index) => {
  return `<img src="/assets/icon_${index}.svg" width="48" height="48" alt="i${index}">`
}).join('')

const MULTI_RES_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>L4 Multi-Resource</title>${MULTI_RES_CSS}${MULTI_RES_JS}</head><body><h1>Multi-Resource (24 subresources)</h1><div class="icons">${MULTI_RES_IMAGES}</div><div id="out"></div></body></html>`

const COMPUTE_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Compute &amp; Render Bench</title><style>
  body{margin:0;padding:12px;font-family:system-ui;background:#111;color:#eee}
  #dom-host{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;max-height:260px;overflow:hidden}
  .r{padding:3px 6px;border-radius:4px;background:#222;font-size:11px;display:flex;justify-content:space-between}
  .r.hi{background:#1e3a8a;color:#fff}
  #stage{position:relative;width:640px;height:260px;overflow:hidden;background:#000;margin-top:8px}
  .box{position:absolute;width:24px;height:24px;border-radius:6px;will-change:transform}
  canvas{display:block;margin-top:8px;background:#000}
</style></head><body>
  <div id="dom-host"></div>
  <div id="stage"></div>
  <canvas id="cv" width="800" height="360"></canvas>
<script>
window.runJsCompute = function() {
  let t0 = performance.now();
  const N = 4000000;
  const sieve = new Uint8Array(N + 1);
  let primes = 0;
  for (let i = 2; i <= N; i++) {
    if (!sieve[i]) {
      primes++;
      for (let j = i * i; j <= N; j += i) sieve[j] = 1;
    }
  }
  const sieveMs = performance.now() - t0;
  t0 = performance.now();
  const arr = [];
  for (let i = 0; i < 12000; i++) {
    arr.push({ id: i, slug: "item-record-" + i, score: (i * 17.3) % 1000, tags: ["alpha", "beta", "g" + (i % 20)], meta: { active: i % 2 === 0, hash: (i * 2654435761) >>> 0 } });
  }
  const serialized = JSON.stringify(arr);
  const parsed = JSON.parse(serialized);
  const jsonMs = performance.now() - t0;
  t0 = performance.now();
  const M = 256;
  const A = new Float64Array(M * M);
  const B = new Float64Array(M * M);
  const C = new Float64Array(M * M);
  for (let i = 0; i < M * M; i++) { A[i] = (i % 97) * 0.01; B[i] = ((i * 7) % 89) * 0.01; }
  for (let i = 0; i < M; i++) {
    const iM = i * M;
    for (let k = 0; k < M; k++) {
      const aik = A[iM + k];
      const kM = k * M;
      for (let j = 0; j < M; j++) C[iM + j] += aik * B[kM + j];
    }
  }
  const matmulMs = performance.now() - t0;
  t0 = performance.now();
  const text = "user_1234@example.org visited https://sub.domain.dev/path/to/item?id=98765&ref=abc ".repeat(8000);
  const re = /https?:\\/\\/([a-z0-9.-]+)(\\/[^\\s?]+)\\?id=(\\d+)/g;
  let match;
  let matches = 0;
  while ((match = re.exec(text)) !== null) matches += match[3].length;
  const regexMs = performance.now() - t0;
  return {
    sieveMs: +sieveMs.toFixed(2),
    jsonMs: +jsonMs.toFixed(2),
    matmulMs: +matmulMs.toFixed(2),
    regexMs: +regexMs.toFixed(2),
    totalMs: +(sieveMs + jsonMs + matmulMs + regexMs).toFixed(2),
    check: primes + parsed.length + Math.round(C[0]) + matches
  };
};

window.runDomLayout = function() {
  const host = document.getElementById("dom-host");
  const t0 = performance.now();
  host.textContent = "";
  const frag = document.createDocumentFragment();
  const rows = [];
  for (let i = 0; i < 2000; i++) {
    const row = document.createElement("div");
    row.className = "r";
    row.dataset.v = String((i * 7919) % 2000);
    row.innerHTML = "<span>Row " + i + "</span><b>" + row.dataset.v + "</b>";
    rows.push(row);
    frag.appendChild(row);
  }
  host.appendChild(frag);
  let sumHeight = host.offsetHeight;
  for (let round = 0; round < 4; round++) {
    rows.sort((left, right) => (round % 2 === 0 ? 1 : -1) * (Number(left.dataset.v) - Number(right.dataset.v)));
    const reorder = document.createDocumentFragment();
    for (let i = 0; i < rows.length; i++) {
      rows[i].classList.toggle("hi", (i + round) % 3 === 0);
      reorder.appendChild(rows[i]);
    }
    host.appendChild(reorder);
    sumHeight += host.offsetHeight + rows[0].getBoundingClientRect().width;
  }
  const totalMs = performance.now() - t0;
  host.textContent = "";
  return { totalMs: +totalMs.toFixed(2), sumH: Math.round(sumHeight) };
};

window.runCanvasCompositor = async function() {
  const stage = document.getElementById("stage");
  stage.textContent = "";
  const boxes = [];
  for (let i = 0; i < 250; i++) {
    const box = document.createElement("div");
    box.className = "box";
    box.style.background = "hsl(" + ((i * 11) % 360) + ",75%,55%)";
    stage.appendChild(box);
    boxes.push(box);
  }
  const canvas = document.getElementById("cv");
  const ctx = canvas.getContext("2d");
  const N = 120;
  const deltas = [];
  let previous = performance.now();
  const startedAt = previous;
  for (let frame = 0; frame < N; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const now = performance.now();
    if (frame > 0) deltas.push(now - previous);
    previous = now;
    for (let i = 0; i < boxes.length; i++) {
      const x = (i * 29 + frame * 5) % 610;
      const y = (i * 17 + frame * 3) % 230;
      boxes[i].style.transform = "translate3d(" + x + "px," + y + "px,0) rotate(" + ((frame * 4 + i) % 360) + "deg)";
    }
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.fillRect(0, 0, 800, 360);
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = "hsl(" + ((i * 3 + frame * 2) % 360) + ",80%,55%)";
      ctx.fillRect((i * 37 + frame * 7) % 790, (i * 23 + frame * 5) % 350, 10, 10);
    }
  }
  const elapsed = performance.now() - startedAt;
  stage.textContent = "";
  deltas.sort((left, right) => left - right);
  const p50 = deltas[Math.floor(deltas.length * 0.5)];
  const p95 = deltas[Math.floor(deltas.length * 0.95)];
  const dropped = deltas.filter((delta) => delta > 20).length;
  return {
    fps: +((deltas.length * 1000) / elapsed).toFixed(2),
    p50FrameMs: +p50.toFixed(2),
    p95FrameMs: +p95.toFixed(2),
    maxFrameMs: +deltas[deltas.length - 1].toFixed(2),
    droppedFrames: dropped
  };
};
</script></body></html>`

const MEMORY_CARDS = Array.from({ length: 2000 }, (_, index) => {
  return `<div class="c"><h4>Card ${index}</h4><p>Deterministic memory benchmark content block #${index} with unique text payload ${index * 37}.</p></div>`
}).join('')

export function minimalHtml() {
  return `<!doctype html><html><head><meta charset="utf-8"><title>L1 Minimal</title><style>body{font-family:system-ui;margin:2rem;background:#fff;color:#111}</style></head><body><h1>Minimal Page</h1><p>Baseline navigation and paint test.</p></body></html>`
}

export function heavyDomHtml() {
  return HEAVY_DOM_HTML
}

export function heavyJsHtml() {
  return HEAVY_JS_HTML
}

export function heavyJsBundle() {
  return HEAVY_JS_BUNDLE
}

export function multiResourceHtml() {
  return MULTI_RES_HTML
}

export function styleAsset(index) {
  return `.c${index}{color:hsl(${Number(index) * 40},60%,40%);padding:${index}px;border-radius:4px}`.repeat(200)
}

export function moduleAsset(index) {
  const code = `(function(){const el=document.getElementById('out');if(el){const p=document.createElement('p');p.className='c${index}';p.textContent='Module ${index} loaded';el.appendChild(p);}})();`
  return code + '/* pad */\n'.repeat(400)
}

export function iconAsset(index) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" rx="8" fill="hsl(${Number(index) * 45},70%,55%)"/><text x="24" y="30" text-anchor="middle" fill="#fff" font-size="18">${index}</text></svg>`
}

export function computeHtml() {
  return COMPUTE_HTML
}

export function memoryHtml(number) {
  return `<!doctype html><html><head><title>Heavy ${number}</title><style>body{font-family:system-ui}.g{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.c{padding:8px;border:1px solid #ccc;border-radius:6px}</style></head><body><h1>Tab ${number}</h1><div class="g">${MEMORY_CARDS}</div><script>
  window.__buf = new Array(20000).fill(0).map((_, i) => ({ id: i, tab: ${number}, s: "payload-" + i + "-tab-${number}" }));
</script></body></html>`
}

export function readyHtml(id) {
  return `<!doctype html><html><head><title>Ready ${id}</title><style>body{font-family:system-ui;padding:24px}</style></head><body><h1>Ready ${id}</h1><p>Benchmark probe page</p><script>
      fetch('/beacon?token=dcl_${id}', { keepalive: true });
      window.addEventListener('load', () => {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          fetch('/beacon?token=paint_${id}', { keepalive: true });
        }));
      });
    </script></body></html>`
}

export function blankHtml() {
  return '<!doctype html><html><body></body></html>'
}
