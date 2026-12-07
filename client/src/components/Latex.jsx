import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

// $$...$$, \[...\] → 블록 수식 / $...$, \(...\) → 인라인 수식. \$ 는 달러 기호 그대로.
const MATH = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<!\\)\$((?:\\.|[^$\\\n])+?)\$/g;

export function parseLatex(src) {
  const parts = [];
  let last = 0;
  const pushText = (text) => {
    if (text) parts.push({ type: 'text', value: text.replace(/\\\$/g, '$') });
  };
  for (const m of src.matchAll(MATH)) {
    const display = m[1] !== undefined || m[2] !== undefined;
    let before = src.slice(last, m.index);
    if (display) before = before.replace(/\n$/, ''); // 블록 수식 앞뒤 줄바꿈은 한 번만
    pushText(before);
    parts.push({ type: 'math', display, value: m[1] ?? m[2] ?? m[3] ?? m[4] });
    last = m.index + m[0].length;
    if (display && src[last] === '\n') last++;
  }
  pushText(src.slice(last));
  return parts;
}

export default function Latex({ children, className = '' }) {
  const parts = useMemo(() => parseLatex(String(children ?? '')), [children]);
  return (
    <div className={`latex ${className}`}>
      {parts.map((p, i) =>
        p.type === 'text' ? (
          <span key={i}>{p.value}</span>
        ) : (
          <span
            key={i}
            className={p.display ? 'math-display' : 'math-inline'}
            dangerouslySetInnerHTML={{
              __html: katex.renderToString(p.value, { displayMode: p.display, throwOnError: false, strict: 'ignore' }),
            }}
          />
        ),
      )}
    </div>
  );
}
