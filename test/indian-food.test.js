import assert from 'node:assert/strict';
import test from 'node:test';
import { createIndianFoodSearch } from '../indian-food.js';
import { handleApi } from '../api.js';
import { estimatePhotoNutrition, normalizeScannedFood } from '../photo-nutrition.js';

const nutrients = { calories: 100, protein: 4, carbs: 13, fat: 3, iron: 0.5 };
const catalog = createIndianFoodSearch([
  { id: 'ASC098', name: 'Potato parantha/paratha (Aloo ka parantha/paratha)', nutrients },
  { id: 'ASC100', name: 'Cauliflower parantha/paratha (Phoolgobhi ka parantha/paratha)', nutrients },
  { id: 'ASC107', name: 'Poori', nutrients: { ...nutrients, calories: 738, fat: 78 } },
  { id: 'ASC144', name: 'Idli', nutrients },
  { id: 'ASC147', name: 'Semolina dosa (Suji/Rava dosa)', nutrients },
  { id: 'BFP148', name: 'Plain dosa', nutrients },
  { id: 'ASC474', name: 'Dhokla', nutrients },
  { id: 'BFP439', name: 'Khaman (dhokla)', nutrients },
  { id: 'OSR142', name: 'Split bengal gram dal (Channa dal)', nutrients },
]);

test('resolves regional names without confusing variants and raw ingredients', () => {
  assert.equal(catalog.exact('2 pieces of idly').id, 'ASC144');
  assert.equal(catalog.exact('இட்லி').id, 'ASC144');
  assert.equal(catalog.exact('डोसा').id, 'BFP148');
  assert.equal(catalog.exact('rava dosa').id, 'ASC147');
  assert.equal(catalog.exact('suji'), undefined);
  assert.equal(catalog.exact('raw rice'), undefined);
  assert.equal(catalog.exact('चना दाल').id, 'OSR142');
  assert.equal(catalog.exact('boiled kala chana'), undefined);
  assert.equal(catalog.exact('dhokla').id, 'ASC474');
  assert.deepEqual(catalog.search('dhokla').map(row => row.id), ['ASC474', 'BFP439']);
});

test('matches common paratha spellings and serving counts without changing the filling', () => {
  for (const name of ['aloo paratha', '2 aaloo ka paranthas', 'आलू का पराठा',
    'potato paratha', 'aloo paratha (potato-stuffed flatbread)']) {
    assert.equal(catalog.exact(name).id, 'ASC098');
    assert.equal(catalog.search(name)[0].id, 'ASC098');
  }
  assert.equal(catalog.exact('gobi paratha').id, 'ASC100');
  assert.equal(catalog.exact('kerala parotta'), undefined);
  assert.equal(catalog.exact('cheese aloo paratha'), undefined);
});

test('serves an attributed recipe for existing-entry repair and manual search', async () => {
  const origin = 'https://fittrack.test';
  const response = await handleApi(new Request(origin + '/api/photo/nutrition', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'aloo paratha', grams: 300, lookup: 'Indian wheat flatbread with potato filling' }),
  }), {}, catalog);
  assert.deepEqual(await response.json(), {
    source: 'indian-recipe', name: 'Potato parantha/paratha (Aloo ka parantha/paratha)', recipeId: 'ASC098', nutrients,
  });
  const search = await handleApi(new Request(origin + '/api/foods?q=rava%20dosa'), {}, catalog);
  assert.equal((await search.json()).foods[0].id, 'ASC147');
});

test('uses a reviewed reference when an Indian recipe has extreme fat values', async () => {
  assert.equal(catalog.exact('puri'), undefined);
  assert.deepEqual(catalog.search('puri'), []);
  const response = await estimatePhotoNutrition(normalizeScannedFood({ name: 'puri', grams: 60 }),
    async query => query === 'puri' ? [{ id: 2707714, name: 'Bread, puri', nutrients }] : [], catalog.exact);
  assert.equal(response.fdcId, 2707714);
  assert.equal(response.source, 'database');
});

test('combines Indian and USDA ingredients without adding missing nutrients', async () => {
  const food = normalizeScannedFood({
    name: 'idli salad', grams: 200, ingredients: [{ name: 'idli', grams: 100 }, { name: 'raw tomato', grams: 100 }],
  });
  const result = await estimatePhotoNutrition(food, async query => query === 'tomato raw' ? [
    { id: 1, name: 'Tomatoes, raw', nutrients: { calories: 20, protein: 1, carbs: 4, fat: 0 } },
  ] : [], catalog.exact);
  assert.equal(result.source, 'recipe');
  assert.deepEqual(result.nutrients, { calories: 60, protein: 2.5, carbs: 8.5, fat: 1.5 });
});

test('does not use a pizza with toppings to estimate plain crust', async () => {
  const food = normalizeScannedFood({ name: 'wheat pizza crust', grams: 100 });
  const result = await estimatePhotoNutrition(food, async () => [
    { id: 1, name: 'Pizza, cheese, whole wheat thick crust', nutrients },
  ], catalog.exact);
  assert.equal(result.source, 'unavailable');
});
