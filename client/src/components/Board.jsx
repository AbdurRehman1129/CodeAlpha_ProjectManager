import { useMemo } from 'react';
import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd';
import TaskCard from './TaskCard.jsx';
import { columnsOf } from '../boardUtils.js';
import { STATUSES } from '../utils.js';

// Three columns with draggable cards.
// tasks: every task of the project. matches(task): false hides a task (search / "my tasks").
// While a filter is on, dragging is switched off because positions would not match the full list.
export default function Board({ tasks, matches, filtering, onMove, onOpen, onAdd, onDragStart, onDragEnd, flash = {} }) {
  const columns = useMemo(() => columnsOf(tasks), [tasks]);

  function handleDragEnd({ source, destination, draggableId }) {
    const moved = destination && !(destination.droppableId === source.droppableId && destination.index === source.index);
    if (moved) onMove(draggableId, destination.droppableId, destination.index);
    if (onDragEnd) onDragEnd(); // after onMove, so the page knows a save is in flight
  }

  return (
    <DragDropContext onDragStart={() => onDragStart && onDragStart()} onDragEnd={handleDragEnd}>
      <div className="board">
        {STATUSES.map(({ key, label }) => {
          const all = columns[key];
          const list = all.filter(matches);
          return (
            <section key={key} className="column" aria-label={label} data-status={key}>
              <header className="column-head">
                <h2><span className={`dot dot-${key}`} aria-hidden="true" />{label}</h2>
                <span className="count" title={filtering ? `${list.length} of ${all.length} shown` : undefined}>
                  {filtering ? `${list.length}/${all.length}` : all.length}
                </span>
              </header>

              <Droppable droppableId={key}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className={`column-list${snapshot.isDraggingOver ? ' over' : ''}`}
                  >
                    {list.map((task, index) => (
                      <Draggable key={task.id} draggableId={task.id} index={index} isDragDisabled={filtering}>
                        {(p, s) => <TaskCard task={task} provided={p} snapshot={s} onOpen={onOpen} flash={flash[task.id]} />}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                    {list.length === 0 && !snapshot.isDraggingOver && (
                      <p className="column-empty">{filtering && all.length ? 'No matching tasks' : 'Drop tasks here'}</p>
                    )}
                  </div>
                )}
              </Droppable>

              <button type="button" className="add-task" onClick={() => onAdd(key)}>+ Add task</button>
            </section>
          );
        })}
      </div>
    </DragDropContext>
  );
}
