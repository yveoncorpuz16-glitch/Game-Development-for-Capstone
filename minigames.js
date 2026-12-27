/* Generic quiz mini-game engines. Renders into a modal and reports every answer attempt. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /*
   * run(item, opts)
   *   opts: { title, skill, onAttempt(ok), onSuccess(), onClose(), fake (bool: impostor practice, shows a hint) }
   * Returns a function that closes the mini-game.
   */
  function run(item, opts) {
    const modal = $('#modal'), box = $('#modalBox');
    box.innerHTML = '';
    modal.classList.remove('hidden');
    let closed = false;

    const head = el('div', 'mg-head');
    head.appendChild(el('div', 'mg-title', opts.title));
    const skill = el('div', 'mg-skill', opts.skill); head.appendChild(skill);
    const x = el('button', 'mg-x', '✕'); x.title = 'Close (Esc)'; x.onclick = () => close(false); head.appendChild(x);
    box.appendChild(head);
    const body = el('div', 'mg-body'); box.appendChild(body);
    const fb = el('div', 'mg-fb'); box.appendChild(fb);

    function close(success) {
      if (closed) return; closed = true;
      modal.classList.add('hidden'); document.removeEventListener('keydown', onKey);
      if (success) opts.onSuccess && opts.onSuccess(); else opts.onClose && opts.onClose();
    }
    function onKey(e) { if (e.key === 'Escape') close(false); }
    document.addEventListener('keydown', onKey);

    function feedback(ok, why, extra) {
      fb.className = 'mg-fb ' + (ok ? 'ok' : 'bad');
      fb.innerHTML = '';
      fb.appendChild(el('b', '', ok ? '✔ Correct! ' : '✘ Not quite. '));
      fb.appendChild(document.createTextNode(why || ''));
      if (extra) fb.appendChild(extra);
    }
    function actionBtn(label, fn) { const b = el('button', 'mg-btn primary', label); b.onclick = fn; return b; }
    function finishOk(why) {
      const wrap = el('div', 'mg-actions');
      wrap.appendChild(actionBtn('Done ✓', () => close(true)));
      feedback(true, why, wrap);
    }
    function report(ok) { opts.onAttempt && opts.onAttempt(ok); }

    // ----- engines -----
    function choice() {
      body.appendChild(el('div', 'mg-q', item.q));
      const list = el('div', 'mg-opts'); body.appendChild(list);
      const order = shuffle(item.options.map((t, i) => ({ t, i })));
      order.forEach(o => {
        const b = el('button', 'mg-opt', o.t);
        b.onclick = () => {
          const ok = o.i === item.answer; report(ok);
          if (ok) { list.querySelectorAll('button').forEach(x => x.disabled = true); b.classList.add('right'); finishOk(item.why); }
          else { b.classList.add('wrong'); b.disabled = true; feedback(false, item.why); }
        };
        list.appendChild(b);
      });
    }
    function multi() {
      body.appendChild(el('div', 'mg-q', item.q));
      const list = el('div', 'mg-opts'); body.appendChild(list);
      const order = shuffle(item.options.map((t, i) => ({ t, i })));
      const sel = new Set();
      order.forEach(o => {
        const b = el('button', 'mg-opt toggle', o.t);
        b.onclick = () => { if (sel.has(o.i)) { sel.delete(o.i); b.classList.remove('sel'); } else { sel.add(o.i); b.classList.add('sel'); } };
        list.appendChild(b);
      });
      const sub = actionBtn('Submit', () => {
        const ans = new Set(item.answers);
        const ok = sel.size === ans.size && [...sel].every(i => ans.has(i)); report(ok);
        if (ok) { list.querySelectorAll('button').forEach(x => x.disabled = true); sub.disabled = true; finishOk(item.why); }
        else feedback(false, item.why + ' Adjust your selection and try again.');
      });
      body.appendChild(sub);
    }
    function order() {
      body.appendChild(el('div', 'mg-q', item.q));
      body.appendChild(el('div', 'mg-hint', 'Click the steps in the correct order.'));
      const prog = el('ol', 'mg-steps'); body.appendChild(prog);
      const list = el('div', 'mg-opts'); body.appendChild(list);
      let next = 0;
      shuffle(item.steps.map((t, i) => ({ t, i }))).forEach(o => {
        const b = el('button', 'mg-opt', o.t);
        b.onclick = () => {
          if (o.i === next) {
            report(true); b.disabled = true; b.classList.add('right'); prog.appendChild(el('li', '', o.t)); next++;
            if (next === item.steps.length) finishOk(item.why);
          } else {
            report(false); b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 450);
            feedback(false, 'That step does not come next. ' + item.why);
          }
        };
        list.appendChild(b);
      });
    }
    function classify() {
      body.appendChild(el('div', 'mg-q', item.q));
      const card = el('div', 'mg-card'); body.appendChild(card);
      const btns = el('div', 'mg-bucket-row'); body.appendChild(btns);
      const counter = el('div', 'mg-hint'); body.appendChild(counter);
      const items = shuffle(item.items); let idx = 0;
      function show() {
        card.textContent = items[idx].t; counter.textContent = `Item ${idx + 1} of ${items.length}`;
        btns.innerHTML = '';
        item.buckets.forEach((name, bi) => {
          const b = el('button', 'mg-btn bucket b' + bi, name);
          b.onclick = () => {
            const it = items[idx], ok = it.b === bi; report(ok);
            if (!ok) { feedback(false, it.why); return; }
            idx++;
            if (idx >= items.length) { btns.innerHTML = ''; card.textContent = '✔ All sorted!'; finishOk(it.why); }
            else { fb.className = 'mg-fb ok'; fb.textContent = '✔ ' + it.why; show(); }
          };
          btns.appendChild(b);
        });
      }
      show();
    }
    function match() {
      body.appendChild(el('div', 'mg-q', item.q));
      body.appendChild(el('div', 'mg-hint', 'Click an item on the left, then its match on the right.'));
      const cols = el('div', 'mg-cols'); body.appendChild(cols);
      const L = el('div', 'mg-col'), R = el('div', 'mg-col'); cols.appendChild(L); cols.appendChild(R);
      let picked = null, matched = 0;
      shuffle(item.pairs.map((p, i) => ({ t: p[0], i }))).forEach(o => {
        const b = el('button', 'mg-opt', o.t); b.dataset.i = o.i;
        b.onclick = () => { if (b.disabled) return; L.querySelectorAll('button').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); picked = { i: o.i, b }; };
        L.appendChild(b);
      });
      shuffle(item.pairs.map((p, i) => ({ t: p[1], i }))).forEach(o => {
        const b = el('button', 'mg-opt', o.t);
        b.onclick = () => {
          if (b.disabled) return;
          if (!picked) { feedback(false, 'Pick an item on the left first.'); return; }
          const ok = picked.i === o.i; report(ok);
          if (ok) { picked.b.disabled = true; picked.b.classList.remove('sel'); picked.b.classList.add('right'); b.disabled = true; b.classList.add('right'); picked = null; matched++; if (matched === item.pairs.length) finishOk(item.why); else { fb.className = 'mg-fb ok'; fb.textContent = '✔ Match!'; } }
          else { b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 450); feedback(false, 'Those do not go together. ' + item.why); }
        };
        R.appendChild(b);
      });
    }

    ({ choice, multi, order, classify, match })[item.type]();
    if (opts.fake) fb.textContent = '';
    return () => close(false);
  }

  window.MINIGAMES = { run };
})();
