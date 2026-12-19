// Team Portal — Company Docs & Founder Notes Workspace
// Pre-loaded with your Ground Plan (Wave 1-3 Outreach Playbook), business.md, offers.md, growth-plan.md, and Operations Manual.
// Supports instant Markdown reading, live editing, pinned docs, quick templates (Discovery Call / Friday Review), search, copy, .md export & Supabase sync.

import { esc, formatDate } from '../data.js';
import { DOC_CATEGORIES, NOTE_TEMPLATES, createDefaultCompanyDocs } from '../companyDocsDefaults.js';
import { icon } from '../icons.js';
import { store, copyText, showToast } from '../store.js';

let searchDocQ = '';
let categoryFilter = 'All';
let isEditing = false;

function ensureDocsList() {
  const existing = store.state.companyDocs;
  if (Array.isArray(existing) && (existing.length > 0 || store.state.companyDocsInitialized)) {
    return existing;
  }
  return createDefaultCompanyDocs();
}

function inlineMd(raw) {
  let s = esc(raw);
  // Inline code first
  s = s.replace(/`([^`]+)`/g, '<code class="md-inline-code">$1</code>');
  // Bold + italic
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // Markdown links [text](url)
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1 ↗</a>');
  return s;
}

function renderMarkdown(mdText) {
  const lines = String(mdText || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code blocks (including mermaid source shown cleanly as structured flow/code block)
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      out.push(`<pre class="md-code-block">${lang ? `<div class="md-code-lang">${esc(lang)}</div>` : ''}<code>${esc(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr class="md-hr" />');
      i += 1;
      continue;
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      out.push(`<h${level} class="md-h${level}">${inlineMd(hMatch[2])}</h${level}>`);
      i += 1;
      continue;
    }

    // GFM Tables
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1].trim())) {
      const parseRow = (rowStr) =>
        rowStr
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = parseRow(lines[i]);
      i += 2; // skip separator
      const rows = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }
      out.push(`
        <div class="table-wrap md-table-wrap">
          <table class="data-table">
            <thead><tr>${headers.map((h) => `<th>${inlineMd(h)}</th>`).join('')}</tr></thead>
            <tbody>${rows.map((r) => `<tr>${headers.map((_, idx) => `<td>${inlineMd(r[idx] || '')}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>
      `);
      continue;
    }

    // Blockquotes / GitHub Alerts
    if (trimmed.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const alertMatch = qLines[0]?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/i);
      if (alertMatch) {
        const kind = alertMatch[1].toUpperCase();
        const body = qLines.slice(1).map((l) => inlineMd(l)).join('<br />');
        out.push(`<div class="md-alert md-alert-${kind.toLowerCase()}"><div class="md-alert-label">${kind}</div><div>${body}</div></div>`);
      } else {
        out.push(`<blockquote class="md-quote">${qLines.map((l) => inlineMd(l)).join('<br />')}</blockquote>`);
      }
      continue;
    }

    // Unordered list / checklist
    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const rawItem = lines[i].trim().replace(/^[-*]\s+/, '');
        const chk = rawItem.match(/^\[( |x|X)\]\s+(.*)$/);
        if (chk) {
          const checked = chk[1].toLowerCase() === 'x';
          items.push(`<li class="md-check-item ${checked ? 'done' : ''}"><span>${checked ? '☑' : '☐'}</span><span>${inlineMd(chk[2])}</span></li>`);
        } else {
          items.push(`<li>${inlineMd(rawItem)}</li>`);
        }
        i += 1;
      }
      out.push(`<ul class="md-ul">${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${inlineMd(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i += 1;
      }
      out.push(`<ol class="md-ol">${items.join('')}</ol>`);
      continue;
    }

    // Regular paragraph
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      pLines.push(lines[i].trim());
      i += 1;
    }
    out.push(`<p class="md-p">${inlineMd(pLines.join(' '))}</p>`);
  }

  return out.join('\n');
}

function persistDocs(nextDocs, selectId = null) {
  store.update((s) => ({
    ...s,
    companyDocs: nextDocs,
    companyDocsInitialized: true,
  }));
  if (selectId !== null) {
    store.setUi({ selectedDocId: selectId });
  }
}

export function renderDocs() {
  const docs = ensureDocsList();
  const sorted = [...docs].sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  });

  const filtered = sorted.filter((d) => {
    if (categoryFilter !== 'All' && d.category !== categoryFilter) return false;
    if (searchDocQ.trim()) {
      const q = searchDocQ.toLowerCase();
      const hay = `${d.title} ${d.category} ${d.content}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const activeId = store.ui.selectedDocId && docs.some((d) => d.id === store.ui.selectedDocId)
    ? store.ui.selectedDocId
    : filtered[0]?.id || sorted[0]?.id || null;
  const activeDoc = docs.find((d) => d.id === activeId) || null;

  const cats = ['All', ...DOC_CATEGORIES];

  return `
    <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
      <div>
        <h2 style="margin:0;font-size:21px;font-weight:750;letter-spacing:-0.025em">Notes &amp; Company Docs</h2>
        <p class="text-muted text-sm" style="margin:3px 0 0">Private team portal library — your <strong>Ground Plan</strong>, internal offers, growth sprint, SOPs &amp; call notes (synced to Supabase).</p>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <select class="select" id="doc-template-select" style="width:210px;padding:6px 10px;font-size:12.5px">
          ${NOTE_TEMPLATES.map((t) => `<option value="${esc(t.id)}">+ ${esc(t.label)}</option>`).join('')}
        </select>
        <button class="btn btn-primary btn-sm" id="doc-create-btn">${icon('plus', 14)} New Note / Doc</button>
      </div>
    </div>

    <div class="docs-shell">
      <!-- Left Library Sidebar -->
      <div class="card docs-sidebar" style="padding:14px">
        <input class="input mb-3" id="docs-search" value="${esc(searchDocQ)}" placeholder="Search docs, scripts, notes..." />

        <div class="flex flex-wrap gap-1 mb-3">
          ${cats.map((c) => `
            <button class="btn btn-xs ${categoryFilter === c ? 'btn-primary' : ''}" data-doc-cat="${esc(c)}" style="font-size:11px;padding:4px 8px">
              ${esc(c)}
            </button>
          `).join('')}
        </div>

        <div class="docs-list">
          ${filtered.map((d) => `
            <button class="doc-list-item ${d.id === activeId ? 'active' : ''}" data-select-doc="${esc(d.id)}">
              <div class="flex items-center justify-between gap-2" style="width:100%">
                <span class="badge ${d.category === 'Ground Plan' ? 'badge-brand' : d.category === 'Offers' ? 'badge-amber' : d.category === 'Meeting Notes' ? 'badge-sky' : ''}" style="font-size:9.5px;padding:1px 6px">
                  ${d.pinned ? '📌 ' : ''}${esc(d.category)}
                </span>
                <span class="mono text-xs text-muted" style="font-size:10px">${formatDate(d.updatedAt)}</span>
              </div>
              <div class="font-semibold text-sm truncate" style="width:100%;text-align:left;margin-top:4px">${esc(d.title)}</div>
              <div class="text-xs text-muted truncate" style="width:100%;text-align:left">${esc((d.content || '').replace(/[#>*`|_-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 65))}</div>
            </button>
          `).join('') || `<div class="text-muted text-sm" style="padding:18px 8px;text-align:center">No notes match this search.</div>`}
        </div>

        <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span class="text-xs text-muted">${docs.length} doc${docs.length === 1 ? '' : 's'}</span>
          <button class="btn btn-xs btn-ghost" id="doc-restore-defaults" title="Restore any missing core Greenway playbooks without deleting your custom notes">Restore Core Docs</button>
        </div>
      </div>

      <!-- Right Reader / Editor Panel -->
      <div class="card docs-reader-card">
        ${activeDoc ? `
          <div class="flex items-start justify-between gap-3 flex-wrap pb-3 mb-4" style="border-bottom:1px solid var(--border)">
            <div style="min-width:0;flex:1">
              <div class="flex items-center gap-2 flex-wrap mb-1">
                <span class="badge ${activeDoc.category === 'Ground Plan' ? 'badge-brand' : activeDoc.category === 'Offers' ? 'badge-amber' : 'badge-sky'}">${esc(activeDoc.category)}</span>
                ${activeDoc.pinned ? `<span class="badge badge-amber">📌 Pinned</span>` : ''}
                <span class="text-xs text-muted mono">Updated ${formatDate(activeDoc.updatedAt)}</span>
              </div>
              <h3 style="margin:0;font-size:20px;font-weight:800;letter-spacing:-0.02em">${esc(activeDoc.title)}</h3>
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <button class="btn btn-sm ${isEditing ? 'btn-primary' : ''}" id="doc-toggle-edit">
                ${isEditing ? `${icon('check', 14)} Done Editing` : 'Edit Doc'}
              </button>
              <button class="btn btn-sm" id="doc-toggle-pin">${activeDoc.pinned ? 'Unpin' : '📌 Pin'}</button>
              <button class="btn btn-sm" id="doc-copy-md">${icon('copy', 13)} Copy</button>
              <button class="btn btn-sm" id="doc-download-md">${icon('download', 13)} .md</button>
              <button class="btn btn-sm btn-danger" id="doc-delete-btn">${icon('trash', 13)}</button>
            </div>
          </div>

          ${isEditing ? `
            <div class="form-grid mb-3">
              <div class="field">
                <label>Document / Note Title</label>
                <input class="input" id="doc-edit-title" value="${esc(activeDoc.title)}" />
              </div>
              <div class="field">
                <label>Category</label>
                <select class="select" id="doc-edit-category">
                  ${DOC_CATEGORIES.map((c) => `<option value="${esc(c)}" ${activeDoc.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="field">
              <label>Markdown Content (Supports # Headings, Tables, Checklists <code>- [ ]</code>, Blockquotes &amp; Bold)</label>
              <textarea class="textarea mono" id="doc-edit-body" style="min-height:460px;font-size:13px;line-height:1.6">${esc(activeDoc.content || '')}</textarea>
            </div>
            <div class="flex justify-between items-center mt-3 flex-wrap gap-2">
              <span class="text-xs text-muted">Tip: Press <strong>Save Note</strong> (or Ctrl/Cmd + S) to sync immediately across devices.</span>
              <button class="btn btn-primary btn-sm" id="doc-save-btn">${icon('check', 14)} Save Changes</button>
            </div>
          ` : `
            <article class="md-prose">
              ${renderMarkdown(activeDoc.content)}
            </article>
          `}
        ` : `
          <div style="text-align:center;padding:56px 20px">
            <h3 style="margin:0 0 8px">No Company Docs Yet</h3>
            <p class="text-muted text-sm mb-4">Create a new note or restore your Greenway Solutions core playbooks (Ground Plan, business.md, offers.md, growth-plan.md).</p>
            <button class="btn btn-primary" id="doc-restore-empty">Load Ground Plan &amp; Core Playbooks</button>
          </div>
        `}
      </div>
    </div>
  `;
}

export function bindDocs(root) {
  const getDocs = () => ensureDocsList();

  root.querySelector('#docs-search')?.addEventListener('input', (e) => {
    searchDocQ = e.target.value;
    store.emit();
    const inp = document.getElementById('docs-search');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(searchDocQ.length, searchDocQ.length);
    }
  });

  root.querySelectorAll('[data-doc-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      categoryFilter = btn.getAttribute('data-doc-cat') || 'All';
      store.emit();
    });
  });

  root.querySelectorAll('[data-select-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      isEditing = false;
      store.setUi({ selectedDocId: btn.getAttribute('data-select-doc') });
    });
  });

  root.querySelector('#doc-create-btn')?.addEventListener('click', () => {
    const tplId = root.querySelector('#doc-template-select')?.value || 'blank';
    const tpl = NOTE_TEMPLATES.find((t) => t.id === tplId) || NOTE_TEMPLATES[0];
    const nowIso = new Date().toISOString();
    const newDoc = {
      id: `doc_${Date.now()}`,
      title: tpl.title,
      category: tpl.category,
      pinned: false,
      updatedAt: nowIso,
      content: tpl.content,
    };
    const next = [newDoc, ...getDocs()];
    isEditing = true;
    categoryFilter = 'All';
    searchDocQ = '';
    persistDocs(next, newDoc.id);
    showToast(`Created "${newDoc.title}" — ready to edit!`);
  });

  const restoreDefaults = () => {
    const current = getDocs();
    const existingIds = new Set(current.map((d) => d.id));
    const missing = createDefaultCompanyDocs().filter((d) => !existingIds.has(d.id));
    if (!missing.length) {
      showToast('All 5 core Greenway playbooks are already in your library!');
      return;
    }
    const next = [...missing, ...current];
    persistDocs(next, missing[0].id);
    showToast(`Restored ${missing.length} core playbook${missing.length === 1 ? '' : 's'}!`);
  };
  root.querySelector('#doc-restore-defaults')?.addEventListener('click', restoreDefaults);
  root.querySelector('#doc-restore-empty')?.addEventListener('click', restoreDefaults);

  const docs = getDocs();
  const activeId = store.ui.selectedDocId && docs.some((d) => d.id === store.ui.selectedDocId)
    ? store.ui.selectedDocId
    : docs[0]?.id || null;
  const activeDoc = docs.find((d) => d.id === activeId);
  if (!activeDoc) return;

  const saveEditor = (exitEdit = false) => {
    const title = String(root.querySelector('#doc-edit-title')?.value || activeDoc.title).trim() || 'Untitled Note';
    const category = String(root.querySelector('#doc-edit-category')?.value || activeDoc.category);
    const content = String(root.querySelector('#doc-edit-body')?.value ?? activeDoc.content);
    const nowIso = new Date().toISOString();
    const next = getDocs().map((d) => (d.id === activeDoc.id ? { ...d, title, category, content, updatedAt: nowIso } : d));
    if (exitEdit) isEditing = false;
    persistDocs(next, activeDoc.id);
    showToast(`Saved "${title}"`);
  };

  root.querySelector('#doc-toggle-edit')?.addEventListener('click', () => {
    if (isEditing) {
      saveEditor(true);
    } else {
      isEditing = true;
      store.emit();
    }
  });

  root.querySelector('#doc-save-btn')?.addEventListener('click', () => saveEditor(false));

  root.querySelector('#doc-edit-body')?.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveEditor(false);
    }
  });

  root.querySelector('#doc-toggle-pin')?.addEventListener('click', () => {
    const next = getDocs().map((d) => (d.id === activeDoc.id ? { ...d, pinned: !d.pinned } : d));
    persistDocs(next, activeDoc.id);
    showToast(activeDoc.pinned ? 'Unpinned document' : 'Pinned to top of Notes & Docs');
  });

  root.querySelector('#doc-copy-md')?.addEventListener('click', () => {
    copyText(activeDoc.content || '', `Copied "${activeDoc.title}" Markdown!`);
  });

  root.querySelector('#doc-download-md')?.addEventListener('click', () => {
    const slug = activeDoc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'greenway-doc';
    const blob = new Blob([activeDoc.content || ''], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${slug}.md`);
  });

  root.querySelector('#doc-delete-btn')?.addEventListener('click', () => {
    const next = getDocs().filter((d) => d.id !== activeDoc.id);
    isEditing = false;
    persistDocs(next, next[0]?.id || null);
    showToast(`Deleted "${activeDoc.title}"`);
  });
}
