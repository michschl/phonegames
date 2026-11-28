import type { CSSProperties } from 'react';
import type { DocTask } from '../../../shared/types.ts';
import { typeLabel } from '../lib/taskDocs.ts';
import { TaskFigure } from './TaskFigure.tsx';

/** One task of a document as on paper – with the sample solution when `solution` is on. */
export function DocTaskView({ task, index, solution }: { task: DocTask; index: number; solution: boolean }) {
  return (
    <li className="doc-task">
      <div className="doc-task__head">
        <span className="doc-task__num" aria-hidden="true">
          {index + 1}
        </span>
        <span className="doc-task__type">{typeLabel(task)}</span>
        <span className="doc-task__points">
          {task.points} {task.points === 1 ? 'Punkt' : 'Punkte'}
        </span>
      </div>
      <p className="doc-task__prompt">
        <span className="sr-only">Aufgabe {index + 1}: </span>
        {task.prompt}
      </p>
      {task.figure && <TaskFigure figure={task.figure} />}
      {task.type === 'label' && !solution && (
        <ol className="doc-task__labels" aria-hidden="true">
          {Array.from({ length: Math.max(1, task.lines) }, (_, i) => (
            <li key={i}>
              <span>{i + 1}</span>
            </li>
          ))}
        </ol>
      )}
      {task.type === 'choice' && (
        <ol className="doc-task__options">
          {task.options.map((option) => (
            <li key={option} className={solution && option === task.answer ? 'is-right' : ''}>
              {option}
            </li>
          ))}
        </ol>
      )}
      {task.type === 'truefalse' && !solution && <p className="doc-task__tf">richtig · falsch</p>}
      {(task.type === 'short' || task.type === 'open') && !solution && (
        <div className="doc-task__lines" style={{ '--lines': Math.max(1, task.lines) } as CSSProperties} aria-hidden="true" />
      )}
      {solution && (
        <div className="doc-task__solution">
          {task.type === 'label' ? (
            // The solution of a diagram names every part – the short answer would only repeat it.
            <p>
              <strong>Lösung:</strong>
              {task.figure?.kind === 'diagram' ? '' : ` ${task.answer}`}
            </p>
          ) : (
            <p>
              <strong>Lösung:</strong> {task.answer}
              {task.accepted.length > 0 && <span className="doc-task__accepted"> (auch: {task.accepted.join(', ')})</span>}
            </p>
          )}
          {task.solution && task.solution !== task.answer && <p className="doc-task__explain">{task.solution}</p>}
          {task.doubt && <p className="card-row__warn">Bitte prüfen: {task.doubt}</p>}
        </div>
      )}
    </li>
  );
}
