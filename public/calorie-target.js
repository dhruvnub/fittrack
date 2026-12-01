export const activityFactors = {
  sedentary: 1.4,
  light: 1.55,
  moderate: 1.7,
  high: 1.9,
};

export const positiveInteger = value => Number.isSafeInteger(value) && value > 0;

export function targetMode(profile) {
  return profile?.targetMode ?? (profile?.maintenance ? 'manual' : 'auto');
}

export function estimateCalorieNeeds(profile) {
  if (!Number.isInteger(profile?.age) || profile.age < 20 || profile.age > 78 ||
      !Number.isFinite(profile.height) || profile.height <= 0 ||
      !Number.isFinite(profile.weight) || profile.weight <= 0 ||
      !['male', 'female'].includes(profile.sex) || !['kg', 'lb'].includes(profile.unit) ||
      !Object.hasOwn(activityFactors, profile.activity)) return null;
  const kilograms = profile.unit === 'lb' ? profile.weight * 0.45359237 : profile.weight;
  const sexConstant = profile.sex === 'male' ? 5 : -161;
  // Mifflin–St Jeor resting expenditure, scaled by usual physical activity.
  const resting = 10 * kilograms + 6.25 * profile.height - 5 * profile.age + sexConstant;
  const maintenance = Math.round(resting * activityFactors[profile.activity]);
  if (!positiveInteger(maintenance)) return null;
  const bmi = kilograms / (profile.height / 100) ** 2;
  return { maintenance, bmi };
}

export function calorieTarget(profile) {
  const mode = targetMode(profile);
  if (!profile || mode === 'none') return null;
  if (mode === 'manual') {
    if (!positiveInteger(profile.maintenance)) return null;
    if (profile.goal === 'maintain') return profile.maintenance;
    if (!positiveInteger(profile.adjustment)) return null;
    const direction = profile.goal === 'bulk' ? 1 : -1;
    const target = profile.maintenance + direction * profile.adjustment;
    return positiveInteger(target) ? target : null;
  }

  const estimate = estimateCalorieNeeds(profile);
  if (!estimate) return null;
  const { maintenance, bmi } = estimate;
  // Conservative defaults for automatic targets. Manual targets remain user-supplied.
  const minimum = profile.sex === 'male' ? 1500 : 1200;
  if (maintenance < minimum) return null;
  if (profile.goal === 'bulk') return maintenance + 300;
  if (profile.goal === 'maintain') return maintenance;
  if (bmi < 18.5 || maintenance <= minimum) return null;
  const deficit = Math.min(250, Math.round(maintenance * 0.1));
  return Math.max(maintenance - deficit, minimum);
}
