/**
 * Persistent Engineering Black Box. State lives on disk in handover.json
 * (survives process restarts); extra notes go to entries.json.
 * CLI: node candidate/black-box/store.js export | list | query <text> | add "<note>" [tag]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const HANDOVER = path.join(DIR, 'handover.json');
const ENTRIES = path.join(DIR, 'entries.json');

const readJson = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } };

export const BLACK_BOX_STATUS = { implemented: true, message: 'Black Box is file-backed (handover.json + entries.json).' };

export async function saveEntry(entry) {
  if (!entry || !entry.note) return { ok: false, message: 'entry.note is required' };
  const entries = readJson(ENTRIES, []);
  const rec = { id: `N${entries.length + 1}`, at: new Date().toISOString(), tag: entry.tag || 'note', note: entry.note, evidence: entry.evidence || null };
  entries.push(rec);
  fs.writeFileSync(ENTRIES, JSON.stringify(entries, null, 2));
  return { ok: true, entry: rec };
}

export async function listEntries() {
  const h = readJson(HANDOVER, {});
  return { ok: true, entries: [...(h.verified_facts || []).map((x) => ({ kind: 'verified', ...x })),
    ...(h.outdated_or_false || []).map((x) => ({ kind: 'outdated', ...x })),
    ...readJson(ENTRIES, []).map((x) => ({ kind: 'note', ...x }))] };
}

export async function queryEntries(query = {}) {
  const q = String(query.text || query || '').toLowerCase();
  const all = (await listEntries()).entries;
  return { ok: true, entries: q ? all.filter((e) => JSON.stringify(e).toLowerCase().includes(q)) : all };
}

export async function exportHandover() {
  const h = readJson(HANDOVER, null);
  if (!h) return { ok: false, summary: null, message: 'handover.json missing' };
  const L = [`# ${h.workcell} handover (${h.updatedAt})`, '', '## VERIFIED (trust these)'];
  h.verified_facts.forEach((f) => L.push(`- [${f.id}] ${f.fact}  <${f.evidence}>`));
  L.push('', '## OUTDATED / FALSE (do NOT repeat)');
  h.outdated_or_false.forEach((x) => L.push(`- [${x.id}] ${x.status}: "${x.claim}" (${x.source}) -> ${x.truth}  <${x.how_verified}>`));
  L.push('', '## WORKCELL CHANGES', ...h.workcell_changes.map((c) => `- ${c}`));
  L.push('', '## NEXT ACTIONS', ...h.next_actions.map((c) => `- ${c}`));
  return { ok: true, summary: L.join('\n') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  const out = cmd === 'export' ? (await exportHandover()).summary
    : cmd === 'list' ? JSON.stringify((await listEntries()).entries.map((e) => `${e.id} ${e.kind}`), null, 1)
    : cmd === 'query' ? JSON.stringify((await queryEntries({ text: rest.join(' ') })).entries, null, 1)
    : cmd === 'add' ? JSON.stringify(await saveEntry({ note: rest[0], tag: rest[1] }))
    : 'usage: store.js export | list | query <text> | add "<note>" [tag]';
  console.log(out);
}
