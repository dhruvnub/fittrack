export function nutrientTargets(profile, calorieGoal) {
  const targets = {};
  if (Number.isSafeInteger(calorieGoal) && calorieGoal > 0) {
    targets.protein = Math.round(calorieGoal * 0.20 / 4);
    targets.carbs = Math.round(calorieGoal * 0.50 / 4);
    targets.fat = Math.round(calorieGoal * 0.30 / 9);
  }

  const { age, sex } = profile ?? {};
  if (!Number.isSafeInteger(age) || age < 19 || !['male', 'female'].includes(sex)) return targets;

  // Adult dietary reference intakes for the nutrients FitTrack tracks.
  const male = sex === 'male';
  return {
    ...targets,
    fiber: age <= 50 ? (male ? 38 : 25) : (male ? 30 : 21),
    sodium: 2300,
    potassium: male ? 3400 : 2600,
    calcium: age > (male ? 70 : 50) ? 1200 : 1000,
    iron: male || age > 50 ? 8 : 18,
    magnesium: age <= 30 ? (male ? 400 : 310) : (male ? 420 : 320),
    vitaminA: male ? 900 : 700,
    vitaminC: male ? 90 : 75,
    vitaminD: age > 70 ? 20 : 15,
    vitaminE: 15,
    vitaminK: male ? 120 : 90,
    vitaminB12: 2.4,
    phosphorus: 700,
    zinc: male ? 11 : 8,
    folateDfe: 400,
  };
}
