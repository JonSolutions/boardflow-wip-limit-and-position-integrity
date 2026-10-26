import React, { useCallback, useEffect, useState } from 'react';
import * as api from './api';
import './App.css';

const COLUMN_LABELS = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done'
};

function Card({ card, assigneeName, onMove, onDelete }) {
  return (
    <li className="card" data-testid={`card-${card.id}`}>
      <div className="card__title">{card.title}</div>
      <div className="card__meta">{assigneeName || 'unassigned'}</div>
      <div className="card__actions">
        {card.column !== 'todo' && (
          <button type="button" onClick={() => onMove(card.id, 'todo')} data-testid={`move-${card.id}-todo`}>
            To do
          </button>
        )}
        {card.column !== 'in_progress' && (
          <button
            type="button"
            onClick={() => onMove(card.id, 'in_progress')}
            data-testid={`move-${card.id}-in_progress`}
          >
            In progress
          </button>
        )}
        {card.column !== 'done' && (
          <button type="button" onClick={() => onMove(card.id, 'done')} data-testid={`move-${card.id}-done`}>
            Done
          </button>
        )}
        <button type="button" className="card__delete" onClick={() => onDelete(card.id)} data-testid={`delete-card-${card.id}`}>
          Delete
        </button>
      </div>
    </li>
  );
}

export default function App() {
  const [people, setPeople] = useState([]);
  const [board, setBoard] = useState([]);
  const [error, setError] = useState('');

  const [personName, setPersonName] = useState('');

  const [title, setTitle] = useState('');
  const [assigneeId, setAssigneeId] = useState('');

  const fetchPeople = useCallback(async () => {
    setPeople(await api.getPeople());
  }, []);
  const fetchBoard = useCallback(async () => {
    setBoard(await api.getBoard());
  }, []);

  useEffect(() => {
    Promise.all([fetchPeople(), fetchBoard()]).catch((e) => setError(e.message));
  }, [fetchPeople, fetchBoard]);

  async function handleAddPerson(e) {
    e.preventDefault();
    setError('');
    const name = personName.trim();
    if (!name) return;
    try {
      await api.createPerson(name);
      setPersonName('');
      await fetchPeople();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddCard(e) {
    e.preventDefault();
    setError('');
    if (!title.trim() || !assigneeId) {
      setError('Fill in a title and pick an assignee.');
      return;
    }
    try {
      await api.createCard({ title: title.trim(), assignee_id: Number(assigneeId) });
      setTitle('');
      setAssigneeId('');
      // A new card changes the board's column counts, not just the card
      // list, so the board view is refreshed too.
      await fetchBoard();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleMoveCard(id, column) {
    setError('');
    try {
      // Move to the end of the target column.
      const target = board.find((c) => c.column === column);
      const position = target ? target.count : 0;
      await api.moveCard(id, { column, position });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteCard(id) {
    setError('');
    try {
      await api.deleteCard(id);
      await fetchBoard();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="app">
      <header className="app__header">
        <h1>BoardFlow</h1>
        <p className="app__tagline">Track work across a simple to-do, in-progress, and done board.</p>
      </header>

      {error && (
        <div className="banner banner--error" data-testid="error-banner">
          {error}
        </div>
      )}

      <div className="top-panels">
        <section className="panel">
          <h2>Team</h2>
          <ul className="people-list" data-testid="people-list">
            {people.map((p) => (
              <li key={p.id} data-testid={`person-${p.id}`}>
                {p.name}
              </li>
            ))}
          </ul>
          <form className="inline-form" data-testid="add-person-form" onSubmit={handleAddPerson}>
            <input
              type="text"
              placeholder="Add a team member"
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              data-testid="person-name-input"
            />
            <button type="submit">Add</button>
          </form>
        </section>

        <section className="panel">
          <h2>New card</h2>
          <form className="inline-form" data-testid="add-card-form" onSubmit={handleAddCard}>
            <input
              type="text"
              placeholder="Card title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              data-testid="card-title-input"
            />
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} data-testid="card-assignee-select">
              <option value="">Assignee</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button type="submit">Add card</button>
          </form>
        </section>
      </div>

      <div className="board" data-testid="board">
        {board.map((col) => (
          <section key={col.column} className="column" data-testid={`column-${col.column}`}>
            <div className="column__header">
              <h2>{COLUMN_LABELS[col.column]}</h2>
              <span className="column__count" data-testid={`column-count-${col.column}`}>
                {col.count}
                {col.wip_limit ? ` / ${col.wip_limit}` : ''}
              </span>
            </div>
            <ul className="card-list" data-testid={`card-list-${col.column}`}>
              {col.cards.map((card) => {
                const assignee = people.find((p) => p.id === card.assignee_id);
                return (
                  <Card
                    key={card.id}
                    card={card}
                    assigneeName={assignee ? assignee.name : ''}
                    onMove={handleMoveCard}
                    onDelete={handleDeleteCard}
                  />
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
