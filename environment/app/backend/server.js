const express = require('express');
const cors = require('cors');
const store = require('./store');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/people', (req, res) => {
  res.json(store.listPeople());
});

app.post('/api/people', (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!name) {
    return res.status(400).json({ error: 'name is required' });
  }
  const person = store.createPerson(name);
  res.status(201).json(person);
});

app.get('/api/cards', (req, res) => {
  res.json(store.listCards());
});

app.post('/api/cards', (req, res) => {
  const { title, assignee_id: assigneeId } = req.body;

  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (!cleanTitle) {
    return res.status(400).json({ error: 'title is required' });
  }
  if (!store.findPerson(assigneeId)) {
    return res.status(400).json({ error: 'assignee_id must reference an existing person' });
  }

  const card = store.createCard({ title: cleanTitle, assigneeId });
  res.status(201).json(card);
});

app.delete('/api/cards/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'card id must be an integer' });
  }
  const removed = store.deleteCard(id);
  if (!removed) {
    return res.status(404).json({ error: `no card with id ${id}` });
  }
  res.status(200).json({ deleted: true, id });
});

app.post('/api/cards/:id/move', (req, res) => {
  const id = Number(req.params.id);
  const { column, position } = req.body;

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'card id must be an integer' });
  }
  if (!store.isValidColumn(column)) {
    return res.status(400).json({ error: `column must be one of: ${store.COLUMNS.join(', ')}` });
  }
  if (!Number.isInteger(position) || position < 0) {
    return res.status(400).json({ error: 'position must be a non-negative integer' });
  }
  if (!store.findCard(id)) {
    return res.status(404).json({ error: `no card with id ${id}` });
  }

  try {
    const card = store.moveCard(id, column, position);
    res.status(200).json(card);
  } catch (err) {
    if (err.code === store.WIP_LIMIT_ERROR) {
      return res.status(409).json({ error: err.message, code: err.code });
    }
    throw err;
  }
});

app.get('/api/board', (req, res) => {
  res.json(store.computeBoard());
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`BoardFlow backend listening on port ${PORT}`);
});

module.exports = app;
