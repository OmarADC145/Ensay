/* global document, sessionStorage, persist */
// The fixture server sets persist on this script for each revision.
const input = document.getElementById('task')
const saved = document.getElementById('saved')
const empty = document.getElementById('empty')
const key = 'field-notes.task'
function render(value) {
  saved.hidden = !value
  saved.textContent = value
  empty.hidden = !!value
}
function save() {
  const value = input.value.trim()
  if (!value) return
  render(value)
  // Original revision loses this update on reload.
  if (persist) sessionStorage.setItem(key, value)
  input.value = ''
}
render(persist ? sessionStorage.getItem(key) : '')
document.querySelector('[data-testid="add"]').addEventListener('click', save)
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') save()
})
