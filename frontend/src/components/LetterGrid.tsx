import { useEffect, useRef, useState } from "react";
import { characters } from "../lib/models";

export default function LetterGrid({
  selected,
  onSelect,
}: {
  selected: number;
  onSelect: (id: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ columns: 6, fontSize: 18 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const columns = [3, 4, 6, 9, 12].reduce((best, count) => {
        const size = (cols: number) =>
          Math.min(
            (width - (cols - 1) * 4) / cols,
            (height - (36 / cols - 1) * 4) / (36 / cols),
          );
        return size(count) > size(best) ? count : best;
      }, 6);
      const cell = Math.min(width / columns, height / (36 / columns));
      setLayout({ columns, fontSize: Math.max(14, Math.min(26, cell * 0.5)) });
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className="letter-grid adaptive-letters"
      aria-label="Consonant shortcuts"
      style={{
        gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
        fontSize: layout.fontSize,
      }}
    >
      {characters.map((ch, id) => (
        <button
          key={id}
          lang="ne"
          className={selected === id ? "selected" : ""}
          aria-pressed={selected === id}
          aria-label={`Practice ${ch}`}
          onClick={() => onSelect(id)}
        >
          {ch}
        </button>
      ))}
    </div>
  );
}
