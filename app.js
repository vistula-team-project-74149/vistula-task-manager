'use strict';
const form = document.querySelector('#task-form');
const title = document.querySelector('#task-title');
const description = document.querySelector('#task-description');
const submit = document.querySelector('#task-submit');
const cancel = document.querySelector('#cancel-edit');
const list = document.querySelector('#task-list');
const status = document.querySelector('#status-message');
let config, editingId = null, busy = false;
function message(text, error = false) {
  status.textContent = text;
  status.classList.toggle('error', error);
}
async function request(query = '', method = 'GET', body) {
  const response = await fetch(`${config.supabaseUrl}/rest/v1/${config.tableName}${query}`, {
    method,
    headers: { apikey: config.supabasePublishableKey, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  if (!response.ok) throw new Error(`Database request failed (${response.status}): ${await response.text()}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
function resetForm() {
  editingId = null; form.reset(); submit.textContent = 'Add Task'; cancel.hidden = true;
}
function makeElement(tag, className, text) {
  const el = document.createElement(tag); el.className = className; el.textContent = text; return el;
}
function button(className, text, handler) {
  const el = makeElement('button', className, text); el.type = 'button'; el.addEventListener('click', handler); return el;
}
async function perform(action, success) {
  if (busy || !config) return;
  busy = true; submit.disabled = true;
  try { await action(); if (success) message(success); }
  catch (error) { message(error.message, true); }
  finally { busy = false; submit.disabled = false; }
}
async function loadTasks() {
  const tasks = await request('?select=*&order=id.asc');
  list.replaceChildren();
  if (!tasks.length) list.append(makeElement('p', 'empty', 'No tasks yet. Add your first task above.'));
  for (const task of tasks) {
    const item = document.createElement('article'); item.className = 'task-item'; item.dataset.id = String(task.id);
    item.append(makeElement('h3', 'task-title', task.title), makeElement('p', 'task-description', task.description ?? ''), makeElement('p', 'task-status', task.completed ? 'Completed' : 'Incomplete'));
    const actions = document.createElement('div'); actions.className = 'actions';
    actions.append(
      button('edit-task', 'Edit', () => perform(async () => {
        const [record] = await request(`?id=eq.${task.id}&select=*`);
        if (!record) throw new Error('Task not found.');
        editingId = record.id; title.value = record.title; description.value = record.description ?? ''; submit.textContent = 'Save Changes'; cancel.hidden = false; title.focus();
      }, 'Editing task.')),
      button('toggle-task', task.completed ? 'Mark Incomplete' : 'Mark Complete', () => perform(async () => {
        await request(`?id=eq.${task.id}`, 'PATCH', { completed: !task.completed }); await loadTasks();
      }, 'Task status updated.')),
      button('delete-task', 'Delete', () => perform(async () => {
        await request(`?id=eq.${task.id}`, 'DELETE'); if (editingId === task.id) resetForm(); await loadTasks();
      }, 'Task deleted.'))
    ); item.append(actions); list.append(item);
  }
}
form.addEventListener('submit', event => {
  event.preventDefault();
  const value = title.value.trim();
  if (!value) { message('Please enter a task title.', true); return; }
  const task = { title: value, description: description.value.trim() };
  const isEditing = editingId !== null;
  perform(async () => {
    if (isEditing) await request(`?id=eq.${editingId}`, 'PATCH', task);
    else await request('', 'POST', { ...task, completed: false });
    resetForm(); await loadTasks();
  }, isEditing ? 'Task updated.' : 'Task added.');
});
cancel.addEventListener('click', () => { if (!busy) resetForm(); });
(async () => {
  submit.disabled = true;
  try {
    const response = await fetch('config.json');
    if (!response.ok) throw new Error('Unable to load configuration.');
    config = await response.json(); await loadTasks(); message('Tasks loaded.'); submit.disabled = false;
  } catch (error) { message(error.message, true); }
})();
