const content = document.querySelector('#calendarContent')
const monthLabel = document.querySelector('#monthLabel')
const miniMonthLabel = document.querySelector('#miniMonthLabel')
const miniDays = document.querySelector('#miniDays')
const dialog = document.querySelector('#eventDialog')
const form = document.querySelector('#eventForm')
const exportMenu = document.querySelector('#exportMenu')
const searchInput = document.querySelector('#searchInput')
const importJsonInput = document.querySelector('#importJsonInput')

const state = {
  date: new Date(),
  view: 'month',
  miniDate: new Date(),
  events: loadEvents(),
  search: '',
}

function loadEvents() {
  if (!localStorage.getItem('calendar-data-version')) {
    localStorage.removeItem('calendar-events')
    localStorage.setItem('calendar-data-version', '1')
  }

  const saved = localStorage.getItem('calendar-events')
  if (saved) {
    try {
      const parsed = JSON.parse(saved)
      if (Array.isArray(parsed)) return parsed
    } catch {}
  }
  return []
}

function saveEvents() {
  localStorage.setItem('calendar-events', JSON.stringify(state.events))
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date, amount) {
  const next = new Date(date)
  next.setDate(next.getDate() + amount)
  return next
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
}

function isToday(date) {
  return sameDay(date, new Date())
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  })[char])
}

function formatMonth(date) {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(date)
}

function formatTime(date) {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date)
}

function formatEventTimeRange(event) {
  const start = new Date(event.start)
  const end = new Date(event.end)
  const sameDate = sameDay(start, end)
  const startText = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(start)
  const endText = new Intl.DateTimeFormat(undefined, sameDate
    ? { hour: 'numeric', minute: '2-digit' }
    : { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(end)
  return `${startText} – ${endText}`
}

function enabledColors() {
  return new Set([...document.querySelectorAll('.calendars input')]
    .filter(input => input.checked)
    .map(input => input.dataset.color))
}

function eventMatches(event, query) {
  const needle = query.trim().toLocaleLowerCase()
  return [event.title, event.location, event.notes, event.start, event.end]
    .some(value => String(value || '').toLocaleLowerCase().includes(needle))
}

function visibleEvents() {
  const enabled = enabledColors()
  return state.events.filter(event => {
    if (!enabled.has(event.color)) return false
    return !state.search.trim() || eventMatches(event, state.search)
  })
}

function matchingEvents() {
  return state.events
    .filter(event => eventMatches(event, state.search))
    .sort((a, b) => new Date(a.start) - new Date(b.start))
}

function eventsOnDay(date) {
  const dayStart = startOfDay(date)
  const dayEnd = addDays(dayStart, 1)
  return visibleEvents().filter(event => {
    const start = new Date(event.start)
    const end = new Date(event.end)
    return start < dayEnd && end > dayStart
  })
}

function render() {
  monthLabel.textContent = formatMonth(state.date)
  if (state.search.trim()) {
    renderSearchResults()
    renderMiniCalendar()
    return
  }
  if (state.view === 'month') renderMonth()
  if (state.view === 'week') renderTimeGrid(7)
  if (state.view === 'day') renderTimeGrid(1)
  if (state.view === 'list') renderList()
  renderMiniCalendar()
}

function renderSearchResults() {
  const events = matchingEvents()
  if (!events.length) {
    content.innerHTML = '<div class="empty-state">No events match your search.</div>'
    return
  }

  content.innerHTML = `<div class="list-view search-results">
    <p class="search-result-count">${events.length} event${events.length === 1 ? '' : 's'} found</p>
    ${events.map(event => `
      <button class="list-event" type="button" data-event-id="${escapeHtml(event.id)}" style="--event-color:${escapeHtml(event.color)}">
        <span class="list-event-dot"></span>
        <span class="list-event-time">${escapeHtml(formatEventTimeRange(event))}</span>
        <span class="list-event-title">
          ${escapeHtml(event.title)}
          ${event.location ? `<small>${escapeHtml(event.location)}</small>` : ''}
        </span>
      </button>
    `).join('')}
  </div>`
}

function renderMonth() {
  const year = state.date.getFullYear()
  const month = state.date.getMonth()
  const firstDay = new Date(year, month, 1)
  const gridStart = addDays(firstDay, -firstDay.getDay())
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  content.innerHTML = `
    <div class="month-grid">
      ${weekdays.map(day => `<div class="weekday">${day}</div>`).join('')}
      ${Array.from({ length: 42 }, (_, index) => {
        const date = addDays(gridStart, index)
        const outside = date.getMonth() !== month
        const events = eventsOnDay(date).slice(0, 3)
        return `
          <div class="day-cell ${outside ? 'outside' : ''}" data-date="${date.toISOString()}">
            <div class="day-number ${isToday(date) ? 'today' : ''}">${date.getDate()}</div>
            ${events.map(event => `
              <button class="event-pill" type="button" data-event-id="${escapeHtml(event.id)}" style="--event-color:${escapeHtml(event.color)}">
                ${escapeHtml(event.title)}
              </button>
            `).join('')}
          </div>
        `
      }).join('')}
    </div>
  `
}

function renderTimeGrid(columnCount) {
  const dayStart = startOfDay(state.date)
  const gridStart = columnCount === 1 ? dayStart : addDays(dayStart, -dayStart.getDay())
  const dates = Array.from({ length: columnCount }, (_, index) => addDays(gridStart, index))
  let html = `<div class="time-grid" style="--columns:${columnCount}">`
  html += '<div class="time-grid-header"><div class="corner-cell"></div>'
  html += dates.map(date => `
    <div class="column-header ${isToday(date) ? 'today' : ''}">
      ${new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date)}
      <strong>${date.getDate()}</strong>
    </div>
  `).join('')
  html += '</div>'

  for (let hour = 7; hour <= 18; hour++) {
    html += `<div class="time-label">${hour === 12 ? '12 PM' : hour > 12 ? `${hour - 12} PM` : `${hour} AM`}</div>`
    html += dates.map(date => {
      const dateStart = startOfDay(date)
      const dateEnd = addDays(dateStart, 1)
      const visibleStart = new Date(dateStart)
      visibleStart.setHours(7, 0, 0, 0)
      const visibleEnd = new Date(dateStart)
      visibleEnd.setHours(19, 0, 0, 0)
      const slotEvents = visibleEvents().flatMap(event => {
        const eventStart = new Date(event.start)
        const eventEnd = new Date(event.end)
        if (eventStart >= dateEnd || eventEnd <= dateStart) return []

        const clippedStart = new Date(Math.max(eventStart.getTime(), visibleStart.getTime()))
        const clippedEnd = new Date(Math.min(eventEnd.getTime(), dateEnd.getTime(), visibleEnd.getTime()))
        if (clippedEnd <= clippedStart || clippedStart.getHours() !== hour) return []
        return [{ event, clippedStart, clippedEnd }]
      })

      return `
        <div class="time-slot" data-date="${date.toISOString()}" data-hour="${hour}">
          ${slotEvents.map(({ event, clippedStart, clippedEnd }) => {
            const offsetMinutes = clippedStart.getMinutes()
            const durationMinutes = (clippedEnd.getTime() - clippedStart.getTime()) / 60000
            return `
              <button class="time-event" type="button" data-event-id="${escapeHtml(event.id)}" style="--event-color:${escapeHtml(event.color)};--event-height:${Math.max(22, durationMinutes / 60 * 52)}px;top:${offsetMinutes / 60 * 52}px">
                ${escapeHtml(event.title)}
              </button>
            `
          }).join('')}
        </div>
      `
    }).join('')
  }
  content.innerHTML = `${html}</div>`
}

function renderList() {
  const start = new Date(state.date.getFullYear(), state.date.getMonth(), 1)
  const end = new Date(state.date.getFullYear(), state.date.getMonth() + 1, 0)
  const events = visibleEvents()
    .filter(event => {
      const date = new Date(event.start)
      return date >= start && date <= end
    })
    .sort((a, b) => new Date(a.start) - new Date(b.start))

  if (!events.length) {
    content.innerHTML = '<div class="empty-state">No events this month.</div>'
    return
  }

  const groups = new Map()
  events.forEach(event => {
    const key = startOfDay(new Date(event.start)).toISOString()
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(event)
  })

  content.innerHTML = `<div class="list-view">${[...groups].map(([key, dayEvents]) => {
    const date = new Date(key)
    return `
      <section class="list-day">
        <h3>${new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(date)}</h3>
        ${dayEvents.map(event => `
          <button class="list-event" type="button" data-event-id="${escapeHtml(event.id)}" style="--event-color:${escapeHtml(event.color)}">
            <span class="list-event-dot"></span>
            <span class="list-event-time">${escapeHtml(formatTime(new Date(event.start)))}</span>
            <span class="list-event-title">${escapeHtml(event.title)}</span>
          </button>
        `).join('')}
      </section>
    `
  }).join('')}</div>`
}

function renderMiniCalendar() {
  const date = state.miniDate
  miniMonthLabel.textContent = formatMonth(date)
  const year = date.getFullYear()
  const month = date.getMonth()
  const firstDay = new Date(year, month, 1)
  const gridStart = addDays(firstDay, -firstDay.getDay())

  miniDays.innerHTML = Array.from({ length: 42 }, (_, index) => {
    const day = addDays(gridStart, index)
    const outside = day.getMonth() !== month
    return `<button type="button" class="${outside ? 'outside' : ''} ${isToday(day) ? 'today' : ''} ${sameDay(day, state.date) ? 'selected' : ''}" data-mini-date="${day.toISOString()}">${day.getDate()}</button>`
  }).join('')
}

function toDateTimeLocal(date) {
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function openEventDialog(event = null, date = null) {
  form.reset()
  document.querySelector('#deleteEvent').style.visibility = event ? 'visible' : 'hidden'
  document.querySelector('#dialogTitle').textContent = event ? 'Edit event' : 'New event'
  document.querySelector('#eventId').value = event?.id || ''

  if (event) {
    document.querySelector('#eventTitle').value = event.title
    document.querySelector('#eventStart').value = toDateTimeLocal(new Date(event.start))
    document.querySelector('#eventEnd').value = toDateTimeLocal(new Date(event.end))
    document.querySelector('#eventCalendar').value = event.color
    document.querySelector('#eventLocation').value = event.location || ''
    document.querySelector('#eventNotes').value = event.notes || ''
  } else {
    const start = date ? new Date(date) : new Date(state.date)
    if (!date) start.setHours(9, 0, 0, 0)
    const end = new Date(start)
    end.setHours(start.getHours() + 1)
    document.querySelector('#eventStart').value = toDateTimeLocal(start)
    document.querySelector('#eventEnd').value = toDateTimeLocal(end)
  }
  dialog.showModal()
}

function persistAndRender() {
  saveEvents()
  dialog.close()
  render()
}

form.addEventListener('submit', event => {
  event.preventDefault()
  const id = document.querySelector('#eventId').value
  const existing = state.events.find(item => item.id === id)
  const updated = {
    id: id || crypto.randomUUID(),
    title: document.querySelector('#eventTitle').value.trim(),
    start: new Date(document.querySelector('#eventStart').value).toISOString(),
    end: new Date(document.querySelector('#eventEnd').value).toISOString(),
    color: document.querySelector('#eventCalendar').value,
    location: document.querySelector('#eventLocation').value.trim(),
    notes: document.querySelector('#eventNotes').value.trim(),
  }

  if (existing) Object.assign(existing, updated)
  else state.events.push(updated)
  persistAndRender()
})

document.querySelector('#createButton').addEventListener('click', () => openEventDialog())
document.querySelector('#closeDialog').addEventListener('click', () => dialog.close())
document.querySelector('#cancelEvent').addEventListener('click', () => dialog.close())
document.querySelector('#deleteEvent').addEventListener('click', () => {
  const id = document.querySelector('#eventId').value
  state.events = state.events.filter(event => event.id !== id)
  persistAndRender()
})

content.addEventListener('click', event => {
  const eventButton = event.target.closest('[data-event-id]')
  if (eventButton) {
    openEventDialog(state.events.find(item => item.id === eventButton.dataset.eventId))
    return
  }
  const dayCell = event.target.closest('.day-cell')
  if (dayCell) {
    openEventDialog(null, new Date(dayCell.dataset.date))
    return
  }
  const slot = event.target.closest('.time-slot')
  if (slot) {
    const date = new Date(slot.dataset.date)
    date.setHours(Number(slot.dataset.hour), 0, 0, 0)
    openEventDialog(null, date)
  }
})

document.querySelectorAll('[data-view]').forEach(button => {
  button.addEventListener('click', () => {
    state.view = button.dataset.view
    document.querySelectorAll('[data-view]').forEach(item => {
      item.classList.toggle('active', item === button)
    })
    render()
  })
})

document.querySelector('#todayButton').addEventListener('click', () => {
  state.date = new Date()
  state.miniDate = new Date()
  render()
})

function navigate(amount) {
  const date = state.date
  if (state.view === 'week') state.date = addDays(date, amount * 7)
  else if (state.view === 'day') state.date = addDays(date, amount)
  else state.date = new Date(date.getFullYear(), date.getMonth() + amount, 1)
  state.miniDate = new Date(state.date)
  render()
}

document.querySelector('#prevButton').addEventListener('click', () => navigate(-1))
document.querySelector('#nextButton').addEventListener('click', () => navigate(1))

document.querySelector('#miniPrev').addEventListener('click', () => {
  state.miniDate = new Date(state.miniDate.getFullYear(), state.miniDate.getMonth() - 1, 1)
  renderMiniCalendar()
})

document.querySelector('#miniNext').addEventListener('click', () => {
  state.miniDate = new Date(state.miniDate.getFullYear(), state.miniDate.getMonth() + 1, 1)
  renderMiniCalendar()
})

miniDays.addEventListener('click', event => {
  const button = event.target.closest('[data-mini-date]')
  if (!button) return
  state.date = new Date(button.dataset.miniDate)
  state.miniDate = new Date(state.date)
  render()
})

document.querySelectorAll('.calendars input').forEach(input => {
  input.addEventListener('change', render)
})

searchInput.addEventListener('input', () => {
  state.search = searchInput.value
  render()
})

function toggleExportMenu(event) {
  event.stopPropagation()
  exportMenu.hidden = !exportMenu.hidden
}

document.querySelector('#exportButton').addEventListener('click', toggleExportMenu)
document.querySelector('#mobileExportButton').addEventListener('click', toggleExportMenu)

document.addEventListener('click', event => {
  if (
    !event.target.closest('#exportMenu') &&
    !event.target.closest('#exportButton') &&
    !event.target.closest('#mobileExportButton')
  ) {
    exportMenu.hidden = true
  }
})

function download(name, text, type) {
  const bytes = new TextEncoder().encode(`\uFEFF${text}`)
  const url = URL.createObjectURL(new Blob([bytes], { type: `${type};charset=utf-8` }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function exportEvents(format) {
  const events = state.events.map(({ id, title, start, end, color, location, notes }) => ({
    id, title, start, end, color, location, notes,
  }))
  if (format === 'json') {
    download('calendar-events.json', JSON.stringify(events, null, 2), 'application/json')
    return
  }

  const escapeCsv = value => `"${String(value ?? '').replace(/"/g, '""')}"`
  const rows = [
    ['title', 'start', 'end', 'color', 'location', 'notes'],
    ...events.map(event => [event.title, event.start, event.end, event.color, event.location, event.notes]),
  ]
  download('calendar-events.csv', rows.map(row => row.map(escapeCsv).join(',')).join('\n'), 'text/csv')
}

exportMenu.addEventListener('click', event => {
  const button = event.target.closest('[data-format]')
  if (button) exportEvents(button.dataset.format)
  exportMenu.hidden = true
})

function openImportPicker() {
  exportMenu.hidden = true
  importJsonInput.value = ''
  importJsonInput.click()
}

document.querySelector('#importJsonButton').addEventListener('click', openImportPicker)
document.querySelector('#mobileImportButton').addEventListener('click', openImportPicker)

async function importEvents(file) {
  const parsed = JSON.parse((await file.text()).replace(/^\uFEFF/, ''))
  if (!Array.isArray(parsed)) throw new Error('The JSON file must contain an array of events.')

  const allowedColors = new Set(['#4f46e5', '#ec4899', '#14b8a6'])
  return parsed.map((event, index) => {
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
      throw new Error(`Event ${index + 1} is invalid.`)
    }
    if (typeof event.title !== 'string' || !event.title.trim()) {
      throw new Error(`Event ${index + 1} must have a title.`)
    }
    if (!event.start || Number.isNaN(new Date(event.start).getTime())) {
      throw new Error(`Event ${index + 1} must have a valid start date.`)
    }
    if (!event.end || Number.isNaN(new Date(event.end).getTime())) {
      throw new Error(`Event ${index + 1} must have a valid end date.`)
    }
    return {
      id: typeof event.id === 'string' && event.id ? event.id : crypto.randomUUID(),
      title: event.title.trim(),
      start: new Date(event.start).toISOString(),
      end: new Date(event.end).toISOString(),
      color: allowedColors.has(event.color) ? event.color : '#4f46e5',
      location: typeof event.location === 'string' ? event.location : '',
      notes: typeof event.notes === 'string' ? event.notes : '',
    }
  })
}

importJsonInput.addEventListener('change', async () => {
  const file = importJsonInput.files?.[0]
  if (!file) return
  try {
    const events = await importEvents(file)
    if (!window.confirm(`Replace the current calendar with ${events.length} imported event${events.length === 1 ? '' : 's'}?`)) return
    state.events = events
    saveEvents()
    render()
  } catch (error) {
    window.alert(`Could not import JSON: ${error.message}`)
  }
})

document.querySelector('#clearDataButton').addEventListener('click', () => {
  exportMenu.hidden = true
  if (!window.confirm('Clear all calendar events?')) return
  state.events = []
  state.search = ''
  searchInput.value = ''
  saveEvents()
  render()
})

render()
