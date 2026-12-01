const idPattern = /^[a-zA-Z0-9_-]{1,100}$/;

function validRecord(record) {
  return !!record && typeof record === 'object' && typeof record.id === 'string' && idPattern.test(record.id) &&
    typeof record.name === 'string' && record.name.trim().length > 0 && record.name.length <= 100 &&
    Number.isSafeInteger(record.created) && /^\d{4}-\d{2}-\d{2}$/.test(record.date);
}

export function journalData(input) {
  const validateList = (list, valid) => Array.isArray(list) && list.length <= 10000 && list.every(item => validRecord(item) && valid(item));
  const map = value => value && typeof value === 'object' && !Array.isArray(value);
  const nonNegative = value => Number.isFinite(value) && value >= 0;
  if (!validateList(input?.food, item => map(item.nutrients) && Object.values(item.nutrients).every(nonNegative) &&
      (item.grams == null || nonNegative(item.grams))) ||
      !validateList(input?.workout, item => ['kg', 'lb'].includes(item.unit) && Array.isArray(item.sets) &&
        item.sets.length <= 100 && item.sets.every(set => set && nonNegative(set.weight) && Number.isSafeInteger(set.reps) && set.reps > 0)) ||
      !validateList(input?.tasks, item => typeof item.completed === 'boolean') ||
      (input.profile != null && !map(input.profile))) throw new TypeError('The journal has information FitTrack couldn’t save.');
  return { food: input.food, workout: input.workout, tasks: input.tasks, profile: input.profile ?? null };
}
