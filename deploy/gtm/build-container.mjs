// Membuat deploy/gtm/melekinfo-container.json (container GTM siap impor: Admin → Impor Penampung).
// Jalankan dari root repo: node deploy/gtm/build-container.mjs
// Event dan parameter harus sama dengan src/scripts/analytics.ts dan data halaman di BaseLayout.

import fs from 'node:fs';
const base = { accountId: '0', containerId: '0' };
const T = (key, value) => ({ type: 'TEMPLATE', key, value });
const PAGE = ['page_type','content_group','article_id','article_category','article_author','article_tags','article_type','is_breaking','publish_date','content_age','reading_minutes'];
const EVENT = ['percent_read','engaged_seconds','method','content_type','item_id','action','font_scale','vote','result','search_term','list_name','list_position','link_url','language','platform'];
const EVENTS = ['select_content','share','article_progress','article_complete','article_save','listen_article','font_size_change','article_feedback','notification_optin','search','language_change','follow_click','sign_up','adblock_detected'];
let vid = 1;
const variable = [
  { ...base, variableId: String(vid++), name: 'GA4 Measurement ID', type: 'c', parameter: [T('value', 'G-PFXV9YN3BX')], fingerprint: '0' },
  { ...base, variableId: String(vid++), name: 'GA4 - Data halaman (shared event settings)', type: 'gtes', fingerprint: '0', parameter: [table('eventSettingsTable', PAGE)] },
  ...[...PAGE, ...EVENT].map((k) => ({
    ...base, variableId: String(vid++), name: `DLV - ${k}`, type: 'v', fingerprint: '0',
    parameter: [{ type: 'INTEGER', key: 'dataLayerVersion', value: '2' }, { type: 'BOOLEAN', key: 'setDefaultValue', value: 'false' }, T('name', k)],
  })),
];
function table(key, keys) { return {
  type: 'LIST', key,
  list: keys.map((k) => ({ type: 'MAP', map: [T('parameter', k), T('parameterValue', `{{DLV - ${k}}}`)] })),
}; }
const trigger = [{
  ...base, triggerId: '1', name: 'CE - Interaksi pembaca MelekInfo', type: 'CUSTOM_EVENT', fingerprint: '0',
  customEventFilter: [{ type: 'MATCH_REGEX', parameter: [T('arg0', '{{_event}}'), T('arg1', `^(${EVENTS.join('|')})$`)] }],
}];
const common = { ...base, tagFiringOption: 'ONCE_PER_EVENT', monitoringMetadata: { type: 'MAP' }, consentSettings: { consentStatus: 'NOT_SET' }, fingerprint: '0' };
const tag = [
  { ...common, tagId: '1', name: 'GA4 - Google tag melekinfo.com', type: 'googtag',
    parameter: [T('tagId', '{{GA4 Measurement ID}}'), T('eventSettingsVariable', '{{GA4 - Data halaman (shared event settings)}}'), { type: 'LIST', key: 'configSettingsTable', list: [{ type: 'MAP', map: [T('parameter', 'send_page_view'), T('parameterValue', 'false')] }] }],
    firingTriggerId: ['2147479573'] },
  { ...common, tagId: '2', name: 'GA4 - Event - Interaksi pembaca', type: 'gaawe',
    parameter: [{ type: 'BOOLEAN', key: 'sendEcommerceData', value: 'false' }, T('eventName', '{{Event}}'), T('measurementIdOverride', '{{GA4 Measurement ID}}'), T('eventSettingsVariable', '{{GA4 - Data halaman (shared event settings)}}'), table('eventSettingsTable', EVENT)],
    firingTriggerId: ['1'] },
  // page_view dikirim di sini (bukan otomatis oleh Google tag) agar membawa data halaman.
  { ...common, tagId: '3', name: 'GA4 - page_view + data halaman', type: 'gaawe',
    parameter: [{ type: 'BOOLEAN', key: 'sendEcommerceData', value: 'false' }, T('eventName', 'page_view'), T('measurementIdOverride', '{{GA4 Measurement ID}}'), T('eventSettingsVariable', '{{GA4 - Data halaman (shared event settings)}}')],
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
