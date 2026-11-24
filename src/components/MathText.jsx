import React, { useEffect, useRef } from 'react';
import katex from 'katex';

export default function MathText({ content }) {
  const containerRef = useRef(null);

  // Clean raw markdown asterisks and format headings/bold text
  const cleanContent = (text) => {
    if (!text) return '';
    return text
      .replace(/\*\*\*([\s\S]+?)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([\s\S]+?)\*/g, '<em>$1</em>')
      .replace(/^### (.*$)/gm, '<h5 class="fw-bold text-primary mt-2">$1</h5>')
      .replace(/^## (.*$)/gm, '<h4 class="fw-bold text-dark mt-3">$1</h4>');
  };

  const handleSpeak = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      // Strip markdown symbols for natural speech reading
      const plainText = content.replace(/[*#_`$\[\]]/g, '');
      const utterance = new SpeechSynthesisUtterance(plainText);
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  };
  
  useEffect(() => {
      return () => {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      };
    }, [content]);

  useEffect(() => {
    if (!containerRef.current) return;

    let normalized = cleanContent(content)
      .replace(/\\\[([\s\S]+?)\\\]/g, '$$$$$1$$$$')
      .replace(/\\\(([\s\S]+?)\\\)/g, '$$$1$$');

    const parts = normalized.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
    containerRef.current.innerHTML = '';

    parts.forEach((part) => {
      if (part.startsWith('$$') && part.endsWith('$$')) {
        const math = part.slice(2, -2).trim();
        const span = document.createElement('div');
        span.className = 'my-2 overflow-x-auto';
        try {
          katex.render(math, span, { displayMode: true, throwOnError: false });
        } catch (e) {
          span.textContent = part;
        }
        containerRef.current.appendChild(span);
      } else if (part.startsWith('$') && part.endsWith('$')) {
        const math = part.slice(1, -1).trim();
        const span = document.createElement('span');
        try {
          katex.render(math, span, { displayMode: false, throwOnError: false });
        } catch (e) {
          span.textContent = part;
        }
        containerRef.current.appendChild(span);
      } else {
        const wrapper = document.createElement('span');
        wrapper.innerHTML = part;
        containerRef.current.appendChild(wrapper);
      }
    });
  }, [content]);

  return (
    <div className="position-relative">
      <div ref={containerRef} style={{ whiteSpace: 'pre-wrap' }} />
      <button
        onClick={handleSpeak}
        className="btn btn-sm btn-light border rounded-pill px-2 py-0 mt-2 text-muted shadow-sm"
        title="Listen to response"
        style={{ fontSize: '0.8rem' }}
      >
        🔊 Listen
      </button>
    </div>
  );
}