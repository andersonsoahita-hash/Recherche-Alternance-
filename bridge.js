/* Relie la page au serveur Apps Script. L'adresse est publique ; la clé reste dans ce navigateur et ne va jamais dans le dépôt. */
(() => {
  const STORE = 'alternance.serveur';
  const SERVEUR = 'https://script.google.com/macros/s/AKfycbwAgPoLHO0KC0gKuUifSvLfB_n0L8rksNsBy6Svigu5F9r5MuLz4po3u5qfNj1wx2I/exec';
  let conf = null;
  try { conf = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}
  if (!conf || !conf.cle) conf = null;

  async function call(action, input) {
    let r;
    try {
      const res = await fetch(SERVEUR, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ cle: conf.cle, action, input }), referrerPolicy: 'no-referrer' });
      r = await res.json();
    } catch (e) { throw { code: 'reseau' }; }
    if (!r.ok) throw { code: r.code };
    return r.payload;
  }
  const ask = async prompt => ({ text: (await call('sample', { prompt })).text });
  const sample = async (prompt, o) => { const r = await ask(prompt); if (o && o.onText) o.onText(r); return r; };
  sample.json = async prompt => {
    const t = (await ask(prompt)).text, a = t.indexOf('{'), b = t.lastIndexOf('}');
    return JSON.parse(t.slice(a, b + 1));
  };
  const mcp = { callTool: async (server, tool, input) => ({ payload: await call(tool, input) }) };
  const downloads = { save: async ({ filename, data }) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data); a.download = filename; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } };

  window.claude = { use: async name => {
    if (name === 'downloads') return downloads;
    if (!conf) return null;
    if (name === 'mcp') return mcp;
    if (name === 'sample') { try { return (await call('ping')).claude ? sample : null; } catch (e) { return null; } }
    return null;
  } };

  window.Serveur = {
    ok: () => !!conf,
    forget() { try { localStorage.removeItem(STORE); } catch (e) {} location.reload(); },
    card(h) {
      const cle = h('input', { id: 's-cle', type: 'password', autocomplete: 'off' });
      const msg = h('p', { class: 'note bad', role: 'alert', hidden: true });
      const save = () => {
        const c = { cle: cle.value.trim() };
        const bad = c.cle.length < 32 ? 'La clé est incomplète.' : '';
        if (!bad) { try { localStorage.setItem(STORE, JSON.stringify(c)); location.reload(); return; } catch (e) { msg.textContent = 'Ce navigateur refuse d’enregistrer la connexion.'; } } else msg.textContent = bad;
        msg.hidden = false;
      };
      return [h('h1', {}, 'Connecter mon Google Sheet'), h('section', { class: 'card' },
        h('label', {}, 'Clé', cle), msg,
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'b p', onclick: save }, 'Connecter')),
        h('p', { class: 'mut' }, 'À faire une fois par appareil. N’utilise pas un ordinateur partagé.'))];
    }
  };
})();
