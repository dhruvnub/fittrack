import { animateFoodPanel, animateTaskCheck, animateTaskEntry, initializeInterface, renderEnergy, showScreen } from './interface.jsx';
import { initializeProfile, isProfile, profileGoals } from './profile.js';
import { calorieTarget, targetMode } from './calorie-target.js';
import { nutrientTargets } from './nutrient-targets.js';
import { accountFetch, cloudMode, getProfileAccountName, initializeAccount, saveProfileAccountName, syncJournal } from './account.js';
import { journalData } from './journal-data.js';

const $ = id => document.getElementById(id);
const nutrition = [
  ['calories', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g'],
  ['fiber', 'Fiber', 'g'], ['sodium', 'Sodium', 'mg'], ['potassium', 'Potassium', 'mg'],
  ['calcium', 'Calcium', 'mg'], ['iron', 'Iron', 'mg'], ['magnesium', 'Magnesium', 'mg'],
  ['vitaminC', 'Vitamin C', 'mg'], ['vitaminD', 'Vitamin D', 'µg'], ['vitaminB12', 'Vitamin B12', 'µg'],
  ['phosphorus', 'Phosphorus', 'mg'], ['zinc', 'Zinc', 'mg'], ['vitaminA', 'Vitamin A', 'µg RAE'],
  ['vitaminE', 'Vitamin E', 'mg'], ['vitaminK', 'Vitamin K', 'µg'],
  ['folateDfe', 'Folate (DFE)', 'µg DFE'], ['folate', 'Folate (total)', 'µg'],
];
const exerciseGroups = [
  ['Chest and shoulders', [
    { name: 'Bench press', reps: 8 },
    { name: 'Incline dumbbell press', reps: 10 },
    { name: 'Overhead press', reps: 8 },
    { name: 'Dumbbell lateral raise', reps: 12 },
    { name: 'Push-up', reps: 10, bodyweight: true },
    { name: 'Dip', reps: 8, bodyweight: true },
  ]],
  ['Back', [
    { name: 'Deadlift', reps: 5 },
    { name: 'Barbell row', reps: 8 },
    { name: 'Dumbbell row', reps: 10 },
    { name: 'Lat pulldown', reps: 10 },
    { name: 'Seated cable row', reps: 10 },
    { name: 'Pull-up', reps: 5, bodyweight: true },
  ]],
  ['Legs and glutes', [
    { name: 'Barbell squat', reps: 8 },
    { name: 'Leg press', reps: 10 },
    { name: 'Romanian deadlift', reps: 8 },
    { name: 'Dumbbell lunge', reps: 10 },
    { name: 'Hip thrust', reps: 10 },
    { name: 'Leg extension', reps: 12 },
    { name: 'Leg curl', reps: 12 },
    { name: 'Calf raise', reps: 12 },
  ]],
  ['Arms and core', [
    { name: 'Dumbbell curl', reps: 10 },
    { name: 'Hammer curl', reps: 10 },
    { name: 'Triceps pushdown', reps: 12 },
    { name: 'Overhead triceps extension', reps: 12 },
    { name: 'Crunch', reps: 12, bodyweight: true },
    { name: 'Hanging knee raise', reps: 10, bodyweight: true },
  ]],
];
const popularExerciseNames = ['Bench press', 'Barbell squat', 'Lat pulldown', 'Leg press', 'Deadlift', 'Dumbbell curl'];
const foodForm = $('food-form');
const labelForm = $('label-review');
const labelUnits = { g: 'g', ml: 'mL', serving: 'servings', package: 'packages' };
const foodMethodButtons = [...document.querySelectorAll('[data-food-method]')];
const workoutForm = $('workout-form');
const storageKey = 'fittrack-journal-v1';
const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const number = value => numberFormat.format(value);
let journal = { food: [], workout: [], tasks: [], profile: null };
let observedTaskToday;
let foodEdit;
let workoutEdit;
let match;
let lookupRequest = 0;
let mealRequest = 0;
let scannedFoods = [];
let reviewedFood;
const nutritionLookups = new Set();
let reading;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, action, className) {
  const node = element('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function notice(id, message = '') {
  $(id).textContent = message;
  $(id).hidden = !message;
}

function localDate(offset = 0) {
  const now = new Date();
  if (offset) now.setDate(now.getDate() + offset);
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

function loadJournal() {
  const stored = JSON.parse(localStorage.getItem(storageKey) ?? '{"food":[],"workout":[]}');
  if (!Array.isArray(stored.food) || !Array.isArray(stored.workout) ||
      (stored.tasks !== undefined && !Array.isArray(stored.tasks))) throw new Error('Invalid journal');
  return { ...stored, tasks: stored.tasks ?? [], profile: isProfile(stored.profile) ? stored.profile : null };
}

function saveJournal(update, waitForSync = false) {
  if (cloudMode) {
    try { journal = update(journal); }
    catch { notice('storage-error', 'This journal entry changed. Try again.'); return false; }
    render();
    const saved = syncJournal(journal);
    return waitForSync ? saved : true;
  }
  try {
    const latest = update(loadJournal());
    localStorage.setItem(storageKey, JSON.stringify(latest));
    journal = latest;
  } catch {
    notice('storage-error', 'FitTrack couldn’t save your changes on this device. Try again.');
    return false;
  }
  notice('storage-error');
  render();
  return true;
}

function changeJournal(type, update) {
  return saveJournal(latest => ({ ...latest, [type]: update(latest[type]) }));
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validNutritionProfile(profile) {
  return isObject(profile) && ['database', 'similar', 'recipe', 'indian-recipe', 'photo', 'estimate', 'unavailable', 'label'].includes(profile.source) &&
    typeof profile.name === 'string' && isObject(profile.nutrients) &&
    Object.values(profile.nutrients).every(value => value === null || (Number.isFinite(value) && value >= 0));
}

function showRoute() {
  const requested = location.hash.slice(1);
  const route = ['today', 'food', 'workout', 'tasks'].includes(requested) ? requested : 'today';
  for (const view of document.querySelectorAll('.screen')) view.hidden = view.id !== route;
  for (const link of document.querySelectorAll('.tabs a')) {
    if (link.hash === `#${route}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  $('date-label').hidden = route === 'tasks';
  $('journal-tools-footer').hidden = route === 'today' || !document.body.classList.contains('account-ready');
  if (route === 'tasks') refreshTaskDay();
  renderHeading();
  showScreen($(route));
}

function inputField(label, name, { min = 0, max, step = 'any', required = false } = {}) {
  const wrapper = element('label', label);
  const input = element('input');
  Object.assign(input, { type: 'number', name, min, step, required, inputMode: step === 1 ? 'numeric' : 'decimal' });
  if (max !== undefined) input.max = max;
  wrapper.append(input);
  return wrapper;
}

function dayEntries(type) {
  return journal[type].filter(entry => entry.date === $('date').value)
    .sort((a, b) => b.created - a.created);
}

function loggedNutrients(entry) {
  const profile = entry.nutritionProfile;
  if (['photo', 'estimate'].includes(profile?.source) || (profile?.source === 'recipe' && profile.partial)) return {};
  return entry.nutrients;
}

function renderNutrition(foods) {
  const entries = foods.map(loggedNutrients);
  const totals = nutrition.map(([key]) => {
    const values = entries.map(nutrients => nutrients[key]).filter(Number.isFinite);
    return values.length ? values.reduce((sum, value) => sum + value, 0) : foods.length ? null : 0;
  });
  const calorieGoal = calorieTarget(journal.profile);
  const targets = nutrientTargets(journal.profile, calorieGoal);
  renderDailyProfile(totals[0], calorieGoal);
  const rows = nutrition.slice(1).map(([key, label, unit], index) => {
    const value = totals[index + 1];
    const row = element('div');
    const amount = element('dd');
    if (value === null) {
      const dash = element('span', '—');
      dash.setAttribute('aria-hidden', 'true');
      amount.append(dash, element('span', 'Unavailable', 'sr-only'));
    } else {
      amount.append(number(value), element('small', ` ${unit}`));
    }
    const goal = targets[key];
    if (index < 3 && goal > 0) {
      amount.append(element('small', ` / ${number(goal)} ${unit}`, 'macro-goal'));
      const progress = element('progress', undefined, `macro-progress macro-progress-${key}`);
      progress.max = goal;
      progress.value = value ?? 0;
      progress.setAttribute('aria-label', `${label} progress toward daily target`);
      progress.setAttribute('aria-valuetext', value === null ? 'Logged amount unavailable' :
        `${number(value)} of ${number(goal)} grams`);
      amount.append(progress);
      row.append(element('dt', label), amount);
      return row;
    }
    if (index >= 3 && goal !== undefined) {
      const label = key === 'sodium' ? 'Limit' : 'Goal';
      amount.append(element('small', `${label} ${number(goal)} ${unit}`, 'nutrient-target'));
    }
    row.append(element('dt', label), amount);
    return row;
  });
  $('macros').replaceChildren(...rows.slice(0, 3));
  $('micros').replaceChildren(...rows.slice(3));
  notice('micronutrient-context', targets.fiber === undefined
    ? 'Add your age in Profile for adult reference targets.'
    : 'General adult reference targets. Needs differ during pregnancy and breastfeeding.');
  const incomplete = entries.some(nutrients => nutrition.some(([key]) =>
    key !== 'folate' && !Number.isFinite(nutrients[key])));
  notice('partial', [
    incomplete && 'Some nutrient values are missing. Daily totals may be incomplete.',
    foods.some((food, index) => Object.keys(entries[index]).length &&
      (food.portionEstimated || ['database', 'recipe', 'similar', 'indian-recipe'].includes(food.nutritionProfile?.source)))
      && 'Daily totals include estimates.',
  ].filter(Boolean).join(' '));
}

function renderDailyProfile(calories, target) {
  const profile = journal.profile;
  $('daily-profile').hidden = !profile;
  $('calorie-target').hidden = target === null;
  if (profile) {
    $('daily-goal').textContent = profileGoals[profile.goal];
    $('daily-weight').textContent = `${number(profile.weight)} ${profile.unit}`;
    $('daily-profile-edit').textContent = target === null ? 'Set calorie target' : 'Calorie settings';
  }
  if (target === null) {
    $('energy-label').textContent = 'Calories logged';
    renderEnergy(calories, number);
    return;
  }
  const logged = calories ?? 0;
  const difference = Math.round(target - logged);
  $('energy-label').textContent = difference < 0 ? 'Calories above target' : 'Calories remaining';
  renderEnergy(calories === null ? null : Math.abs(difference), number);
  const label = targetMode(profile) === 'auto' ? 'estimated target' : 'target';
  $('calorie-target-label').textContent = `${number(target)} kcal ${label}`;
  $('calorie-target-track').setAttribute('aria-valuemax', target);
  $('calorie-target-track').setAttribute('aria-valuenow', Math.min(logged, target));
  $('calorie-target-track').setAttribute('aria-valuetext', calories === null ? 'Logged calories unavailable' :
    `${number(logged)} of ${number(target)} calories`);
  $('calorie-target-fill').style.transform = `scaleX(${Math.min(logged / target, 1)})`;
  $('calorie-target-status').textContent = calories === null ? 'Logged calories unavailable' : `${number(calories)} kcal logged`;
}

const setText = (set, unit) => `${number(set.weight)} ${unit} × ${set.reps}`;
function foodMacros(values) {
  const macros = element('dl', undefined, 'food-macros');
  for (const [key, label, unit] of nutrition.slice(0, 4)) {
    const amount = element('dd');
    const value = values[key];
    if (Number.isFinite(value)) amount.append(number(value), element('small', ` ${unit}`));
    else {
      const dash = element('span', '—');
      dash.setAttribute('aria-hidden', 'true');
      amount.append(dash, element('span', 'Unavailable', 'sr-only'));
    }
    const item = element('div');
    item.append(element('dt', label), amount);
    macros.append(item);
  }
  return macros;
}

function foodEstimate(profile, portionEstimated) {
  switch (profile?.source) {
    case 'label': return 'From package label';
    case 'indian-recipe':
    case 'recipe': return profile.partial ? 'Incomplete recipe' : 'Estimated nutrition';
    case 'database': return 'Estimated nutrition';
    case 'similar': return 'Similar food estimate';
    case 'photo':
    case 'estimate': return 'Nutrition needs updating';
    default: return portionEstimated ? 'Estimated portion' : '';
  }
}

function appendFoodNutrition(row, values, profile, portion, portionEstimated, nutritionError) {
  const estimate = foodEstimate(profile, portionEstimated);
  if (portion || estimate) {
    const meta = element('div', undefined, 'food-row-meta');
    if (portion) meta.append(element('span', portion));
    if (estimate) meta.append(element('span', estimate, 'food-estimate'));
    row.append(meta);
  }
  row.append(foodMacros(values), foodNutrientDetails(values, profile, nutritionError));
}

function entryRow(entry, type, actions) {
  const food = type === 'food';
  const row = element('li', undefined, food ? 'food-row' : undefined);
  row.append(element('strong', entry.name));
  if (food) {
    const portion = entry.labelPortion ? labelAmount(entry.labelPortion) :
      entry.grams && `${number(entry.grams)} g${entry.portionEstimated ? ' estimated' : ''}`;
    appendFoodNutrition(row, loggedNutrients(entry), entry.nutritionProfile, portion, entry.portionEstimated);
  } else {
    row.append(element('p', entry.sets.map(set => setText(set, entry.unit)).join(', '), 'muted'));
  }
  if (actions) {
    const controls = element('div', undefined, 'actions');
    if (food && canFillFoodNutrition(entry)) {
      const fill = button('Fill nutrition', () => fillFoodNutrition(entry));
      fill.disabled = nutritionLookups.has(entry.id);
      controls.append(fill);
    }
    controls.append(button('Edit', () => food ? editFood(entry) : editWorkout(entry)), button('Delete', () => {
      if (!confirm(`Delete ${entry.name} from this day?`)) return;
      if (changeJournal(type, items => items.filter(item => item.id !== entry.id))) {
        if (foodEdit === entry.id) resetFood();
        if (workoutEdit === entry.id) resetWorkout();
      }
    }));
    row.append(controls);
  }
  return row;
}

function renderList(id, rows, empty) {
  $(id).replaceChildren(...(rows.length ? rows : [element('li', empty, 'muted')]));
}

function renderHeading() {
  const titleByRoute = { food: 'Food', workout: 'Workouts', tasks: 'To-do' };
  const route = Object.keys(titleByRoute).find(id => !$(id).hidden);
  const day = (route === 'tasks' ? $('task-date') : $('date')).value;
  const date = new Date(`${day}T12:00:00`);
  const title = titleByRoute[route] ?? (day === localDate() ? 'Today' :
    new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date));
  $('heading').textContent = title;
  $('heading').classList.toggle('long-heading', title.length > 7);
  notice('day-caption',
    new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(date));
}

function render() {
  renderHeading();
  const foods = dayEntries('food');
  const workouts = dayEntries('workout');
  renderNutrition(foods);
  renderList('food-log', foods.map(entry => entryRow(entry, 'food', true)), 'No food logged for this day.');
  renderList('workout-log', workouts.map(entry => entryRow(entry, 'workout', true)), 'No exercises logged for this day.');
  const activity = [...foods.map(entry => ({ entry, type: 'food' })), ...workouts.map(entry => ({ entry, type: 'workout' }))]
    .sort((a, b) => b.entry.created - a.entry.created);
  notice('activity-count', activity.length ? `${activity.length} ${activity.length === 1 ? 'entry' : 'entries'}` : '');
  renderList('activity', activity.map(({ entry, type }) => entryRow(entry, type)), 'Log food or a workout to start this day’s journal.');
  const names = [...new Set(journal.workout.map(entry => entry.name))];
  $('exercises').replaceChildren(...names.map(name => Object.assign(element('option'), { value: name })));
  previousWorkout();
  renderTasks();
}

function taskToggleId(task) {
  return `task-toggle-${task.id}`;
}

function taskRow(task) {
  const row = element('li', undefined, 'task-row');
  const label = element('label', undefined, 'task-check');
  const checkbox = Object.assign(element('input', undefined, 'task-input'), {
    type: 'checkbox', id: taskToggleId(task), checked: task.completed,
  });
  const mark = element('span', undefined, 'task-mark');
  mark.setAttribute('aria-hidden', 'true');
  checkbox.addEventListener('change', () => {
    const checked = checkbox.checked;
    if (!changeJournal('tasks', tasks => tasks.map(entry =>
      entry.id === task.id ? { ...entry, completed: checked } : entry))) {
      checkbox.checked = task.completed;
      return;
    }
    const current = $(taskToggleId(task));
    if (current) {
      current.focus({ preventScroll: true });
      animateTaskCheck(current.nextElementSibling, checked);
    }
  });
  const remove = button('Remove', () => {
    if (confirm(`Remove ${task.name}?`) &&
        changeJournal('tasks', tasks => tasks.filter(entry => entry.id !== task.id))) {
      $('task-name').focus({ preventScroll: true });
    }
  }, 'task-remove');
  remove.setAttribute('aria-label', `Remove ${task.name}`);
  label.append(checkbox, mark, element('span', task.name, 'task-name'));
  row.append(label, remove);
  return row;
}

function renderTasks() {
  const date = $('task-date').value;
  const tasks = journal.tasks.filter(task => task.date === date).sort((a, b) => a.created - b.created);
  const completed = tasks.filter(task => task.completed).length;
  $('tasks-today').setAttribute('aria-pressed', String(date === localDate()));
  $('tasks-tomorrow').setAttribute('aria-pressed', String(date === localDate(1)));
  const progress = $('task-progress');
  progress.hidden = !tasks.length;
  progress.setAttribute('aria-valuemax', tasks.length);
  progress.setAttribute('aria-valuenow', completed);
  $('task-progress-fill').style.transform = `scaleX(${tasks.length ? completed / tasks.length : 0})`;
  notice('task-count', tasks.length ? `${completed} of ${tasks.length} complete` : '');
  renderList('task-list', tasks.map(taskRow), 'Add a task to start this day’s list.');
}

function selectTaskDate(date) {
  $('task-date').value = date;
  notice('task-status');
  renderHeading();
  renderTasks();
}

function refreshTaskDay() {
  const today = localDate();
  if (today === observedTaskToday) return;
  const selected = $('task-date').value;
  selectTaskDate(selected === observedTaskToday ? today : selected);
  observedTaskToday = today;
}

function addTask(event) {
  event.preventDefault();
  const name = $('task-name').value.trim();
  if (!name) return notice('task-status', 'Enter a task to add.');
  const task = newRecord({ name, completed: false }, $('task-date').value);
  if (changeJournal('tasks', tasks => [...tasks, task])) {
    $('task-name').value = '';
    notice('task-status', 'Task added.');
    const row = $(taskToggleId(task))?.closest('li');
    if (row) animateTaskEntry(row);
  }
}

function resetFood() {
  foodForm.reset();
  foodEdit = undefined;
  reviewedFood = undefined;
  match = undefined;
  lookupRequest++;
  $('lookup').disabled = false;
  $('matches').replaceChildren();
  $('food-title').textContent = 'Add food yourself';
  $('save-food').textContent = 'Save food';
  $('cancel-food').hidden = true;
  $('serving-confirmation').hidden = true;
  $('nutrient-note').textContent = 'Enter nutrient values for the portion you ate.';
  notice('food-status');
  notice('lookup-status');
}

function editFood(entry) {
  resetFood();
  $('manual-food').open = true;
  foodEdit = entry.id;
  foodForm.elements.foodName.value = entry.name;
  foodForm.elements.grams.value = entry.grams ?? '';
  const nutrients = loggedNutrients(entry);
  for (const [key] of nutrition) foodForm.elements[key].value = nutrients[key] ?? '';
  $('serving-confirmation').hidden = !entry.portionEstimated;
  if (validNutritionProfile(entry.nutritionProfile) && !['unavailable', 'label'].includes(entry.nutritionProfile.source) &&
      nutrients === entry.nutrients) {
    match = entry.nutritionProfile;
    setServingNote();
  } else if (entry.nutritionProfile?.source === 'label') {
    $('nutrient-note').textContent = 'These amounts are for the portion you logged.';
  }
  $('food-title').textContent = 'Edit food';
  $('save-food').textContent = 'Save changes';
  $('cancel-food').hidden = false;
  foodForm.elements.foodName.focus();
}

function newRecord(data, date) {
  const created = Date.now();
  return { ...data, id: `${created}-${Math.random().toString(36).slice(2)}`, date, created };
}

function saveRecord(type, id, data) {
  if (id && !journal[type].some(entry => entry.id === id)) {
    notice('storage-error', 'This entry was removed in another tab. Cancel the edit to continue.');
    return false;
  }
  const previous = journal[type].find(entry => entry.id === id);
  const record = previous ? { ...previous, ...data } : newRecord(data, $('date').value);
  return changeJournal(type, entries => {
    if (id && !entries.some(entry => entry.id === id)) throw new Error('Entry was deleted');
    return [...entries.filter(entry => entry.id !== record.id), record];
  });
}

function enteredNutrients(form) {
  return Object.fromEntries(nutrition.map(([key]) =>
    [key, form.elements[key].valueAsNumber]).filter(([, value]) => Number.isFinite(value)));
}

foodForm.addEventListener('submit', event => {
  event.preventDefault();
  if ($('save-food').disabled) return;
  const name = foodForm.elements.foodName.value.trim();
  if (!name) return notice('food-status', 'Enter a food name.');
  const nutrients = enteredNutrients(foodForm);
  const grams = foodForm.elements.grams.valueAsNumber;
  if (match && !Number.isFinite(grams) && !Object.keys(nutrients).length) {
    return notice('food-status', 'Enter the serving weight in grams to calculate the nutrients.');
  }
  const portionEstimated = Number.isFinite(grams) && !$('serving-confirmation').hidden &&
    !foodForm.elements.weighedServing.checked;
  const scaled = match ? portionNutrients(match.nutrients, grams) : {};
  const servingGrams = Number.isFinite(grams) ? grams : null;
  const previous = journal.food.find(entry => entry.id === foodEdit);
  const sameLabelValues = previous?.nutritionProfile?.source === 'label' && previous.grams === servingGrams &&
    nutrition.every(([key]) => previous.nutrients[key] === nutrients[key]);
  const nutritionProfile = sameLabelValues ? previous.nutritionProfile :
    match && servingGrams !== null && nutrition.every(([key]) => scaled[key] === nutrients[key]) ? match : null;
  const labelPortion = previous?.labelPortion && previous.grams === servingGrams ? previous.labelPortion : null;
  if (saveRecord('food', foodEdit, { name, grams: servingGrams, nutrients, nutritionProfile, portionEstimated, labelPortion })) {
    if (reviewedFood && scannedFoods.includes(reviewedFood)) {
      scannedFoods = scannedFoods.filter(food => food !== reviewedFood);
      renderScannedFoods();
      notice('photo-status', scannedFoods.length ? 'Food saved. You can log or review the remaining foods.' : 'All suggested foods are saved.');
    }
    resetFood();
    notice('food-status', 'Food saved.');
  }
});

async function api(path, options) {
  const response = await accountFetch(path, options).catch(() => {
    throw new Error('Couldn’t connect. Check your connection and try again.');
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Something went wrong. Try again.');
  return data;
}

function startReading() {
  reading?.abort();
  reading = new AbortController();
  $('cancel-reading').hidden = false;
  return reading;
}

function endReading(controller) {
  if (reading !== controller) return;
  reading = undefined;
  $('cancel-reading').hidden = true;
}

function portionNutrients(per100g, grams) {
  if (!Number.isFinite(grams) || grams <= 0) return {};
  return scaleNutrients(per100g, grams / 100);
}

function scaleNutrients(values, ratio) {
  return Object.fromEntries(Object.entries(values)
    .filter(([, value]) => Number.isFinite(value))
    .map(([key, value]) => [key, Number((value * ratio).toFixed(4))]));
}

function applyServing() {
  if (!match) return;
  const nutrients = portionNutrients(match.nutrients, foodForm.elements.grams.valueAsNumber);
  for (const [key] of nutrition) foodForm.elements[key].value = nutrients[key] ?? '';
  setServingNote();
}

function setServingNote() {
  $('nutrient-note').textContent = `${nutritionDescription(match)} Enter the weight you ate to calculate the nutrients.`;
}

function nutritionDescription(profile, nutritionError) {
  if (nutritionError) return 'Nutrition lookup is temporarily unavailable. Try food search again.';
  if (profile?.source === 'label') return 'Values read from the package label and checked before saving.';
  if (profile?.source === 'database') return `Estimated using ${profile.name}.`;
  if (profile?.source === 'indian-recipe') return `Estimated from the standard recipe for ${profile.name} in the Indian Nutrient Databank.`;
  if (profile?.source === 'similar') return `Estimated using a similar food, ${profile.name}.`;
  if (profile?.source === 'recipe') return profile.partial
    ? 'Some ingredient amounts were missing. Update this food to include it in your totals.'
    : 'Estimated from the likely ingredients and their amounts. Values vary with the recipe.';
  if (['photo', 'estimate'].includes(profile?.source)) return 'Update this food using a search result or the package label.';
  return 'No reliable nutrition match found. Try a more specific dish name or enter values from the recipe or label.';
}

async function foodMatches(name) {
  const { foods } = await api(`/api/foods?q=${encodeURIComponent(name)}`);
  return foods;
}

async function lookupFood() {
  const name = foodForm.elements.foodName.value.trim();
  if (!name) return notice('lookup-status', 'Enter a food name to search.');
  const request = ++lookupRequest;
  $('lookup').disabled = true;
  $('matches').replaceChildren();
  notice('lookup-status', 'Looking for foods…');
  try {
    const foods = await foodMatches(name);
    if (request !== lookupRequest) return;
    notice('lookup-status', foods.length ? 'Choose the result that matches your food and its preparation.' : 'No matches. Try a shorter food name or enter values manually.');
    for (const food of foods) {
      const row = element('li');
      row.append(button(food.source === 'similar' ? `${food.name} (similar food)` : food.name, () => {
        match = {
          ...(food.source === 'indian-recipe' ? { source: food.source, recipeId: food.id } :
            { source: food.source === 'similar' ? 'similar' : 'database', fdcId: food.id }),
          name: food.name, nutrients: food.nutrients,
        };
        applyServing();
        $('matches').replaceChildren();
        notice('lookup-status', 'Match applied. Review the serving and nutrients.');
        foodForm.elements.grams.focus();
      }, 'result'));
      $('matches').append(row);
    }
  } catch (error) {
    if (request === lookupRequest) notice('lookup-status', error.message);
  } finally {
    if (request === lookupRequest) $('lookup').disabled = false;
  }
}

async function jpeg(file, maxEdge = 1300, quality = 0.8) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function selectFoodMethod(selected) {
  for (const control of foodMethodButtons) {
    const active = control === selected;
    control.setAttribute('aria-pressed', String(active));
    $(control.dataset.foodMethod).hidden = !active;
  }
  $('meal-results').hidden = selected.dataset.foodMethod === 'label-scan';
  animateFoodPanel($(selected.dataset.foodMethod));
}

function validLabelPortion(portion) {
  return isObject(portion) && Object.hasOwn(labelUnits, portion.unit) &&
    Number.isFinite(portion.amount) && portion.amount >= 0.001 && portion.amount <= 20000;
}

function labelAmount({ amount, unit }) {
  const name = amount === 1 && (unit === 'package' || unit === 'serving') ? unit : labelUnits[unit];
  return `${number(amount)} ${name}`;
}

function labelServingNutrients() {
  const { basis, eaten, unit } = labelForm.elements;
  const serving = { amount: eaten.valueAsNumber, unit: unit.value };
  if (!validLabelPortion(serving) || !basis.value || !basis.validity.valid) return null;
  return { serving, nutrients: scaleNutrients(enteredNutrients(labelForm), serving.amount / basis.valueAsNumber) };
}

function updateLabelPortion() {
  const { unit } = labelForm.elements;
  const suffix = { g: ' (g)', ml: ' (mL)', serving: ' (servings)', package: ' (packages)' }[unit.value] ?? '';
  $('label-eaten-label').firstElementChild.textContent = `Amount eaten${suffix}`;
  const result = labelServingNutrients();
  const amounts = result && nutrition.slice(0, 4).flatMap(([key, label, unit]) =>
    Number.isFinite(result.nutrients[key]) ? [`${label} ${number(result.nutrients[key])} ${unit}`] : []);
  notice('label-portion', amounts?.length ? `For the amount you ate · ${amounts.join(' · ')}` : '');
}

async function analyzeLabel(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const controller = startReading();
  const inputs = [$('label-camera'), $('label-upload')];
  for (const input of inputs) input.disabled = true;
  $('save-label').disabled = true;
  $('label-photo-actions').setAttribute('aria-busy', 'true');
  notice('label-status', 'Reading the label…');
  try {
    const image = await jpeg(file, 1920, 0.86).catch(() => null);
    if (controller.signal.aborted) return;
    if (!image) throw new Error('Couldn’t open that photo. Try a different one.');
    const { name, basis, nutrients } = await api('/api/label', {
      signal: controller.signal, method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image }),
    });
    labelForm.reset();
    labelForm.elements.foodName.value = name;
    labelForm.elements.basis.value = basis?.amount ?? '';
    labelForm.elements.unit.value = basis?.unit ?? '';
    for (const [key] of nutrition) labelForm.elements[key].value = nutrients[key] ?? '';
    $('label-other-details').open = false;
    updateLabelPortion();
    notice('label-status');
    labelForm.hidden = false;
    if (!$('label-scan').hidden) {
      animateFoodPanel(labelForm);
      $('label-heading').focus();
    }
  } catch (error) {
    if (!controller.signal.aborted) notice('label-status', error.message);
  } finally {
    $('label-photo-actions').removeAttribute('aria-busy');
    $('save-label').disabled = false;
    for (const input of inputs) input.disabled = false;
    endReading(controller);
  }
}

function closeLabelReview() {
  labelForm.reset();
  labelForm.hidden = true;
  notice('label-portion');
}

labelForm.addEventListener('submit', event => {
  event.preventDefault();
  if ($('save-label').disabled) return;
  const name = labelForm.elements.foodName.value.trim();
  const result = labelServingNutrients();
  if (!name) return notice('label-status', 'Enter a food name.');
  if (!result || !Object.keys(result.nutrients).length) return notice('label-status', 'Enter at least one value from the label.');
  const { serving, nutrients } = result;
  if (saveRecord('food', undefined, {
    name, grams: serving.unit === 'g' ? serving.amount : null, nutrients, labelPortion: serving,
    nutritionProfile: { source: 'label', name, nutrients },
  })) {
    closeLabelReview();
    notice('label-status', `${name} added to your food log.`);
    $('label-upload').focus({ preventScroll: true });
  }
});

function lookupNutrition(food, signal) {
  return api('/api/photo/nutrition', {
    signal, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(food),
  });
}

function canFillFoodNutrition(entry) {
  return Number.isFinite(entry.grams) && entry.grams > 0 && entry.grams <= 5000 &&
    !Object.keys(entry.nutrients).length && (!entry.nutritionProfile || entry.nutritionProfile.source === 'unavailable');
}

async function fillFoodNutrition(entry) {
  if (nutritionLookups.has(entry.id)) return;
  nutritionLookups.add(entry.id);
  render();
  notice('food-log-status', `Looking for nutrition for ${entry.name}…`);
  try {
    const profile = await lookupNutrition({ name: entry.name, grams: entry.grams });
    if (!validNutritionProfile(profile) || profile.source === 'unavailable') {
      notice('food-log-status', 'No matching nutrition found. Use Edit to search or add the values yourself.');
      return;
    }
    const nutrients = portionNutrients(profile.nutrients, entry.grams);
    let updated = false;
    const saved = changeJournal('food', foods => foods.map(food => {
      if (food.id !== entry.id || food.name !== entry.name || food.grams !== entry.grams ||
          !canFillFoodNutrition(food) || foodEdit === food.id) return food;
      updated = true;
      return { ...food, nutrients, nutritionProfile: profile };
    }));
    if (saved) notice('food-log-status', updated ? `Added nutrition for ${entry.name}.` :
      'The entry changed or is open for editing. Close the edit and try again if needed.');
    else notice('food-log-status', 'FitTrack couldn’t save the nutrition. Try again.');
  } catch (error) {
    notice('food-log-status', error.message);
  } finally {
    nutritionLookups.delete(entry.id);
    render();
  }
}

async function enrichScannedFood(food, signal) {
  const { name, grams } = food;
  try {
    const profile = await lookupNutrition(food, signal);
    return { name, grams, profile: validNutritionProfile(profile) ? profile : null };
  } catch {
    return { name, grams, profile: null, nutritionError: true };
  }
}

function reviewScannedFood(food) {
  if (foodForm.elements.foodName.value && !confirm('Replace the current food form with this suggestion?')) return;
  resetFood();
  $('manual-food').open = true;
  reviewedFood = food;
  foodForm.elements.foodName.value = food.name;
  foodForm.elements.grams.value = food.grams;
  $('serving-confirmation').hidden = false;
  match = food.profile?.source === 'unavailable' ? null : food.profile;
  if (match) applyServing();
  else $('nutrient-note').textContent = nutritionDescription(match, food.nutritionError);
  foodForm.elements.grams.focus();
}

function foodNutrientDetails(values, profile, nutritionError) {
  const details = element('details', undefined, 'food-nutrient-details');
  details.append(element('summary', 'Vitamins, minerals, and fiber'));
  if (profile || !Object.keys(values).length) {
    details.append(element('p', nutritionDescription(profile, nutritionError), 'muted'));
  }
  const amounts = element('dl', undefined, 'scan-nutrients');
  for (const [key, label, unit] of nutrition.slice(4)) {
    const item = element('div');
    const text = Number.isFinite(values[key]) ? `${number(values[key])} ${unit}` : 'Unavailable';
    item.append(element('dt', label), element('dd', text));
    amounts.append(item);
  }
  details.append(amounts);
  if (Array.isArray(profile?.ingredients) && profile.ingredients.length) {
    details.append(element('p', `Likely ingredients: ${profile.ingredients.join(', ')}.`, 'muted'));
  }
  return details;
}

function renderScannedFoods() {
  $('photo-log-actions').hidden = !scannedFoods.length;
  $('suggestions').replaceChildren(...scannedFoods.map(food => {
    const row = element('li', undefined, 'scan-food food-row');
    const values = portionNutrients(food.profile?.nutrients ?? {}, food.grams);
    row.append(element('h3', food.name));
    appendFoodNutrition(row, values, food.profile, `${number(food.grams)} g estimated`, true, food.nutritionError);
    row.append(button(`Review ${food.name}`, () => reviewScannedFood(food), 'result'));
    return row;
  }));
}

function logScannedFoods() {
  if (!scannedFoods.length) return;
  const date = $('date').value;
  const records = scannedFoods.map(({ name, grams, profile }) => newRecord({
    name, grams, nutrients: portionNutrients(profile?.nutrients ?? {}, grams), nutritionProfile: profile, portionEstimated: true,
  }, date));
  if (!changeJournal('food', entries => [...entries, ...records])) {
    notice('photo-status', 'Foods could not be saved. Try again.');
    return;
  }
  if (scannedFoods.includes(reviewedFood)) resetFood();
  scannedFoods = [];
  renderScannedFoods();
  const missing = records.filter(record => !Object.keys(record.nutrients).length).length;
  const saved = `Saved ${records.length} ${records.length === 1 ? 'food' : 'foods'} for ${date}.`;
  notice('photo-status', missing ? `${saved} Nutrition is unavailable for ${missing}. You can edit those in Food log.` : saved);
}

function startMealAnalysis(message, logButtonLabel) {
  const request = ++mealRequest;
  scannedFoods = [];
  $('log-photo').textContent = logButtonLabel;
  renderScannedFoods();
  notice('photo-status', message);
  return request;
}

async function showMealResults(request, foods, emptyMessage, signal) {
  if (request !== mealRequest || signal.aborted) return;
  if (!foods.length) return notice('photo-status', emptyMessage);
  notice('photo-status', 'Finding nutrition values…');
  const enriched = await Promise.all(foods.map(food => enrichScannedFood(food, signal)));
  if (request !== mealRequest || signal.aborted) return;
  scannedFoods = enriched;
  renderScannedFoods();
  notice('photo-status', 'Serving sizes are estimates. Review to enter a weighed portion, or log the suggestions as shown.');
}

async function analyzeMealDescription(event) {
  event.preventDefault();
  const submit = $('analyze-meal');
  const input = $('meal-description');
  if (submit.disabled) return;
  const description = input.value.trim();
  if (!description) return notice('photo-status', 'Describe what you ate, with amounts if you remember.');
  const controller = startReading();
  const request = startMealAnalysis('Reading your meal…', 'Save all foods');
  submit.disabled = true;
  input.readOnly = true;
  input.blur();
  try {
    const { foods } = await api('/api/meal', {
      signal: controller.signal, method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description }),
    });
    await showMealResults(request, foods, 'Add the food names and any amounts you remember, then try again.', controller.signal);
  } catch (error) {
    if (request === mealRequest && !controller.signal.aborted) notice('photo-status', error.message);
  } finally {
    submit.disabled = false;
    input.readOnly = false;
    endReading(controller);
  }
}

async function analyzePhoto(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const controller = startReading();
  const context = $('meal-context').value.trim();
  const request = startMealAnalysis('Opening photo…', 'Save all foods');
  try {
    const image = await jpeg(file).catch(() => { throw new Error('Couldn’t open that photo. Try a different one.'); });
    if (request !== mealRequest || controller.signal.aborted) return;
    notice('photo-status', 'Reading your photo…');
    const { foods } = await api('/api/photo', {
      signal: controller.signal, method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image, context }),
    });
    await showMealResults(request, foods, 'No food identified. Try another photo or log it manually.', controller.signal);
  } catch (error) {
    if (request === mealRequest && !controller.signal.aborted) notice('photo-status', error.message);
  } finally {
    endReading(controller);
  }
}

function updateSets() {
  const rows = [...$('sets').children];
  for (const [index, row] of rows.entries()) {
    row.querySelector('legend').textContent = `Set ${index + 1}`;
    const remove = row.querySelector('.remove-set');
    remove.hidden = rows.length === 1;
    remove.setAttribute('aria-label', `Remove set ${index + 1}`);
    for (const control of row.querySelectorAll('[data-adjustment]')) {
      control.setAttribute('aria-label', `${control.dataset.adjustment} for set ${index + 1}`);
    }
  }
}

function setControl(label, name, value, { min = 0, step = 'any', increment }) {
  const field = inputField(label, name, { min, step, max: 10000, required: true });
  const input = field.querySelector('input');
  input.value = value ?? '';
  field.classList.add('set-input');
  const controls = element('div', undefined, 'set-control');
  const adjust = direction => {
    const amount = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : name === 'reps' ? min - 1 : min;
    const next = Math.min(10000, Math.max(min, amount + direction * increment()));
    input.value = Number(next.toFixed(4));
  };
  const decrease = button('−', () => adjust(-1));
  const increase = button('+', () => adjust(1));
  decrease.dataset.adjustment = `Decrease ${label.toLowerCase()}`;
  increase.dataset.adjustment = `Increase ${label.toLowerCase()}`;
  controls.append(field, decrease, increase);
  return controls;
}

function addSet(set, focus = false) {
  const row = element('fieldset', undefined, 'set');
  const weight = setControl('Weight', 'weight', set?.weight, {
    increment: () => workoutForm.elements.unit.value === 'kg' ? 2.5 : 5,
  });
  const reps = setControl('Reps', 'reps', set?.reps, { min: 1, step: 1, increment: () => 1 });
  row.append(element('legend'), weight, reps, button('Remove set', () => {
    const next = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    updateSets();
    next?.querySelector('input').focus();
  }, 'remove-set'));
  $('sets').append(row);
  updateSets();
  if (focus) weight.querySelector('input').focus();
}

function lastWorkout() {
  const name = workoutForm.elements.exercise.value.trim().toLowerCase();
  return journal.workout.filter(entry => entry.id !== workoutEdit &&
    entry.date <= $('date').value && entry.name.toLowerCase() === name)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created)[0];
}

function previousWorkout() {
  const last = lastWorkout();
  notice('previous', last ? `Previous (${last.date}): ${last.sets.map(set => setText(set, last.unit)).join(', ')}` : '');
}

function showSets(sets) {
  $('sets').replaceChildren();
  for (const set of sets) addSet(set);
}

function normalizeExerciseName(name) {
  return name.toLowerCase().trim().replace(/[-\s]+/g, ' ');
}

function filterExerciseTemplates() {
  const words = normalizeExerciseName($('template-search').value).split(' ').filter(Boolean);
  const category = $('template-filters').querySelector('[aria-pressed="true"]')?.dataset.category;
  let found = false;
  for (const group of $('template-list').children) {
    let visible = false;
    for (const option of group.querySelectorAll('button')) {
      const name = normalizeExerciseName(option.textContent);
      option.hidden = Boolean(category && group.dataset.category !== category) ||
        !words.every(word => name.includes(word));
      if (!option.hidden) visible = true;
    }
    group.hidden = !visible;
    if (visible) found = true;
  }
  $('template-empty').hidden = found;
}

function selectTemplateCategory(active) {
  for (const control of $('template-filters').children) {
    control.setAttribute('aria-pressed', String(control === active));
  }
  filterExerciseTemplates();
}

function closeTemplatePicker(choice = 'Browse all exercises') {
  $('exercise-template').open = false;
  $('template-choice').textContent = choice;
  $('template-search').value = '';
  selectTemplateCategory($('template-filters').firstElementChild);
}

function loadExerciseTemplate(template) {
  workoutForm.elements.exercise.value = template.name;
  const last = lastWorkout();
  if (last) workoutForm.elements.unit.value = last.unit;
  const starter = { reps: template.reps, weight: template.bodyweight ? 0 : '' };
  showSets(last?.sets ?? [starter, starter, starter]);
  notice('workout-status');
  previousWorkout();
  closeTemplatePicker(template.name);
  $('template-choice').focus({ preventScroll: true });
}

function resetWorkout() {
  const unit = workoutForm.elements.unit.value;
  workoutForm.reset();
  workoutForm.elements.unit.value = unit;
  workoutEdit = undefined;
  $('workout-title').textContent = 'Log exercise';
  $('exercise-template-field').hidden = false;
  closeTemplatePicker();
  $('cancel-workout').hidden = true;
  showSets([undefined]);
  previousWorkout();
  notice('workout-status');
}

function editWorkout(entry) {
  resetWorkout();
  workoutEdit = entry.id;
  workoutForm.elements.exercise.value = entry.name;
  workoutForm.elements.unit.value = entry.unit;
  showSets(entry.sets);
  $('workout-title').textContent = 'Edit exercise';
  $('exercise-template-field').hidden = true;
  $('cancel-workout').hidden = false;
  previousWorkout();
  workoutForm.elements.exercise.focus();
}

workoutForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = workoutForm.elements.exercise.value.trim();
  if (!name) return notice('workout-status', 'Enter an exercise name.');
  const sets = [...$('sets').children].map(row => ({
    weight: row.querySelector('[name=weight]').valueAsNumber,
    reps: row.querySelector('[name=reps]').valueAsNumber,
  }));
  if (saveRecord('workout', workoutEdit, { name, sets, unit: workoutForm.elements.unit.value })) {
    resetWorkout();
    notice('workout-status', 'Exercise saved.');
  }
});

for (const [index, [key, label, unit]] of nutrition.entries()) {
  const group = index < 4 ? 'macro-fields' : 'micro-fields';
  $(group).append(inputField(`${label} (${unit})`, key, { max: 1000000 }));
  $(`label-${group}`).append(inputField(`${label} (${unit})`, key, { max: 1000000 }));
}
$('date').value = localDate();
observedTaskToday = localDate();
$('task-date').value = observedTaskToday;
try {
  if (!cloudMode) journal = loadJournal();
} catch {
  notice('storage-error', 'FitTrack couldn’t open your saved journal on this device.');
}
$('date').addEventListener('change', () => {
  if (!$('date').value || !$('date').validity.valid) $('date').value = localDate();
  if (foodEdit) resetFood();
  if (workoutEdit) resetWorkout();
  notice('food-log-status');
  render();
});
window.addEventListener('hashchange', showRoute);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshTaskDay();
});
$('tasks-today').addEventListener('click', () => selectTaskDate(localDate()));
$('tasks-tomorrow').addEventListener('click', () => selectTaskDate(localDate(1)));
$('task-date').addEventListener('change', () => {
  const field = $('task-date');
  selectTaskDate(field.value && field.validity.valid ? field.value : localDate());
});
$('task-form').addEventListener('submit', addTask);
window.addEventListener('storage', event => {
  if (cloudMode) return;
  if (event.key !== storageKey && event.key !== null) return;
  try {
    journal = loadJournal();
    render();
  } catch {
    notice('storage-error', 'Your saved journal could not be loaded.');
  }
});
for (const id of ['camera', 'upload']) $(id).addEventListener('change', analyzePhoto);
$('cancel-reading').addEventListener('click', () => {
  if (!reading) return;
  reading.abort();
  endReading(reading);
  mealRequest++;
  notice('photo-status', 'Reading canceled.');
  notice('label-status', 'Reading canceled.');
});
for (const id of ['label-camera', 'label-upload']) $(id).addEventListener('change', analyzeLabel);
for (const control of foodMethodButtons) control.addEventListener('click', () => {
  if (control.getAttribute('aria-pressed') !== 'true') selectFoodMethod(control);
});
labelForm.addEventListener('input', updateLabelPortion);
$('cancel-label').addEventListener('click', () => {
  closeLabelReview();
  notice('label-status');
  $('label-upload').focus();
});
$('meal-form').addEventListener('submit', analyzeMealDescription);
$('log-photo').addEventListener('click', logScannedFoods);
$('lookup').addEventListener('click', lookupFood);
$('cancel-food').addEventListener('click', resetFood);
$('cancel-workout').addEventListener('click', resetWorkout);
$('add-set').addEventListener('click', () => {
  const last = $('sets').lastElementChild;
  const weight = last.querySelector('[name=weight]').valueAsNumber;
  const reps = last.querySelector('[name=reps]').valueAsNumber;
  addSet(Number.isFinite(weight) && Number.isFinite(reps) ? { weight, reps } : undefined, true);
});
foodForm.elements.grams.addEventListener('input', applyServing);
foodForm.elements.foodName.addEventListener('input', () => {
  lookupRequest++;
  $('lookup').disabled = false;
  $('matches').replaceChildren();
  notice('lookup-status');
  if (match) {
    match = undefined;
    for (const [key] of nutrition) foodForm.elements[key].value = '';
    $('nutrient-note').textContent = 'Enter nutrient values for the portion you ate.';
  }
});
const exerciseTemplates = exerciseGroups.flatMap(([, exercises]) => exercises);
for (const name of popularExerciseNames) {
  const template = exerciseTemplates.find(exercise => exercise.name === name);
  $('popular-exercises').append(button(name, () => loadExerciseTemplate(template)));
}
for (const label of ['All', ...exerciseGroups.map(([group]) => group)]) {
  const filter = button(label, () => selectTemplateCategory(filter));
  filter.dataset.category = label === 'All' ? '' : label;
  filter.setAttribute('aria-pressed', String(label === 'All'));
  $('template-filters').append(filter);
}
for (const [label, exercises] of exerciseGroups) {
  const group = element('div', undefined, 'template-group');
  group.dataset.category = label;
  group.append(element('h3', label), ...exercises.map(template =>
    button(template.name, () => loadExerciseTemplate(template))));
  $('template-list').append(group);
}
$('template-search').addEventListener('input', filterExerciseTemplates);
$('template-search').addEventListener('keydown', event => {
  if (event.key === 'Enter') event.preventDefault();
});
workoutForm.elements.exercise.addEventListener('input', () => {
  if ($('template-choice').textContent !== workoutForm.elements.exercise.value) {
    $('template-choice').textContent = 'Browse all exercises';
  }
  previousWorkout();
});
addSet();
initializeInterface();
function openJournal(saved) {
  journal = { ...saved, profile: isProfile(saved.profile) ? saved.profile : null };
  render();
  showRoute();
  initializeProfile({
    getProfile: () => journal.profile,
    saveProfile: profile => saveJournal(current => ({ ...current, profile }), true),
    showToday: () => { location.hash = 'today'; },
    accountName: cloudMode ? { read: getProfileAccountName, save: saveProfileAccountName } : undefined,
  });
  api('/api/features').then(features => {
    if (!features.photo && mealRequest === 0) {
      for (const id of ['meal-form', 'meal-photo', 'label-scan', 'meal-privacy']) $(id).hidden = true;
      for (const control of foodMethodButtons) control.hidden = true;
      $('meal-results').hidden = false;
      $('manual-food').open = true;
      notice('photo-status', 'Photo and text tools are unavailable. You can still add food yourself.');
    }
    if (!features.lookup) $('lookup').hidden = true;
  }).catch(() => {});
}

async function importJournal(file) {
  let incoming;
  try {
    if (file) {
      if (file.size > 750000) throw new Error();
      const data = JSON.parse(await file.text());
      if (data.format !== 'fittrack-backup' || data.version !== 1) throw new Error();
      incoming = data.entries;
    } else incoming = loadJournal();
    incoming = journalData({ ...incoming, tasks: incoming.tasks ?? [] });
  } catch {
    throw new Error('Choose a valid FitTrack journal.');
  }
  const merge = key => {
    const byId = new Map(journal[key].map(entry => [entry.id, entry]));
    for (const entry of incoming[key] ?? []) if (!byId.has(entry.id)) byId.set(entry.id, entry);
    return [...byId.values()];
  };
  const merged = {
    food: merge('food'), workout: merge('workout'), tasks: merge('tasks'),
    profile: journal.profile ?? (isProfile(incoming.profile) ? incoming.profile : null),
  };
  journal = journalData(merged);
  render();
  if (await syncJournal(journal)) {
    notice('journal-tools-status', 'Journal entries imported.');
  }
}

if (cloudMode) void initializeAccount({ onJournal: openJournal, importJournal, makeJpeg: jpeg });
else openJournal(journal);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
