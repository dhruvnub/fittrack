import { animateProfileOpening, animateProfileStep } from './interface.jsx';
import { activityFactors, calorieTarget, estimateCalorieNeeds, positiveInteger, targetMode } from './calorie-target.js';

export const profileGoals = {
  bulk: 'Bulk',
  maintain: 'Maintain',
  lose: 'Lose fat',
};

const stepTitles = ['Sex', 'Age', 'Current bodyweight', 'Your goal', 'Daily nutrition targets'];
const introKey = 'fittrack-opening-v1';
const dismissalKey = 'fittrack-profile-dismissed';
const positive = value => Number.isFinite(value) && value > 0;

export function isProfile(profile) {
  return profile !== null && typeof profile === 'object' &&
    ['male', 'female'].includes(profile.sex) &&
    positive(profile.weight) && ['kg', 'lb'].includes(profile.unit) &&
    Object.hasOwn(profileGoals, profile.goal) &&
    (profile.maintenance == null || positiveInteger(profile.maintenance)) &&
    (profile.adjustment == null || positiveInteger(profile.adjustment)) &&
    (profile.targetMode == null || ['auto', 'manual', 'none'].includes(profile.targetMode)) &&
    (profile.age == null || (positiveInteger(profile.age) && profile.age >= 19)) &&
    (profile.height == null || positive(profile.height)) &&
    (profile.activity == null || Object.hasOwn(activityFactors, profile.activity));
}

function hasFlag(getStorage, key) {
  try {
    return getStorage().getItem(key) === '1';
  } catch {
    return false;
  }
}

function setFlag(getStorage, key) {
  try {
    getStorage().setItem(key, '1');
  } catch {
    // The wizard can still close for this visit.
  }
}

export function initializeProfile({ getProfile, saveProfile, showToday, accountName }) {
  const $ = id => document.getElementById(id);
  const dialog = $('profile-dialog');
  const form = $('profile-form');
  const { firstName, lastName, sex, weight, unit, goal, maintenance, adjustment, age, height, activity } = form.elements;
  const mode = form.elements.targetMode;
  const steps = [...form.querySelectorAll('[data-profile-step]')];
  let step = 0;
  let editing = false;
  let onboarding = false;
  const next = $('profile-next');

  function showError(message = '') {
    $('profile-error').textContent = message;
    $('profile-error').hidden = !message;
  }

  function activityDetails() {
    return {
      age: age.validity.valid && positiveInteger(age.valueAsNumber) ? age.valueAsNumber : null,
      height: height.validity.valid && positive(height.valueAsNumber) ? height.valueAsNumber : null,
      activity: Object.hasOwn(activityFactors, activity.value) ? activity.value : null,
    };
  }

  function draftProfile(targets) {
    return { sex: sex.value, weight: weight.valueAsNumber, unit: unit.value, goal: goal.value, ...targets };
  }

  function updateTargetControls() {
    $('profile-auto-target').hidden = mode.value !== 'auto';
    $('profile-manual-target').hidden = mode.value !== 'manual';
    const needsAdjustment = goal.value === 'bulk' || goal.value === 'lose';
    $('profile-adjustment-label').hidden = !needsAdjustment;
    $('profile-adjustment-name').textContent = goal.value === 'bulk' ? 'Daily surplus (kcal)' : 'Daily deficit (kcal)';

    const preview = $('profile-target-preview');
    const draft = draftProfile({ ...activityDetails(), targetMode: 'auto' });
    const estimate = mode.value === 'auto' && isProfile(draft) ? estimateCalorieNeeds(draft) : null;
    const target = estimate && calorieTarget(draft);
    let message = '';
    if (estimate) {
      message = target
        ? `Estimated maintenance ${estimate.maintenance.toLocaleString()} kcal/day. Daily target ${target.toLocaleString()} kcal.`
        : 'For these details, use a target from your care team or save without a calorie target.';
    }
    if (preview.textContent !== message) preview.textContent = message;
    preview.hidden = !message;
  }

  function showStep(index) {
    step = index;
    for (const [position, section] of steps.entries()) section.hidden = position !== index;
    $('profile-progress').textContent = `Step ${index + 1} of ${steps.length}`;
    $('profile-heading').textContent = stepTitles[index];
    $('profile-next').textContent = index === steps.length - 1 ? 'Save profile' : 'Continue';
    $('profile-back').hidden = index === 0;
    updateTargetControls();
    showError();
    dialog.scrollTop = 0;
    $('profile-heading').focus({ preventScroll: true });
    animateProfileStep(steps[index]);
  }

  function openProfile(settings = false) {
    editing = settings;
    const profile = getProfile();
    form.reset();
    if (accountName) {
      const name = accountName.read();
      firstName.value = name.firstName;
      lastName.value = name.lastName;
    }
    if (profile) {
      sex.value = profile.sex;
      weight.value = profile.weight;
      unit.value = profile.unit;
      goal.value = profile.goal;
      maintenance.value = profile.maintenance ?? '';
      adjustment.value = profile.adjustment ?? '';
      mode.value = targetMode(profile);
      age.value = profile.age ?? '';
      height.value = profile.height ?? '';
      activity.value = profile.activity ?? '';
    }
    $('profile-dismiss').textContent = editing || profile ? 'Close' : 'Set up later';
    $('profile-dismiss').hidden = onboarding;
    $('site-opening').hidden = true;
    $('profile-setup').hidden = false;
    $('profile-name-fields').hidden = !editing || !accountName;
    $('profile-account-controls').hidden = !editing || !accountName;
    dialog.classList.toggle('profile-edit-mode', editing);
    $('profile-progress').hidden = editing;
    for (const section of steps) section.querySelector('legend').classList.toggle('sr-only', !editing);
    if (!dialog.open) dialog.showModal();
    if (!editing) return showStep(0);

    for (const section of steps) section.hidden = false;
    $('profile-heading').textContent = onboarding ? 'Set up your profile' : 'Your profile';
    next.textContent = onboarding ? 'Save and continue' : 'Save profile';
    $('profile-back').hidden = true;
    updateTargetControls();
    showError();
    dialog.scrollTop = 0;
    $('profile-heading').focus({ preventScroll: true });
  }

  function dismiss() {
    if (onboarding || next.disabled) return;
    if (!getProfile()) setFlag(() => localStorage, dismissalKey);
    dialog.close();
  }

  function readTargetInputs() {
    const details = activityDetails();
    if (mode.value === 'auto') {
      if (details.age === null || details.age < 20 || details.age > 78) {
        throw new Error('Enter your age between 20 and 78, or choose another target method.');
      }
      if (details.height === null) throw new Error('Enter your height in centimetres.');
      if (!details.activity) throw new Error('Choose your usual activity level.');
      return { ...details, targetMode: 'auto', maintenance: null, adjustment: null };
    }
    if (age.validity.badInput || (age.value !== '' && details.age === null)) {
      throw new Error('Enter a whole-number age of 19 or older, or leave age blank.');
    }
    if (mode.value === 'none') return { ...details, targetMode: 'none', maintenance: null, adjustment: null };
    const maintenanceValue = maintenance.value === '' ? null : maintenance.valueAsNumber;
    const adjustmentValue = goal.value === 'maintain' || adjustment.value === '' ? null : adjustment.valueAsNumber;
    if (maintenanceValue !== null && !positiveInteger(maintenanceValue)) {
      throw new Error('Enter maintenance calories as a positive whole number.');
    }
    if (adjustmentValue !== null && !positiveInteger(adjustmentValue)) {
      throw new Error('Enter the daily calorie change as a positive whole number.');
    }
    if (adjustmentValue !== null && maintenanceValue === null) {
      throw new Error('Enter maintenance calories to use a daily surplus or deficit.');
    }
    if (goal.value === 'lose' && adjustmentValue >= maintenanceValue && adjustmentValue !== null) {
      throw new Error('Enter a daily deficit smaller than your maintenance calories.');
    }
    return { ...details, targetMode: 'manual', maintenance: maintenanceValue, adjustment: adjustmentValue };
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (next.disabled) return;
    const errors = [
      !sex.value && 'Choose male or female.',
      (age.validity.badInput || (age.value !== '' && !age.validity.valid)) && 'Enter a whole-number age of 19 or older.',
      !positive(weight.valueAsNumber) && 'Enter your current bodyweight.',
      !goal.value && 'Choose a goal.',
    ];
    if (!editing && step < errors.length) {
      if (errors[step]) return showError(errors[step]);
      return showStep(step + 1);
    }
    const name = { firstName: firstName.value.trim(), lastName: lastName.value.trim() };
    if (accountName && !name.firstName) return showError('Enter your first name.');
    const problem = errors.find(Boolean);
    if (problem) return showError(problem);
    let targets;
    try {
      targets = readTargetInputs();
    } catch (error) {
      return showError(error.message);
    }
    const profile = draftProfile(targets);
    if (!isProfile(profile)) return showError('Check your profile values and try again.');
    showError();
    next.disabled = true;
    try {
      if (accountName) await accountName.save(name);
      if (!await saveProfile(profile)) return showError('Your profile couldn’t be saved. Try again.');
      onboarding = false;
      document.body.classList.remove('profile-onboarding');
      dialog.close();
      showToday();
    } catch {
      showError('Couldn’t save your profile. Try again.');
    } finally {
      next.disabled = false;
    }
  });
  form.addEventListener('input', updateTargetControls);
  form.addEventListener('change', updateTargetControls);
  $('profile-back').addEventListener('click', () => showStep(step - 1));
  $('open-profile').addEventListener('click', () => openProfile(true));
  $('daily-profile-edit').addEventListener('click', () => openProfile(true));
  $('profile-dismiss').addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (!$('profile-setup').hidden) dismiss();
  });

  if (accountName) {
    if (!getProfile()) {
      onboarding = true;
      document.body.classList.add('profile-onboarding');
      openProfile(true);
    }
    return;
  }

  const needsProfile = () => !getProfile() && !hasFlag(() => localStorage, dismissalKey);
  if (hasFlag(() => sessionStorage, introKey) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (needsProfile()) openProfile();
    return;
  }
  setFlag(() => sessionStorage, introKey);
  $('site-opening').hidden = false;
  dialog.showModal();
  animateProfileOpening($('site-opening'), () => {
    if (needsProfile()) openProfile();
    else dialog.close();
  });
}
