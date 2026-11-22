// Membuat deploy/gtm/melekinfo-container.json (container GTM siap impor: Admin → Impor Penampung).
// Jalankan dari root repo: node deploy/gtm/build-container.mjs
// Event dan parameter harus sama dengan src/scripts/analytics.ts dan data halaman di BaseLayout.

import fs from 'node:fs';
const base = { accountId: '0', containerId: '0' };
const T = (key, value) => ({ type: 'TEMPLATE', key, value });
const PAGE = ['page_type','content_group','article_id','article_category','article_author','article_tags','article_type','is_breaking','publish_date','content_age','reading_minutes'];
const EVENT = ['percent_read','engaged_seconds','method','content_type','item_id','action','font_scale','vote','result','search_term','list_name','list_position','link_url','language','platform'];
const EVENTS = ['select_content','share','article_progress','article_complete','article_save','listen_article','font_size_change','article_feedback','notification_optin','search','language_change','follow_click','sign_up','adblock_detected'];
// ID ditulis langsung (bukan variabel): GTM hanya bisa menautkan tag event ke Google tag yang
// ID-nya literal. Dengan variabel, tag event memuat konfigurasi GA4 bawaan sendiri, yang mengirim
// page_view otomatis tanpa data halaman (page_view terhitung dua kali).
const GA4_ID = 'G-PFXV9YN3BX';
let vid = 1;
const variable = [
  { ...base, variableId: String(vid++), name: 'GA4 - Data halaman (shared event settings)', type: 'gtes', fingerprint: '0', parameter: [table('eventSettingsTable', PAGE)] },
  ...[...PAGE, ...EVENT].map((k) => ({
    ...base, variableId: String(vid++), name: `DLV - ${k}`, type: 'v', fingerprint: '0',
    parameter: [{ type: 'INTEGER', key: 'dataLayerVersion', value: '2' }, { type: 'BOOLEAN', key: 'setDefaultValue', value: 'false' }, T('name', k)],
  })),
  // true untuk browser tim (cookie mi_internal dari ?internal=1) dan bot/browser otomatis; dipakai sebagai pengecualian semua tag GA4.
  // Bot data center (Council Bluffs, Boardman, Ashburn) memakai Chrome headless tanpa kata "bot" di UA,
  // jadi ikut dicek: zona waktu UTC, jendela berukuran 0, tanpa daftar bahasa, dan Chrome desktop tanpa plugin.
  { ...base, variableId: String(vid++), name: 'JS - Trafik dikecualikan', type: 'jsm', fingerprint: '0',
    parameter: [T('javascript', `function() {
  try {
    var q = location.search, ua = navigator.userAgent || '';
    if (/[?&]internal=1(&|$)/.test(q)) return true;
    if (/[?&]internal=0(&|$)/.test(q)) return false;
    if (document.cookie.indexOf('mi_internal=1') > -1) return true;
    if (navigator.webdriver) return true;
    if (/bot|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|google-|mediapartners|adsbot|phantomjs|puppeteer|playwright|selenium/i.test(ua)) return true;
    var tz = (window.Intl && Intl.DateTimeFormat().resolvedOptions().timeZone) || '';
    if (/^(UTC|Etc\\/UTC|Etc\\/GMT|GMT|Etc\\/Universal)$/.test(tz)) return true;
    if (window.outerWidth === 0 && window.outerHeight === 0) return true;
    if (navigator.languages && navigator.languages.length === 0) return true;
    if (/Chrome\\//.test(ua) && !/Mobile|Android/.test(ua) && navigator.plugins && navigator.plugins.length === 0) return true;
    return false;
  } catch (e) { return false; }
}`)] },
];
function table(key, keys) { return {
  type: 'LIST', key,
  list: keys.map((k) => ({ type: 'MAP', map: [T('parameter', k), T('parameterValue', `{{DLV - ${k}}}`)] })),
}; }
const trigger = [{
  ...base, triggerId: '1', name: 'CE - Interaksi pembaca MelekInfo', type: 'CUSTOM_EVENT', fingerprint: '0',
  customEventFilter: [{ type: 'MATCH_REGEX', parameter: [T('arg0', '{{_event}}'), T('arg1', `^(${EVENTS.join('|')})$`)] }],
}, {
  ...base, triggerId: '2', name: 'Pengecualian - Tim dan bot', type: 'CUSTOM_EVENT', fingerprint: '0',
  customEventFilter: [{ type: 'MATCH_REGEX', parameter: [T('arg0', '{{_event}}'), T('arg1', '.*')] }],
  filter: [{ type: 'EQUALS', parameter: [T('arg0', '{{JS - Trafik dikecualikan}}'), T('arg1', 'true')] }],
}];
const common = { ...base, tagFiringOption: 'ONCE_PER_EVENT', monitoringMetadata: { type: 'MAP' }, consentSettings: { consentStatus: 'NOT_SET' }, fingerprint: '0', blockingTriggerId: ['2'] };
const tag = [
  { ...common, tagId: '1', name: 'GA4 - Google tag melekinfo.com', type: 'googtag',
    parameter: [T('tagId', GA4_ID), T('eventSettingsVariable', '{{GA4 - Data halaman (shared event settings)}}'), { type: 'LIST', key: 'configSettingsTable', list: [{ type: 'MAP', map: [T('parameter', 'send_page_view'), T('parameterValue', 'false')] }] }],
    firingTriggerId: ['2147479573'] },
  { ...common, tagId: '2', name: 'GA4 - Event - Interaksi pembaca', type: 'gaawe',
    parameter: [{ type: 'BOOLEAN', key: 'sendEcommerceData', value: 'false' }, T('eventName', '{{Event}}'), T('measurementIdOverride', GA4_ID), T('eventSettingsVariable', '{{GA4 - Data halaman (shared event settings)}}'), table('eventSettingsTable', EVENT)],
    firingTriggerId: ['1'] },
  // DIJEDA: Google tag selalu mengirim page_view otomatis (pengukuran yang ditingkatkan; tombolnya
  // dikunci di GA4 dan send_page_view=false diabaikan), sehingga tag ini membuat page_view ganda.
  // Akibatnya data halaman tidak ikut di page_view, hanya di event interaksi pembaca.
  { ...common, tagId: '3', name: 'GA4 - page_view + data halaman', type: 'gaawe', paused: true,
    parameter: [{ type: 'BOOLEAN', key: 'sendEcommerceData', value: 'false' }, T('eventName', 'page_view'), T('measurementIdOverride', GA4_ID), T('eventSettingsVariable', '{{GA4 - Data halaman (shared event settings)}}')],
    firingTriggerId: ['2147479553'] },
  // Buka melekinfo.com/?internal=1 sekali di browser tim untuk berhenti terhitung; ?internal=0 untuk membatalkan.
  { ...common, blockingTriggerId: undefined, tagId: '4', name: 'Cookie - Tandai browser tim', type: 'html',
    parameter: [T('html', `<script>
(function () {
  var q = location.search, d = ';path=/;domain=.melekinfo.com;SameSite=Lax';
  if (/[?&]internal=1(&|$)/.test(q)) document.cookie = 'mi_internal=1;max-age=31536000' + d;
  else if (/[?&]internal=0(&|$)/.test(q)) document.cookie = 'mi_internal=;max-age=0' + d;
})();
</script>`), { type: 'BOOLEAN', key: 'supportDocumentWrite', value: 'false' }],
    firingTriggerId: ['2147479553'] },
];
const out = {
  exportFormatVersion: 2,
  exportTime: '2026-11-06 15:00:00',
  containerVersion: {
    path: 'accounts/0/containers/0/versions/0', ...base, containerVersionId: '0',
    container: { path: 'accounts/0/containers/0', ...base, name: 'melekinfo.com', publicId: 'GTM-KQZVFH3N', usageContext: ['WEB'], fingerprint: '0' },
    tag, trigger, variable,
    builtInVariable: [{ ...base, type: 'EVENT', name: 'Event' }, { ...base, type: 'PAGE_URL', name: 'Page URL' }, { ...base, type: 'PAGE_PATH', name: 'Page Path' }],
    fingerprint: '0',
  },
};
fs.writeFileSync('deploy/gtm/melekinfo-container.json', JSON.stringify(out, null, 2) + '\n');
console.log(tag.length, 'tags', trigger.length, 'triggers', variable.length, 'variables');
