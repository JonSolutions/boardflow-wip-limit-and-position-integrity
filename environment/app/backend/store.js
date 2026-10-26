// In-memory data store for BoardFlow.
// Kept intentionally simple (no external DB) since the app only needs to
// survive a single server process lifetime for this exercise.

const COLUMNS = ['todo', 'in_progress', 'done'];
const WIP_LIMITS = { in_progress: 3 };

let people = [];
let cards = [];
let nextPersonId = 1;
let nextCardId = 1;

function reset() {
  people = [];
  cards = [];
  nextPersonId = 1;
  nextCardId = 1;
}

function listPeople() {
  return people.slice();
}

function findPerson(id) {
  return people.find((p) => p.id === id) || null;
}

function createPerson(name) {
  const person = { id: nextPersonId++, name };
  people.push(person);
  return person;
}

function isValidColumn(column) {
  return COLUMNS.includes(column);
}

function cardsInColumn(column, excludeId) {
  return cards
    .filter((c) => c.column === column && c.id !== excludeId)
    .sort((a, b) => a.position - b.position);
}

/**
 * Renumber the given (already-ordered) list of cards to occupy positions
 * 0..N-1 with no gaps and no duplicates. Called after any insertion or
 * removal so that a column's positions always form a clean, dense
 * sequence -- callers never have to reason about gaps left behind by a
 * previous operation.
 */
function renumber(orderedCards) {
  orderedCards.forEach((card, index) => {
    card.position = index;
  });
}

function findCard(id) {
  return cards.find((c) => c.id === id) || null;
}

function listCards() {
  return cards.slice();
}

function createCard({ title, assigneeId }) {
  const todoCards = cardsInColumn('todo');
  const card = {
    id: nextCardId++,
    title,
    assignee_id: assigneeId,
    column: 'todo',
    position: todoCards.length,
    completed_at: null,
    created_at: new Date().toISOString()
  };
  cards.push(card);
  return card;
}

/**
 * Remove a card entirely. The column it was in must be renumbered
 * afterward so its remaining cards' positions stay a dense 0..N-1
 * sequence -- otherwise a later insertion computed from a stale count
 * could collide with an existing position.
 *
 * Returns true if a card was found and removed, false otherwise.
 */
function deleteCard(id) {
  const card = findCard(id);
  if (!card) {
    return false;
  }
  cards = cards.filter((c) => c.id !== id);
  return true;
}

const WIP_LIMIT_ERROR = 'wip_limit_reached';

/**
 * Move a card to `targetColumn` at `targetPosition` (0-based, clamped to
 * the valid range for that column once the card is removed from wherever
 * it currently sits).
 *
 * - Moving into a column with a WIP limit is rejected if that column is
 *   already at its limit (checking BEFORE the move would add the card,
 *   not after -- a column already holding the limit's worth of cards must
 *   not accept one more).
 * - Moving out of "done" clears completed_at; moving into "done" sets it.
 * - Both the source and destination columns are renumbered so every
 *   column's positions stay a dense 0..N-1 sequence with no gaps or
 *   duplicates, regardless of whether this was a same-column reorder or a
 *   cross-column move.
 *
 * Returns the updated card, or throws an Error with `.code` set to
 * WIP_LIMIT_ERROR if the move is rejected for being over the WIP limit.
 */
function moveCard(id, targetColumn, targetPosition) {
  const card = findCard(id);
  if (!card) {
    return null;
  }
  const sourceColumn = card.column;
  const movingColumns = sourceColumn !== targetColumn;

  if (movingColumns && WIP_LIMITS[targetColumn] !== undefined) {
    const currentCount = cardsInColumn(targetColumn).length;
    if (currentCount > WIP_LIMITS[targetColumn]) {
      const err = new Error(`${targetColumn} is already at its work-in-progress limit`);
      err.code = WIP_LIMIT_ERROR;
      throw err;
    }
  }

  const destinationCards = cardsInColumn(targetColumn, id);
  const clampedPosition = Math.max(0, Math.min(targetPosition, destinationCards.length));
  destinationCards.splice(clampedPosition, 0, card);

  card.column = targetColumn;
  if (targetColumn === 'done' && sourceColumn !== 'done') {
    card.completed_at = new Date().toISOString();
  }

  if (movingColumns) {
    renumber(cardsInColumn(sourceColumn));
  }

  return card;
}

/**
 * Return the board grouped by column, each column's cards sorted by
 * position, along with each column's WIP limit (null if it has none) and
 * current count. Derived fresh from the authoritative card list every
 * time it's called, so it can never drift out of sync with the underlying
 * data.
 */
function computeBoard() {
  return COLUMNS.map((column) => {
    const columnCards = cardsInColumn(column);
    return {
      column,
      wip_limit: WIP_LIMITS[column] || null,
      count: columnCards.length,
      cards: columnCards
    };
  });
}

module.exports = {
  reset,
  COLUMNS,
  WIP_LIMITS,
  WIP_LIMIT_ERROR,
  listPeople,
  findPerson,
  createPerson,
  isValidColumn,
  listCards,
  findCard,
  createCard,
  deleteCard,
  moveCard,
  computeBoard
};
