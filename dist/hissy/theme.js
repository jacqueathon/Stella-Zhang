// This script runs in the head so a saved theme is applied before the first paint.
(() => {
  const key = 'hydrastack.appearance.v1';
  const root = document.documentElement;
  const colour = document.querySelector('meta[name="theme-color"]');
  const initial = colour?.content;
  function apply(value) {
    const hissy = value === 'hissy';
    const changed = hissy !== (root.dataset.hsTheme === 'hissy');
    if (hissy) root.dataset.hsTheme = 'hissy';
    else delete root.dataset.hsTheme;
    if (colour) colour.content = hissy ? '#f6f9ff' : initial;
    document.querySelectorAll('hs-theme').forEach(el => el.sync?.());
    if (changed) document.dispatchEvent(new Event('hs-appearance'));
  }
  function restore() {
    try { apply(localStorage.getItem(key)); } catch { /* Storage may be unavailable. */ }
  }
  restore();
  addEventListener('pageshow', restore);
  addEventListener('storage', e => { if (e.key === key || e.key === null) restore(); });

  const names = {standard: 'Standard Theme', hissy: "Hissy's Theme"};
  class ThemeMenu extends HTMLElement {
    constructor() {
      super();
      const shadow = this.attachShadow({mode:'open'});
      shadow.innerHTML = `
        <style>
          :host{display:inline-block;position:relative;flex:none;z-index:40;vertical-align:middle;text-align:left;font:600 14px/1.3 Arial,sans-serif;letter-spacing:normal;text-transform:none;color:#192d4b}
          :host([fun]){font-family:HSNunito,Arial,sans-serif}
          button{font:inherit;color:inherit;cursor:pointer;background:none;border:none;display:flex;align-items:center;gap:9px;white-space:nowrap}
          button:focus-visible{outline:3px solid #86b9ff;outline-offset:3px}
          .toggle{height:39px;padding:0 12px;background:#fff;border:1px solid #cfd9e8;border-radius:10px}
          .toggle:hover,.toggle[aria-expanded=true]{background:#f0f6ff}
          :host([fun]) .toggle{border-radius:13px;color:#254dc0;border-color:#bad2fb;box-shadow:0 2px #d5e4fc}
          .drop{position:absolute;right:0;top:calc(100% + 8px);width:210px;box-sizing:border-box;padding:6px;background:white;border-radius:15px;border:1px solid #d6e0ec;box-shadow:0 9px 24px #17295125}
          .drop button{border-radius:10px;width:100%;height:46px;padding:0 10px}
          .drop button:hover{background:#f5f7fb}
          .drop [aria-checked=true]{background:#e9f2ff;color:#224cc7}
          .drop [aria-checked=true]::after{content:'✓';margin-left:auto;font-size:16px}
          img{width:26px;height:23px;object-fit:contain} svg{display:block}
          .toggle[aria-expanded=true] .chevron{transform:rotate(180deg)}
          :host([fun]) .toggle{height:38px}
          @media(max-width:1150px){:host(:is([fun],[compact])) .toggle span{display:none}:host(:is([fun],[compact])) .toggle{padding:0 8px;gap:4px}}
          @media(max-width:960px){.toggle span{display:none}.toggle{padding:0 9px;gap:4px}}
        </style>
        <button class="toggle" aria-haspopup="menu" aria-controls="choices" aria-expanded="false">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20c2.1 0 2.7-1.8 1.7-3.2-1.4-2 .1-4.8 2.5-4.8h2.2C25 14 21.5 2 12 2Z"/><g fill="currentColor" stroke="none"><circle cx="6.7" cy="12" r="1.45"/><circle cx="9.5" cy="7.5" r="1.45"/><circle cx="15.3" cy="7.5" r="1.45"/></g></svg>
          <span></span><svg class="chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
        </button>
        <div id="choices" class="drop" role="menu" aria-label="Website theme" hidden>
          <button role="menuitemradio" data-id="standard" tabindex="-1"><img src="/logo.svg" alt="">Standard Theme</button>
          <button role="menuitemradio" data-id="hissy" tabindex="-1"><img src="/hissy/logo.svg" alt="">Hissy's Theme</button>
        </div>`;
      this.toggle = shadow.querySelector('.toggle');
      this.drop = shadow.querySelector('.drop');
      this.items = [...this.drop.querySelectorAll('button')];
      this.toggle.onclick = () => this.drop.hidden ? this.open() : this.close(true);
      for (const item of this.items) item.onclick = () => {
        apply(item.dataset.id);
        try { localStorage.setItem(key, item.dataset.id); } catch { /* Current document still switches. */ }
        this.close(true);
      };
      shadow.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !this.drop.hidden) {
          e.preventDefault(); e.stopPropagation(); this.close(true);
        } else if (['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
          e.preventDefault(); e.stopPropagation();
          if (this.drop.hidden) this.open();
          else this.items[e.key === 'Home' ? 0 : e.key === 'End' ? 1 : 1-this.items.indexOf(shadow.activeElement)]?.focus();
        }
      });
      this.outside = e => { if (!e.composedPath().includes(this)) this.close(false); };
    }
    connectedCallback() {
      this.sync();
      document.addEventListener('pointerdown', this.outside, true);
      document.addEventListener('focusin', this.outside, true);
    }
    disconnectedCallback() {
      document.removeEventListener('pointerdown', this.outside, true);
      document.removeEventListener('focusin', this.outside, true);
    }
    sync() {
      const mode = root.dataset.hsTheme || 'standard';
      this.toggleAttribute('fun', mode === 'hissy');
      this.toggleAttribute('compact', !!this.closest('.atlas-mast,hs-guest'));
      this.toggle.querySelector('span').textContent = names[mode];
      this.toggle.setAttribute('aria-label', 'Choose theme, '+names[mode]);
      this.toggle.title = names[mode];
      for (const item of this.items) {
        item.setAttribute('aria-label', names[item.dataset.id]);
        item.setAttribute('aria-checked', String(item.dataset.id === mode));
      }
    }
    open() {
      this.closest('header')?.querySelector('.customer-menu[open]')?.removeAttribute('open');
      this.drop.hidden = false;
      this.drop.style.right = '0';
      const {left,right} = this.drop.getBoundingClientRect();
      this.drop.style.right = Math.max(right-document.documentElement.clientWidth+8,Math.min(0,left-8))+'px';
      this.toggle.setAttribute('aria-expanded','true');
      this.drop.querySelector('[aria-checked=true]').focus({preventScroll:true});
    }
    close(focus) {
      this.drop.hidden = true;
      this.toggle.setAttribute('aria-expanded','false');
      if (focus) this.toggle.focus({preventScroll:true});
    }
  }
  customElements.define('hs-theme', ThemeMenu);
  // Decorative only. Keep the forecast data and forecast controls intact.
  customElements.define('hs-outlook', class extends HTMLElement {
    connectedCallback() {
      const poses = ['Maybe','Next-Week','Email','Loading','Ghosted'];
      const pose = poses[Math.floor(Math.random()*poses.length)];
      this.style.backgroundImage = 'url(/hissy/Hissy-Orb-'+pose+'.svg)';
    }
  });
})();
