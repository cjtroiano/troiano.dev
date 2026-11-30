// Mount on a host with a document-unique ID; selection previews stay local until committed.
export function mountSelect(host, { label, options, onChange }) {
  if (!host.id) throw new Error('The select host needs a unique ID')
  const doc = host.ownerDocument
  const trigger = doc.createElement('button')
  const value = doc.createElement('span')
  const list = doc.createElement('div')
  host.classList.add('select')
  list.id = `${host.id}-list`
  list.className = 'select__list'
  list.setAttribute('role', 'listbox')
  list.setAttribute('aria-label', label)
  list.hidden = true
  trigger.type = 'button'
  trigger.className = 'select__trigger'
  trigger.setAttribute('role', 'combobox')
  trigger.setAttribute('aria-label', label)
  trigger.setAttribute('aria-controls', list.id)
  trigger.setAttribute('aria-expanded', 'false')
  trigger.disabled = !options.length
  value.className = 'select__value'
  trigger.append(value)

  let selected = -1
  let active = -1
  let prefix = ''
  let lastTyped = 0
  const rows = options.map((option, index) => {
    const row = doc.createElement('div')
    row.className = 'select__option'
    row.id = `${list.id}-${index}`
    row.setAttribute('role', 'option')
    row.setAttribute('aria-selected', 'false')
    row.textContent = option.label
    row.addEventListener('click', () => commit(index))
    list.append(row)
    return row
  })
  host.replaceChildren(trigger, list)

  function highlight(index) {
    rows[active]?.removeAttribute('data-active')
    active = index
    rows[index].setAttribute('data-active', '')
    trigger.setAttribute('aria-activedescendant', rows[index].id)
    rows[index].scrollIntoView({ block: 'nearest' })
  }

  function outside(event) {
    if (!host.contains(event.target)) close()
  }

  function open() {
    if (!list.hidden || !rows.length) return
    list.hidden = false
    trigger.setAttribute('aria-expanded', 'true')
    highlight(selected)
    doc.addEventListener('pointerdown', outside, true)
  }

  function close() {
    if (list.hidden) return
    list.hidden = true
    trigger.setAttribute('aria-expanded', 'false')
    trigger.removeAttribute('aria-activedescendant')
    rows[active].removeAttribute('data-active')
    active = -1
    prefix = ''
    doc.removeEventListener('pointerdown', outside, true)
  }

  function setSelectedIndex(index) {
    close()
    if (!Number.isInteger(index) || !rows[index] || selected === index) return
    rows[selected]?.setAttribute('aria-selected', 'false')
    selected = index
    rows[index].setAttribute('aria-selected', 'true')
    value.textContent = options[index].label
  }

  function commit(index) {
    const changed = selected !== index
    setSelectedIndex(index)
    if (changed) onChange(index)
  }

  function typeahead(key, time) {
    open()
    if (time - lastTyped > 700) prefix = ''
    const next = key.toLowerCase()
    // Repeating a single letter cycles through entries starting with that letter.
    prefix = prefix === next ? next : prefix + next
    lastTyped = time
    const start = active + (prefix === next ? 1 : 0)
    for (let n = 0; n < rows.length; n++) {
      const index = (start + n) % rows.length
      if (options[index].label.toLowerCase().startsWith(prefix)) {
        highlight(index)
        break
      }
    }
  }

  trigger.addEventListener('click', () => {
    trigger.focus({ preventScroll: true })
    if (list.hidden) open()
    else close()
  })
  // Keep the trigger focused through a pointer selection; commit on click, not press.
  list.addEventListener('pointerdown', event => event.preventDefault())
  trigger.addEventListener('blur', close)
  trigger.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing || !rows.length) return
    switch (event.key) {
      case 'Enter': case ' ':
        if (!event.repeat) {
          if (list.hidden) open()
          else commit(active)
        }
        break
      case 'ArrowDown': case 'ArrowUp':
        if (list.hidden) open()
        else highlight(Math.max(0, Math.min(rows.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1))))
        break
      case 'Home': case 'End':
        open()
        highlight(event.key === 'Home' ? 0 : rows.length - 1)
        break
      case 'Escape':
        if (list.hidden) return
        close()
        break
      case 'Tab':
        close()
        return
      default:
        if (event.key.length !== 1) return
        typeahead(event.key, event.timeStamp)
    }
    event.preventDefault()
  })

  setSelectedIndex(0)
  return { setSelectedIndex, close }
}
