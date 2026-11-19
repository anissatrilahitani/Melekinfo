import { track } from './analytics';
import { isSaved, recordProgress, toggleSaved } from './library';
import { tc } from './i18n';

/** Interaksi pembaca di halaman artikel: ukuran huruf, dengarkan, simpan, posisi baca, lightbox. */

const tools = document.querySelector<HTMLElement>('.article-tools');
const content = document.querySelector<HTMLElement>('.prose-article');
const meta = tools ? JSON.parse(tools.dataset.article ?? '{}') : null;

// ---------------------------------------------------------------------------
// Ukuran huruf (4 tingkat, diingat di browser). Nilai awal diterapkan di <head> agar tidak berkedip.
// ---------------------------------------------------------------------------
const SCALES = [0.9, 1, 1.15, 1.3];
function currentScale() {
  const v = Number(getComputedStyle(document.documentElement).getPropertyValue('--reader-scale')) || 1;
  return Math.max(0, SCALES.findIndex((s) => Math.abs(s - v) < 0.01));
}
tools?.querySelectorAll<HTMLButtonElement>('[data-font]').forEach((btn) =>
  btn.addEventListener('click', () => {
    const next = SCALES[Math.min(SCALES.length - 1, Math.max(0, currentScale() + Number(btn.dataset.font)))];
    document.documentElement.style.setProperty('--reader-scale', String(next));
    track('font_size_change', { font_scale: next });
    try {
      localStorage.setItem('melek:font', String(next));
    } catch {}
  }),
);

// ---------------------------------------------------------------------------
// Dengarkan artikel (Web Speech API bawaan browser, tanpa layanan berbayar)
// ---------------------------------------------------------------------------
const listenBtn = tools?.querySelector<HTMLButtonElement>('[data-listen]');
if (listenBtn && 'speechSynthesis' in window && content) {
  listenBtn.classList.remove('hidden');
  const label = listenBtn.querySelector('[data-label]')!;
  const [playIcon, stopIcon] = ['play', 'stop'].map((n) => listenBtn.querySelector(`[data-icon="${n}"]`)!);
  let speaking = false;

  const setState = (on: boolean) => {
    speaking = on;
    listenBtn.setAttribute('aria-pressed', String(on));
    label.textContent = on ? tc.stop : tc.listen;
    playIcon.classList.toggle('hidden', on);
    stopIcon.classList.toggle('hidden', !on);
  };

  const chunks = () => {
    const title = document.querySelector('h1')?.textContent ?? '';
    const parts = [...content.querySelectorAll('p, h2, h3, li, blockquote')]
      .filter((el) => !el.closest('.read-also, .ad-slot, .toc, figure'))
      .map((el) => el.textContent?.replace(/\s+/g, ' ').trim() ?? '')
      .filter(Boolean);
    return [title, ...parts];
  };

  listenBtn.addEventListener('click', () => {
    speechSynthesis.cancel();
    track('listen_article', { action: speaking ? 'stop' : 'start' });
    if (speaking) return setState(false);
    // Ikuti bahasa halaman (berubah bila diterjemahkan Google Translate).
    const lang = document.documentElement.lang || 'id';
    const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
    const list = chunks();
    // Dibacakan per paragraf: Chrome memotong ucapan yang terlalu panjang.
    list.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = voice?.lang ?? (lang.startsWith('id') ? 'id-ID' : lang);
      if (voice) u.voice = voice;
      u.rate = 1;
      if (i === list.length - 1) u.onend = () => setState(false);
      u.onerror = () => setState(false);
      speechSynthesis.speak(u);
    });
    setState(true);
  });
  addEventListener('pagehide', () => speechSynthesis.cancel());
}

// ---------------------------------------------------------------------------
// Simpan artikel
// ---------------------------------------------------------------------------
const saveBtn = tools?.querySelector<HTMLButtonElement>('[data-save]');
if (saveBtn && meta?.id) {
  const label = saveBtn.querySelector('[data-label]')!;
  const render = (saved: boolean) => {
    saveBtn.setAttribute('aria-pressed', String(saved));
    label.textContent = saved ? tc.saved : tc.save;
    saveBtn.querySelector('path')?.setAttribute('fill', saved ? 'currentColor' : 'none');
  };
  render(isSaved(meta.id));
  saveBtn.addEventListener('click', () => {
    const saved = toggleSaved(meta);
    render(saved);
    track('article_save', { action: saved ? 'save' : 'unsave', item_id: meta.id });
  });
}

// ---------------------------------------------------------------------------
// Posisi baca untuk "Lanjutkan membaca"
// ---------------------------------------------------------------------------
if (meta?.id && content) {
  let last = 0;
  // Tonggak baca untuk GA4 (25/50/75/100% isi artikel) dan waktu aktif membaca.
  const milestones = [25, 50, 75, 100];
  const startedAt = Date.now();
  const check = () => {
    const rect = content.getBoundingClientRect();
    const progress = Math.min(1, Math.max(0, (innerHeight - rect.top) / (rect.height || 1)));
    while (milestones.length && progress * 100 >= milestones[0] - 2) {
      const percent = milestones.shift()!;
      track('article_progress', { percent_read: percent, item_id: meta.id });
      if (percent === 100) track('article_complete', { item_id: meta.id, engaged_seconds: Math.round((Date.now() - startedAt) / 1000) });
    }
    if (Math.abs(progress - last) >= 0.05 || progress >= 0.99) {
      last = progress;
      recordProgress(meta, progress);
    }
  };
  let ticking = false;
  addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      setTimeout(() => {
        ticking = false;
        check();
      }, 500);
    },
    { passive: true },
  );
  // Tercatat walau pembaca belum menggulir.
  setTimeout(check, 3000);
}

// ---------------------------------------------------------------------------
// Klik gambar untuk memperbesar
// ---------------------------------------------------------------------------
let dialog: HTMLDialogElement | null = null;
function openLightbox(img: HTMLImageElement) {
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.className = 'lightbox';
    dialog.innerHTML = `<button type="button" class="lightbox-close" aria-label="${tc.close}">×</button><img alt="" /><p class="lightbox-caption"></p>`;
    dialog.addEventListener('click', () => dialog!.close());
    document.body.appendChild(dialog);
  }
  // Pakai versi terbesar dari srcset bila ada.
  const largest = img.srcset ? img.srcset.split(',').map((s) => s.trim().split(/\s+/)[0]).pop() : '';
  const big = dialog.querySelector('img')!;
  big.src = largest || img.currentSrc || img.src;
  big.alt = img.alt;
  dialog.querySelector('.lightbox-caption')!.textContent = img.closest('figure')?.querySelector('figcaption')?.textContent ?? img.alt;
  dialog.showModal();
}
document.querySelectorAll<HTMLImageElement>('.prose-article img, [data-zoomable] img').forEach((img) => {
  if (img.closest('a')) return; // gambar yang memang ditautkan penulis tetap jadi link
  img.classList.add('cursor-zoom-in');
  img.addEventListener('click', () => openLightbox(img));
});
