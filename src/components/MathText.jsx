import React, { useEffect, useRef } from 'react';
import katex from 'katex';

function escapeHtml(str = '') {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatTextSegment(text = '') {
  return text
    .replace(/^####\s+(.*)$/gm, '<h6 class="fw-bold text-info mt-2 mb-1">$1</h6>')
    .replace(/^###\s+(.*)$/gm, '<h5 class="fw-bold text-primary mt-2 mb-1">$1</h5>')
    .replace(/^##\s+(.*)$/gm, '<h4 class="fw-bold mt-3 mb-1">$1</h4>')
    .replace(/^#\s+(.*)$/gm, '<h3 class="fw-bold mt-3 mb-1">$1</h3>')
    .replace(/\*\*\*([\s\S]+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*([^*\n]+?)\*(?!\*)/g, '<em>$1</em>');
}

export default function MathText({ content }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const raw = typeof content === 'string' ? content : '';
    const container = containerRef.current;
    container.innerHTML = '';

    if (!raw.trim()) return;

    // Split out fenced code blocks (```...```) so ASCII diagrams/tables keep exact spacing
    const fenceRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
    let lastIndex = 0;
    const segments = [];
    let match;

    while ((match = fenceRegex.exec(raw)) !== null) {
      if (match.index > lastIndex) {
        segments.push({ type: 'prose', text: raw.slice(lastIndex, match.index) });
      }
      segments.push({
        type: 'code',
        lang: match[1] || '',
        text: match[2].replace(/\n$/, ''),
      });
      lastIndex = fenceRegex.lastIndex;
    }

    if (lastIndex < raw.length) {
      segments.push({ type: 'prose', text: raw.slice(lastIndex) });
    }

    segments.forEach((seg) => {
      if (seg.type === 'code') {
        const pre = document.createElement('pre');
        pre.className = 'p-3 my-2 rounded-3 overflow-x-auto';
        pre.style.cssText = [
          'background: rgba(15, 23, 42, 0.92)',
          'color: #f8fafc',
          'border: 1px solid rgba(148, 163, 184, 0.35)',
          'font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          'font-size: 0.85rem',
          'line-height: 1.35',
          'white-space: pre',
          'tab-size: 4',
        ].join(';');
        pre.textContent = seg.text;
        container.appendChild(pre);
        return;
      }

      const normalized = formatTextSegment(seg.text)
        .replace(/\\\[([\s\S]+?)\\\]/g, '$$$$$1$$$$')
        .replace(/\\\(([\s\S]+?)\\\)/g, '$$$1$$');

      const parts = normalized.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);

      parts.forEach((part) => {
        if (!part) return;

        if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
          const math = part.slice(2, -2).trim();
          const block = document.createElement('div');
          block.className = 'my-2 overflow-x-auto';
          try {
            katex.render(math, block, { displayMode: true, throwOnError: false });
          } catch {
            block.textContent = escapeHtml(part);
          }
          container.appendChild(block);
        } else if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
          const math = part.slice(1, -1).trim();
          const inline = document.createElement('span');
          try {
            katex.render(math, inline, { displayMode: false, throwOnError: false });
          } catch {
            inline.textContent = part;
          }
          container.appendChild(inline);
        } else {
          const wrapper = document.createElement('span');
          wrapper.innerHTML = part;
          container.appendChild(wrapper);
        }
      });
    });
  }, [content]);

  return (
    <div className="w-100">
      <div ref={containerRef} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }} />
    </div>
  );
}