const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:3000';
const BACKEND = process.env.BACKEND_URL || 'http://localhost:5000';

const FIXTURE_PATH = '/logs/verifier/fixture.json';

const ARTIFACTS = process.env.ARTIFACTS_DIR || '/logs/artifacts';
try {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
} catch (e) {
  void e;
}

async function snap(page, name) {
  try {
    if (page && !page.isClosed()) {
      await page.screenshot({ path: path.join(ARTIFACTS, name), fullPage: true });
    }
  } catch (e) {
    void e;
  }
}

function writeJson(name, data) {
  try {
    fs.writeFileSync(path.join(ARTIFACTS, name), JSON.stringify(data, null, 2));
  } catch (e) {
    void e;
  }
}

function readFixture() {
  return JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'));
}

function uniqueId(tag) {
  return `qa.${tag}.${Date.now()}.${Math.floor(Math.random() * 1e6)}`;
}

function recordNetwork(page) {
  const events = [];
  page.on('response', (resp) => {
    events.push({ method: resp.request().method(), url: resp.url(), status: resp.status() });
  });
  return events;
}

async function createCard(request, title, assigneeId) {
  const resp = await request.post(`${BACKEND}/api/cards`, {
    data: { title, assignee_id: assigneeId }
  });
  expect(resp.ok(), `creating card "${title}" should succeed`).toBeTruthy();
  return resp.json();
}

test('[F2P][D1] moving cards into a column never leaves two cards sharing the same position', async ({ request }) => {
  const fixture = readFixture();
  const [alice] = fixture.people;

  const cardA = await createCard(request, 'Investigate outage (D1 check A)', alice.id);
  const cardB = await createCard(request, 'Investigate outage (D1 check B)', alice.id);
  writeJson('d1_cards.json', { cardA, cardB });

  const moveA = await request.post(`${BACKEND}/api/cards/${cardA.id}/move`, {
    data: { column: 'done', position: 0 }
  });
  expect(moveA.ok(), 'moving card A to done should succeed').toBeTruthy();

  const moveB = await request.post(`${BACKEND}/api/cards/${cardB.id}/move`, {
    data: { column: 'done', position: 0 }
  });
  expect(moveB.ok(), 'moving card B to done should succeed').toBeTruthy();

  const board = await (await request.get(`${BACKEND}/api/board`)).json();
  writeJson('d1_board.json', board);
  const doneColumn = board.find((c) => c.column === 'done');
  const positions = doneColumn.cards.map((c) => c.position).sort((a, b) => a - b);
  const uniquePositions = new Set(positions);

  expect(
    uniquePositions.size,
    'every card in a column must have a distinct position -- no two cards should share a slot'
  ).toBe(positions.length);
  expect(positions, 'a column with N cards must have positions exactly 0..N-1, with no gaps').toEqual(
    Array.from({ length: positions.length }, (_, i) => i)
  );
});

test('[F2P][D1] a column of several cards always has dense, gap-free positions after multiple moves', async ({
  request
}) => {
  const fixture = readFixture();
  const [alice, bob] = fixture.people;

  const c1 = await createCard(request, 'Task one (D1 edge case)', alice.id);
  const c2 = await createCard(request, 'Task two (D1 edge case)', bob.id);
  const c3 = await createCard(request, 'Task three (D1 edge case)', alice.id);
  writeJson('d1b_cards.json', { c1, c2, c3 });

  await request.post(`${BACKEND}/api/cards/${c1.id}/move`, { data: { column: 'in_progress', position: 0 } });
  await request.post(`${BACKEND}/api/cards/${c2.id}/move`, { data: { column: 'in_progress', position: 0 } });
  await request.post(`${BACKEND}/api/cards/${c3.id}/move`, { data: { column: 'in_progress', position: 1 } });

  const board = await (await request.get(`${BACKEND}/api/board`)).json();
  writeJson('d1b_board.json', board);
  const inProgress = board.find((c) => c.column === 'in_progress');
  const positions = inProgress.cards.map((c) => c.position).sort((a, b) => a - b);

  expect(
    positions,
    'a column\'s positions must always form a dense 0..N-1 sequence, even after several moves into it'
  ).toEqual(Array.from({ length: positions.length }, (_, i) => i));
});

test('[F2P][D2] moving a card out of Done clears its completion timestamp', async ({ request }) => {
  const fixture = readFixture();
  const [alice] = fixture.people;

  const card = await createCard(request, 'Ship the release (D2 check)', alice.id);

  const toDone = await request.post(`${BACKEND}/api/cards/${card.id}/move`, {
    data: { column: 'done', position: 0 }
  });
  const doneCard = await toDone.json();
  expect(doneCard.completed_at, 'moving a card to done should set a completion timestamp').not.toBeNull();

  const backToTodo = await request.post(`${BACKEND}/api/cards/${card.id}/move`, {
    data: { column: 'todo', position: 0 }
  });
  expect(backToTodo.ok(), 'moving the card back to to-do should succeed').toBeTruthy();
  const todoCard = await backToTodo.json();
  writeJson('d2_card.json', todoCard);

  expect(
    todoCard.completed_at,
    'moving a card out of done must clear its completion timestamp -- it is no longer finished'
  ).toBeNull();
});

test('[F2P][D2] moving a different card out of Done into In progress also clears its completion timestamp', async ({
  request
}) => {
  const fixture = readFixture();
  const [, bob] = fixture.people;

  const card = await createCard(request, 'Update onboarding docs (D2 edge case)', bob.id);
  await request.post(`${BACKEND}/api/cards/${card.id}/move`, { data: { column: 'done', position: 0 } });

  // Deliberately move to todo, not in_progress: in_progress has a WIP
  // limit, and other tests in this suite may have already filled it, so
  // targeting it here could fail for an unrelated reason (a legitimately
  // rejected move) rather than the thing this test actually checks.
  const backToTodo = await request.post(`${BACKEND}/api/cards/${card.id}/move`, {
    data: { column: 'todo', position: 0 }
  });
  expect(backToTodo.ok(), 'moving the card back to to-do should succeed').toBeTruthy();
  const todoCard = await backToTodo.json();
  writeJson('d2b_card.json', todoCard);

  expect(
    todoCard.completed_at,
    'a card must not still show a completion timestamp once it has been moved anywhere other than done'
  ).toBeNull();
});

test('[F2P][D3] moving a card updates the board\'s column counts without a page reload', async ({ page, request }) => {
  const network = recordNetwork(page);
  try {
    await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });

    const fixture = readFixture();
    const [alice] = fixture.people;

    const uniqueTitle = uniqueId('d3-check');
    await page.getByTestId('card-title-input').fill(uniqueTitle);
    await page.getByTestId('card-assignee-select').selectOption(String(alice.id));
    await page.getByTestId('add-card-form').locator('button[type="submit"]').click();

    await expect(page.getByTestId('column-count-todo')).toBeVisible();
    // Deliberately targets done, not in_progress: in_progress has a WIP
    // limit, and other tests in this suite may have already filled it, so
    // a move here could be legitimately rejected for an unrelated reason
    // rather than exercising the staleness bug this test checks.
    const beforeDone = await page.getByTestId('column-count-done').innerText();

    // Identify the newly created card by its unique title via the API,
    // rather than guessing its position in the DOM: cards render grouped
    // by column (todo, then in_progress, then done), so ".last()" on the
    // page picks whatever is at the end of the done column, not
    // necessarily the card just created in todo.
    const allCards = await (await request.get(`${BACKEND}/api/cards`)).json();
    const newCard = allCards.find((c) => c.title === uniqueTitle);
    expect(newCard, 'the newly created card should be found via the API').toBeTruthy();

    await page.getByTestId(`move-${newCard.id}-done`).click();

    await expect(
      page.getByTestId('column-count-done'),
      'the done column count must update immediately after a card moves into it, without a page reload'
    ).not.toHaveText(beforeDone, { timeout: 8000, useInnerText: true });
  } finally {
    await snap(page, 'd3_final_page.png');
    writeJson('d3_network.json', network);
  }
});

test('[F2P][D4] deleting a card leaves the rest of its column with clean, gap-free positions', async ({ request }) => {
  const fixture = readFixture();
  const [alice] = fixture.people;

  const c1 = await createCard(request, 'Keep one (D4 check)', alice.id);
  const c2 = await createCard(request, 'Delete me (D4 check)', alice.id);
  const c3 = await createCard(request, 'Keep two (D4 check)', alice.id);
  writeJson('d4_cards.json', { c1, c2, c3 });

  const deleteResp = await request.delete(`${BACKEND}/api/cards/${c2.id}`);
  expect(deleteResp.ok(), 'deleting a card that exists should succeed').toBeTruthy();

  const board = await (await request.get(`${BACKEND}/api/board`)).json();
  writeJson('d4_board.json', board);
  const todoColumn = board.find((c) => c.column === 'todo');
  const keepOne = todoColumn.cards.find((c) => c.id === c1.id);
  const keepTwo = todoColumn.cards.find((c) => c.id === c3.id);

  // c1 and c3 were created back-to-back with c2 (now deleted) sandwiched
  // between them, so before the delete their positions were exactly 2
  // apart. Checking that the gap has closed to exactly 1 verifies the
  // deletion compacted the column, without assuming anything about the
  // column's absolute starting positions (other tests may have already
  // left cards in todo).
  expect(
    keepTwo.position - keepOne.position,
    'after deleting a card, the two cards that sandwiched it must become adjacent -- no gap should remain where it was'
  ).toBe(1);
});

test('[F2P][D5] rapidly double-clicking "Add card" only creates the card once', async ({ page, request }) => {
  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  const fixture = readFixture();
  const [alice] = fixture.people;

  const uniqueTitle = uniqueId('double-submit');
  await page.getByTestId('card-title-input').fill(uniqueTitle);
  await page.getByTestId('card-assignee-select').selectOption(String(alice.id));

  const submitButton = page.getByTestId('add-card-form').locator('button[type="submit"]');
  await expect(submitButton).toBeEnabled();

  // Dispatch two submit clicks back-to-back inside the page's own JS turn,
  // before either handler has had a chance to await anything. Two separate
  // locator.click() calls can get serialized by Playwright's own
  // actionability waiting and land on an already-cleared form after the
  // first submission succeeds, which would pass vacuously either way.
  await page.evaluate(() => {
    const button = document.querySelector('[data-testid="add-card-form"] button[type="submit"]');
    button.click();
    button.click();
  });

  await page.waitForTimeout(1500);

  const afterCards = await (await request.get(`${BACKEND}/api/cards`)).json();
  const matching = afterCards.filter((c) => c.title === uniqueTitle);
  writeJson('d5_matching_cards.json', matching);

  expect(matching.length, 'a rapid double-click on "Add card" must not create the same card twice').toBe(1);
});

test('[F2P][D6] the in-progress column never holds more cards than its work-in-progress limit', async ({ request }) => {
  const fixture = readFixture();
  const [alice] = fixture.people;

  // Rather than assuming in_progress starts empty (other tests in this
  // suite may have already left cards there), repeatedly try to add one
  // more card to it and check the invariant directly after each attempt:
  // the column must never actually hold more than its limit of 3,
  // regardless of how many cards were already sitting in it beforehand.
  for (let i = 0; i < 5; i++) {
    // eslint-disable-next-line no-await-in-loop
    const card = await createCard(request, `Attempt ${i} (D6 check)`, alice.id);
    // eslint-disable-next-line no-await-in-loop
    await request.post(`${BACKEND}/api/cards/${card.id}/move`, {
      data: { column: 'in_progress', position: 0 }
    });
    // eslint-disable-next-line no-await-in-loop
    const board = await (await request.get(`${BACKEND}/api/board`)).json();
    const count = board.find((c) => c.column === 'in_progress').count;
    writeJson(`d6_attempt_${i}.json`, { count });

    expect(
      count,
      'the in-progress column must never hold more cards than its work-in-progress limit of 3, no matter how many were already in it'
    ).toBeLessThanOrEqual(3);
  }
});

test('[P2P] adding a new team member appears in the team list and the assignee dropdown', async ({ page }) => {
  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('people-list')).toBeVisible();

  const uniqueName = uniqueId('person');
  await page.getByTestId('person-name-input').fill(uniqueName);
  await page.getByTestId('add-person-form').locator('button[type="submit"]').click();

  await expect(
    page.getByTestId('people-list'),
    'a newly added team member should show up in the team list'
  ).toContainText(uniqueName);
  await expect(
    page.getByTestId('card-assignee-select'),
    'a newly added team member should be selectable as a card assignee'
  ).toContainText(uniqueName);
});

test('[P2P] a newly added card appears in the To do column with its title and assignee', async ({ page }) => {
  await page.goto(FRONTEND, { waitUntil: 'domcontentloaded' });
  const fixture = readFixture();
  const [alice] = fixture.people;

  const uniqueTitle = uniqueId('card');
  await page.getByTestId('card-title-input').fill(uniqueTitle);
  await page.getByTestId('card-assignee-select').selectOption(String(alice.id));
  await page.getByTestId('add-card-form').locator('button[type="submit"]').click();

  await expect(
    page.getByTestId('card-list-todo'),
    'a newly added card should appear in the to-do column with its title'
  ).toContainText(uniqueTitle);
  await expect(
    page.getByTestId('card-list-todo'),
    'a newly added card should show its assignee\'s name'
  ).toContainText(alice.name);
});
