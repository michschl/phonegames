import { useMemo } from 'react';
import { figureAlt, figureSize, figureSvg, toFigure } from '../../../shared/figures.ts';

/**
 * The picture of a task of «Aufgaben»: a labelled diagram or a graphic from numbers. The app draws it
 * from its description (shared/figures.ts) – nothing here comes from the AI as markup.
 */
export function TaskFigure({ figure, sticky = false }: { figure: unknown; sticky?: boolean }) {
  const drawn = useMemo(() => {
    // Checked again: a stored description that cannot be drawn shows nothing instead of breaking the page.
    const safe = toFigure(figure);
    if (!safe) return null;
    const svg = figureSvg(safe);
    const size = figureSize(svg);
    return { svg, alt: figureAlt(safe), wide: size.height <= size.width * 0.85 };
  }, [figure]);
  if (!drawn) return null;
  // `sticky` keeps the picture in view while the names are typed below it – only for wide pictures: a tall
  // one (the skeleton) would fill the screen or shrink until its numbers cannot be read.
  return (
    <div className={`task-figure ${sticky && drawn.wide ? 'task-figure--sticky' : ''}`} role="img" aria-label={drawn.alt} dangerouslySetInnerHTML={{ __html: drawn.svg }} />
  );
}
