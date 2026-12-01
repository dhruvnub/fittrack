const macroKeys = ['calories', 'protein', 'carbs', 'fat'];
const preparation = /\b(?:raw|cooked|steamed|boiled|baked|broiled|roasted|grilled|fried|sauteed)\b/g;
const foodForm = /\b(?:and|with|plain|fresh|slices?|florets?|cloves?|pieces?|chopped|diced)\b/g;
const cookingWords = new RegExp(preparation.source.replace('raw|', ''));
const distinguishingWords = /\b(?:breaded|battered|skinless|salted|unsalted|sweetened|unsweetened|fortified|enriched|dry|dried|dehydrated|canned|glutinous|sticky|parboiled|instant)\b/g;
const addedIngredients = /\b(?:with (?:added )?)(salt|sugar|oil|butter|fat|margarine)\b/g;
const foodWordAliases = {
  beans: 'bean', carrots: 'carrot', chickpeas: 'chickpea', eggs: 'egg', lentils: 'lentil',
  noodles: 'noodle', onions: 'onion', peas: 'pea', peppers: 'pepper', potatoes: 'potato', tomatoes: 'tomato',
};
const fold = text => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const rotiWord = /^(?:rotis?|chapatt?is?|chappatt?is?|phulkas?)$/;
const plainRotiWords = new Set([
  'a', 'and', 'or', 'one', 'two', 'three', 'four', 'five', 'piece', 'pieces', 'g', 'gram', 'grams',
  'small', 'medium', 'large', 'thin', 'plain', 'indian', 'homemade', 'cooked',
  'whole', 'wheat', 'wholemeal', 'atta', 'bread', 'flatbread', 'flatbreads', 'flat',
]);
const chickpeaName = /\b(?:chan+a|chickpeas?|garbanzo beans?|bengal gram)\b/;
const plainChickpeaWords = new Set([
  'boiled', 'cooked', 'plain', 'whole', 'chana', 'channa', 'chickpea', 'chickpeas',
  'garbanzo', 'bean', 'beans', 'bengal', 'gram', 'kabuli', 'white', 'with', 'without', 'salt',
]);
const namedReferences = [
  { names: ['puri', 'poori', 'plain puri', 'plain poori', 'पूरी'], query: 'puri', id: 2707714 },
  { names: ['aloo samosa', 'potato samosa', 'आलू समोसा'], query: 'samosa', id: 2708730, similar: true },
  { names: ['medu vada', 'medu wada', 'मेदू वड़ा', 'உளுந்து வடை'], query: 'vada', id: 2709130, similar: true },
  { names: ['dal tadka', 'tadka dal', 'दाल तड़का'], query: 'dal', id: 2707427, similar: true },
];

export function dishReference(name) {
  const key = name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  return namedReferences.find(({ names }) => names.includes(key));
}

export function cookedChickpeaSearch(name, description = name) {
  const text = fold(`${name} ${description}`);
  const words = text.match(/[a-z]+/g) ?? [];
  if (!/\b(?:boiled|cooked)\b/.test(text) || !chickpeaName.test(text) ||
      !words.every(word => plainChickpeaWords.has(word))) return null;
  return {
    query: 'boiled chickpeas',
    id: /\bwith salt\b/.test(text) && !/\bwithout salt\b/.test(text) ? 173799 : 173757,
  };
}

function cleanName(name) {
  return typeof name === 'string' ? name.trim().slice(0, 100) : '';
}

function cleanPortion(food) {
  const name = cleanName(food?.name);
  if (!name || !Number.isFinite(food.grams) || food.grams <= 0 || food.grams > 5000) return null;
  return { name, grams: food.grams };
}

export function normalizeScannedFood(food) {
  const portion = cleanPortion(food);
  if (!portion) return null;
  const ingredients = Array.isArray(food.ingredients) ? food.ingredients.slice(0, 6).map(item => {
    const ingredient = cleanPortion(item);
    return ingredient && { ...ingredient, lookup: cleanName(item.lookup) || ingredient.name };
  }).filter(Boolean) : [];
  return {
    ...portion,
    lookup: cleanName(food.lookup) || portion.name,
    ingredients,
  };
}

function foodWords(name) {
  let query = fold(name);
  if (/\beggs?\b/.test(query)) {
    query = query.replace(/\b(?:extra[-\s]+)?(?:small|medium|large|jumbo)\b/g, ' ')
      .replace(/\bchicken(?=\s+eggs?\b)/g, ' ');
  }
  const words = query.replace(preparation, ' ').replace(foodForm, ' ').match(/[a-z0-9]+/g) ?? [];
  return words.map(word => Object.hasOwn(foodWordAliases, word) ? foodWordAliases[word] : word);
}

function foodIdentity(name) {
  return [...new Set(foodWords(name))];
}

function bestMatch(name, candidates) {
  const query = fold(name);
  const identity = foodIdentity(name);
  if (!identity.length) return undefined;
  const cooked = cookingWords.test(query);
  const raw = /\braw\b/.test(query);
  const fried = /\bfried\b/.test(query);
  const methods = (query.match(preparation) ?? []).filter(method => method !== 'cooked');
  const modifiers = query.match(distinguishingWords) ?? [];
  const additions = new Set([...query.matchAll(addedIngredients)].map(([, ingredient]) => ingredient));
  const pizzaComponent = query.match(/\bpizza\s+(crust|dough)\b/)?.[1];
  const ranked = [];
  for (const candidate of candidates) {
    const candidateName = fold(candidate.name);
    const words = foodIdentity(candidate.name);
    const alternatives = candidateName.split(',')[0].split(/\bor\b/).map(foodIdentity);
    if (pizzaComponent && !alternatives.some(words => words.includes(pizzaComponent))) continue;
    const parts = candidateName.match(preparation) ?? [];
    if (!identity.every(word => words.includes(word))) continue;
    if (!alternatives.some(words => words.length && words.every(word => identity.includes(word)))) continue;
    if (cooked && !cookingWords.test(candidateName)) continue;
    if (raw && (!parts.includes('raw') || cookingWords.test(candidateName))) continue;
    if (fried !== parts.includes('fried')) continue;
    if (!methods.every(method => parts.includes(method))) continue;
    if ((candidateName.match(distinguishingWords) ?? []).some(word => !modifiers.includes(word))) continue;
    const candidateAdditions = [...new Set([...candidateName.matchAll(addedIngredients)].map(([, ingredient]) => ingredient))];
    if (candidateAdditions.length !== additions.size || !candidateAdditions.every(word => additions.has(word))) continue;
    if (cooked && parts.includes('raw')) continue;
    if (!cooked && !raw && parts.length) continue;
    if (identity.includes('skin') && /\b(?:skin not eaten|skinless)\b/.test(candidateName)) continue;
    if (!macroKeys.every(key => Number.isFinite(candidate.nutrients[key]))) continue;
    if (/\bno (?:cheese|meat|sauce)\b/.test(candidateName) && /\b(?:cheese|meat|sauce)\b/.test(query)) continue;
    const extras = words.filter(word => !identity.includes(word));
    const plain = /\b(?:no added fat|without salt|plain)\b/.test(candidateName);
    const uncertain = /\b(?:as ingredient|ns as to)\b/.test(candidateName);
    const completeness = Object.values(candidate.nutrients).filter(Number.isFinite).length;
    const score = extras.length - (plain ? 2 : 0) + (uncertain ? 2 : 0) - completeness / 100;
    ranked.push({ candidate, score });
  }
  ranked.sort((a, b) => a.score - b.score);
  return ranked[0]?.candidate;
}

function getSearchQuery(name) {
  const query = fold(name);
  const [method] = query.match(preparation) ?? [];
  return [...foodIdentity(name), method].filter(Boolean).join(' ');
}

async function findFood(item, lookup) {
  const chickpeas = cookedChickpeaSearch(item.name, item.lookup);
  if (chickpeas) {
    const match = (await lookup(chickpeas.query)).find(candidate =>
      candidate.id === chickpeas.id && macroKeys.every(key => Number.isFinite(candidate.nutrients[key])));
    if (match) return match;
  }
  const requestedName = item.lookup;
  const queries = [...new Set([
    getSearchQuery(requestedName), fold(requestedName), foodIdentity(requestedName).join(' '),
  ].filter(Boolean))];
  for (const query of queries) {
    const match = bestMatch(requestedName, await lookup(query));
    if (match) return match;
  }
  if (fold(item.name) !== fold(requestedName) && !fold(requestedName).match(preparation) &&
      !fold(requestedName).match(distinguishingWords) && !fold(requestedName).match(addedIngredients)) {
    return bestMatch(item.name, await lookup(getSearchQuery(item.name) || item.name));
  }
  return undefined;
}

async function findPlainRoti({ name, lookup: description }, lookup) {
  const words = [name, description].flatMap(text => fold(text).match(/[a-z]+/g) ?? []);
  if (!words.some(word => rotiWord.test(word)) ||
      !words.every(word => rotiWord.test(word) || plainRotiWords.has(word))) return;

  // Use catalog entries for plain chapati rather than unrelated flatbreads.
  const wholeWheat = words.includes('wholemeal') || words.includes('atta') ||
    (words.includes('whole') && words.includes('wheat'));
  const id = wholeWheat ? 174075 : 2707713;
  return (await lookup(wholeWheat ? 'chapati whole wheat' : 'roti')).find(candidate =>
    candidate.id === id && macroKeys.every(key => Number.isFinite(candidate.nutrients[key])));
}

function combineIngredients(ingredients, matches) {
  const weight = ingredients.reduce((sum, ingredient) => sum + ingredient.grams, 0);
  const keys = new Set(matches.flatMap(match => Object.keys(match?.nutrients ?? {})));
  const nutrients = {};
  for (const key of keys) {
    if (!matches.every(match => Number.isFinite(match?.nutrients[key]))) continue;
    nutrients[key] = ingredients.reduce((sum, ingredient, index) =>
      sum + matches[index].nutrients[key] * ingredient.grams / weight, 0);
  }
  return nutrients;
}

export async function estimatePhotoNutrition(food, search, findRecipe = () => undefined) {
  const requests = new Map();
  let searchError;
  function lookup(query) {
    if (!requests.has(query)) requests.set(query, search(query).catch(error => {
      searchError = error;
      return [];
    }));
    return requests.get(query);
  }
  const reference = dishReference(food.name);
  // Use an exact curated record first. A comparable dish is a last resort after ingredients.
  const referenceMatch = async () => (await lookup(reference.query)).find(candidate =>
    candidate.id === reference.id && macroKeys.every(key => Number.isFinite(candidate.nutrients[key])));
  if (reference && !reference.similar) {
    const match = await referenceMatch();
    if (match) return { source: 'database', name: match.name, fdcId: match.id, nutrients: match.nutrients };
  }
  const direct = await findFood(food, lookup);
  if (direct) {
    return { source: 'database', name: direct.name, fdcId: direct.id, nutrients: direct.nutrients };
  }
  if (reference?.similar) {
    const match = await referenceMatch();
    if (match) return { source: 'similar', name: match.name, fdcId: match.id, nutrients: match.nutrients };
  }
  if (food.ingredients.length) {
    const matches = await Promise.all(food.ingredients.map(ingredient =>
      findRecipe(ingredient.name) ?? findFood(ingredient, lookup)));
    const nutrients = combineIngredients(food.ingredients, matches);
    if (macroKeys.every(key => Number.isFinite(nutrients[key]))) {
      return {
        source: 'recipe', name: food.name, nutrients,
        ingredients: food.ingredients.map(ingredient => ingredient.name),
      };
    }
  }
  const roti = await findPlainRoti(food, lookup);
  if (roti) return { source: 'similar', name: roti.name, fdcId: roti.id, nutrients: roti.nutrients };
  if (searchError) throw searchError;
  return { source: 'unavailable', name: food.name, nutrients: {} };
}
