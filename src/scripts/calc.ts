/**
 * Bantuan bersama untuk kalkulator: input rupiah dengan pemisah ribuan, format angka Indonesia,
 * dan menyimpan isian terakhir di perangkat pembaca (localStorage) agar tidak perlu mengetik ulang.
 */
export const parseNum = (s: string) => {
  const clean = s.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.');
  const n = Number(clean);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Nilai input form. Input type="number" selalu memakai titik desimal (6.5), jadi dibaca langsung
 * sebagai angka; parseNum akan membuang titiknya (6.5 → 65). Input rupiah [data-money] diurai parseNum.
 */
export function inputNum(el: HTMLInputElement) {
  if (el.type === 'number') return Number.isFinite(el.valueAsNumber) ? el.valueAsNumber : 0;
  return parseNum(el.value);
}

export const rupiah = (n: number) => `Rp${Math.round(n).toLocaleString('id-ID')}`;
export const pct = (n: number, digits = 2) => `${n.toLocaleString('id-ID', { maximumFractionDigits: digits })}%`;

/** Input [data-money]: tampil "10.000.000" saat diketik, nilai dibaca dengan parseNum. */
export function bindMoneyInputs(root: ParentNode = document) {
  for (const input of root.querySelectorAll<HTMLInputElement>('input[data-money]')) {
    const format = () => {
      const n = parseNum(input.value);
      input.value = n ? Math.round(n).toLocaleString('id-ID') : '';
    };
    input.addEventListener('input', () => {
      const atEnd = input.selectionStart === input.value.length;
      format();
      if (atEnd) input.setSelectionRange(input.value.length, input.value.length);
    });
    format();
  }
}

/** Simpan & pulihkan nilai semua input/select bernama di dalam form (per kalkulator). */
export function persistForm(form: HTMLFormElement, key: string) {
  const storeKey = `melek:calc:${key}`;
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey) ?? 'null') as Record<string, string> | null;
    if (saved) for (const [name, value] of Object.entries(saved)) {
      const el = form.elements.namedItem(name);
      if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = value === '1';
      else if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.value = value;
    }
  } catch {}
  form.addEventListener('input', () => {
    const data: Record<string, string> = {};
    for (const el of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input[name], select[name]')) {
      data[el.name] = el instanceof HTMLInputElement && el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value;
    }
    try {
      localStorage.setItem(storeKey, JSON.stringify(data));
    } catch {}
  });
}
