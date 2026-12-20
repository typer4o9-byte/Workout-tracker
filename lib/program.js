'use strict';

const DAY_ORDER = ['back', 'chest', 'shoulders-arms', 'legs'];

const DAYS = {
  back: {
    id: 'back',
    label: 'Back',
    short: 'Back',
    accent: '#7dd3fc',
  },
  chest: {
    id: 'chest',
    label: 'Chest',
    short: 'Chest',
    accent: '#fda4af',
  },
  'shoulders-arms': {
    id: 'shoulders-arms',
    label: 'Shoulders & Arms',
    short: 'Shoulders',
    accent: '#fcd34d',
  },
  legs: {
    id: 'legs',
    label: 'Legs',
    short: 'Legs',
    accent: '#86efac',
  },
};

function slot(name, alternatives, sets, reps, weight) {
  const unique = [name, ...alternatives.filter((alt) => alt !== name)];
  return {
    name,
    alternatives: unique,
    defaultSets: sets,
    defaultReps: reps,
    defaultWeight: weight,
  };
}

const VARIATIONS = {
  back: {
    A: [
      slot('Heavy Neutral-Grip Lat Pulldown', ['Wide-Grip Lat Pulldown', 'Straight-Arm Cable Pulldown', 'Machine Pullover'], 4, 8, 140),
      slot('Pendlay Row', ['Barbell Bent-Over Row', 'Seal Row', 'Chest-Supported T-Bar Row'], 4, 6, 135),
      slot('Chest-Supported T-Bar Row', ['Seated Cable Row', 'Machine Row', 'Chest-Supported DB Row'], 3, 10, 90),
      slot('Single-Arm DB Row', ['One-Arm Cable Row', 'Meadows Row', 'Machine Single-Arm Row'], 3, 10, 70),
      slot('Below-the-Knee Rack Pulls', ['Barbell Rack Pull', 'Cable Pull-Through', '45-Degree Back Extension (Machine)'], 3, 8, 185),
    ],
    B: [
      slot('Wide-Grip Lat Pulldown', ['Heavy Neutral-Grip Lat Pulldown', 'Close-Grip Lat Pulldown', 'Straight-Arm Cable Pulldown'], 4, 10, 130),
      slot('Seated Cable Row', ['Machine Row', 'Chest-Supported T-Bar Row', 'Pendlay Row'], 4, 8, 150),
      slot('Chest-Supported DB Row', ['Single-Arm DB Row', 'Seal Row', 'Meadows Row'], 3, 10, 60),
      slot('Straight-Arm Cable Pulldown', ['Machine Pullover', 'Cable Pullover', 'Heavy Neutral-Grip Lat Pulldown'], 3, 12, 50),
      slot('Barbell Shrug', ['Dumbbell Shrug', 'Cable Shrug', 'Below-the-Knee Rack Pulls'], 3, 12, 155),
    ],
    C: [
      slot('Machine Pullover', ['Straight-Arm Cable Pulldown', 'Heavy Neutral-Grip Lat Pulldown', 'Wide-Grip Lat Pulldown'], 3, 12, 110),
      slot('Barbell Bent-Over Row', ['Pendlay Row', 'Seal Row', 'Chest-Supported T-Bar Row'], 4, 8, 135),
      slot('Meadows Row', ['Single-Arm DB Row', 'One-Arm Cable Row', 'Chest-Supported DB Row'], 3, 10, 55),
      slot('One-Arm Cable Row', ['Machine Single-Arm Row', 'Seated Cable Row', 'Single-Arm DB Row'], 3, 12, 60),
      slot('Cable Pull-Through', ['Below-the-Knee Rack Pulls', '45-Degree Back Extension (Machine)', 'Romanian Deadlift'], 3, 12, 80),
    ],
  },
  chest: {
    A: [
      slot('Flat Barbell Bench Press', ['Flat Dumbbell Bench Press', 'Machine Chest Press', 'Smith Machine Bench Press'], 4, 6, 155),
      slot('Incline Dumbbell Bench Press', ['Incline Barbell Bench Press', 'Incline Machine Chest Press', 'Low-to-High Cable Flyes'], 4, 8, 55),
      slot('Machine Chest Press', ['Flat Barbell Bench Press', 'Pec Deck', 'Cable Flyes'], 3, 10, 140),
      slot('Cable Flyes', ['Pec Deck', 'Low-to-High Cable Flyes', 'High-to-Low Cable Flyes'], 3, 12, 30),
      slot('Incline Cable Flyes', ['Incline Dumbbell Flyes', 'Pec Deck', 'Cable Flyes'], 3, 12, 25),
    ],
    B: [
      slot('Incline Barbell Bench Press', ['Incline Dumbbell Bench Press', 'Incline Machine Chest Press', 'Flat Barbell Bench Press'], 4, 6, 135),
      slot('Flat Dumbbell Bench Press', ['Flat Barbell Bench Press', 'Machine Chest Press', 'Smith Machine Bench Press'], 4, 8, 60),
      slot('Pec Deck', ['Cable Flyes', 'Machine Chest Press', 'Incline Cable Flyes'], 3, 12, 120),
      slot('Low-to-High Cable Flyes', ['Incline Cable Flyes', 'Cable Flyes', 'High-to-Low Cable Flyes'], 3, 12, 25),
      slot('Close-Grip Bench Press', ['Machine Chest Press', 'Flat Barbell Bench Press', 'Cable Flyes'], 3, 8, 115),
    ],
    C: [
      slot('Flat Dumbbell Bench Press', ['Flat Barbell Bench Press', 'Machine Chest Press', 'Smith Machine Bench Press'], 4, 8, 60),
      slot('Incline Machine Chest Press', ['Incline Barbell Bench Press', 'Incline Dumbbell Bench Press', 'Low-to-High Cable Flyes'], 4, 10, 130),
      slot('High-to-Low Cable Flyes', ['Cable Flyes', 'Pec Deck', 'Low-to-High Cable Flyes'], 3, 12, 30),
      slot('Machine Chest Press', ['Flat Dumbbell Bench Press', 'Pec Deck', 'Incline Machine Chest Press'], 3, 10, 145),
      slot('Incline Dumbbell Flyes', ['Incline Cable Flyes', 'Pec Deck', 'Cable Flyes'], 3, 12, 30),
    ],
  },
  'shoulders-arms': {
    A: [
      slot('Seated Dumbbell Overhead Press', ['Seated Machine Overhead Press', 'Seated Barbell Overhead Press', 'Arnold Press'], 4, 8, 45),
      slot('Dumbbell Lateral Raises', ['Cable Lateral Raises', 'Machine Lateral Raise', 'Lean-Away Cable Lateral Raise'], 3, 12, 20),
      slot('Rear Delt Flyes', ['Reverse Pec Deck', 'Face Pulls', 'Cable Rear Delt Flyes'], 3, 15, 15),
      slot('EZ-Bar Curls', ['Barbell Curl', 'Dumbbell Curl', 'Cable Curl'], 3, 10, 60),
      slot('Rope Pushdowns', ['Straight-Bar Cable Pushdowns', 'Overhead Cable Tricep Extensions', 'Machine Tricep Extension'], 3, 12, 50),
    ],
    B: [
      slot('Seated Machine Overhead Press', ['Seated Dumbbell Overhead Press', 'Seated Barbell Overhead Press', 'Smith Machine Overhead Press'], 4, 8, 90),
      slot('Cable Lateral Raises', ['Dumbbell Lateral Raises', 'Machine Lateral Raise', 'Lean-Away Cable Lateral Raise'], 3, 12, 15),
      slot('Reverse Pec Deck', ['Rear Delt Flyes', 'Face Pulls', 'Cable Rear Delt Flyes'], 3, 15, 70),
      slot('Hammer Curls', ['EZ-Bar Curls', 'Cross-Body Hammer Curls', 'Cable Rope Hammer Curls'], 3, 10, 30),
      slot('Overhead Cable Tricep Extensions', ['Rope Pushdowns', 'EZ-Bar Overhead Extension', 'Machine Tricep Extension'], 3, 12, 45),
    ],
    C: [
      slot('Seated Barbell Overhead Press', ['Seated Dumbbell Overhead Press', 'Seated Machine Overhead Press', 'Arnold Press'], 4, 6, 85),
      slot('Machine Lateral Raise', ['Dumbbell Lateral Raises', 'Cable Lateral Raises', 'Lean-Away Cable Lateral Raise'], 3, 12, 40),
      slot('Face Pulls', ['Rear Delt Flyes', 'Reverse Pec Deck', 'Cable Rear Delt Flyes'], 3, 15, 40),
      slot('Incline Dumbbell Curls', ['EZ-Bar Curls', 'Hammer Curls', 'Cable Curl'], 3, 10, 25),
      slot('Straight-Bar Cable Pushdowns', ['Rope Pushdowns', 'Overhead Cable Tricep Extensions', 'Machine Tricep Extension'], 3, 12, 55),
      slot('Cable Curl', ['EZ-Bar Curls', 'Hammer Curls', 'Incline Dumbbell Curls'], 3, 12, 50),
    ],
  },
  legs: {
    A: [
      slot('Back Squat', ['Hack Squat', 'Smith Machine Squat', 'Leg Press'], 4, 6, 185),
      slot('Romanian Deadlift', ['Dumbbell Romanian Deadlift', 'Cable Pull-Through', 'Lying Leg Curl'], 4, 8, 155),
      slot('Leg Press', ['Hack Squat', 'Back Squat', 'Bulgarian Split Squat'], 3, 10, 270),
      slot('Lying Leg Curl', ['Seated Leg Curl', 'Standing Leg Curl', 'Romanian Deadlift'], 3, 12, 80),
      slot('Standing Calf Raises', ['Leg Press Calf Raise', 'Seated Calf Raise', 'Smith Machine Calf Raise'], 4, 12, 135),
    ],
    B: [
      slot('Hack Squat', ['Back Squat', 'Leg Press', 'Smith Machine Squat'], 4, 8, 180),
      slot('Bulgarian Split Squat', ['Walking Dumbbell Lunge', 'Leg Press', 'Reverse Dumbbell Lunge'], 3, 10, 40),
      slot('Leg Extension', ['Leg Press', 'Hack Squat', 'Sissy Squat Machine'], 3, 12, 90),
      slot('Seated Leg Curl', ['Lying Leg Curl', 'Standing Leg Curl', 'Romanian Deadlift'], 3, 12, 90),
      slot('Standing Calf Raises', ['Seated Calf Raise', 'Leg Press Calf Raise', 'Smith Machine Calf Raise'], 4, 15, 145),
    ],
    C: [
      slot('Back Squat', ['Hack Squat', 'Leg Press', 'Smith Machine Squat'], 4, 5, 195),
      slot('Dumbbell Romanian Deadlift', ['Romanian Deadlift', 'Cable Pull-Through', 'Lying Leg Curl'], 3, 10, 50),
      slot('Leg Press', ['Hack Squat', 'Bulgarian Split Squat', 'Back Squat'], 4, 10, 290),
      slot('Walking Dumbbell Lunge', ['Bulgarian Split Squat', 'Reverse Dumbbell Lunge', 'Leg Extension'], 3, 10, 35),
      slot('Lying Leg Curl', ['Seated Leg Curl', 'Standing Leg Curl', 'Romanian Deadlift'], 3, 10, 85),
      slot('Leg Press Calf Raise', ['Standing Calf Raises', 'Seated Calf Raise', 'Smith Machine Calf Raise'], 4, 12, 180),
    ],
  },
};

const CUES = {
  '45-Degree Back Extension (Machine)': 'Hinge at the hips, squeeze glutes at the top, no hyperextension',
  'Arnold Press': 'Start palms in, rotate as you press, ribs down',
  'Back Squat': 'Controlled eccentric, brace hard out of the hole',
  'Barbell Bent-Over Row': 'Hinge ~45°, pull to belly button',
  'Barbell Curl': 'Elbows pinned, no swing, full squeeze at the top',
  'Barbell Rack Pull': 'Brace, bar close, lock out tall without leaning back',
  'Barbell Shrug': 'Straight arms, shrug to ears, pause, no rolling',
  'Below-the-Knee Rack Pulls': 'Trap, erector, and grip overload',
  'Bulgarian Split Squat': 'Rear foot on bench, torso slightly forward',
  'Cable Curl': 'Elbows still, curl to shoulders, slow lower',
  'Cable Flyes': 'Slight bend in elbows, hug the tree',
  'Cable Lateral Raises': 'Cable behind body, constant tension',
  'Cable Pull-Through': 'Hinge, hips back, snap glutes to stand tall',
  'Cable Pullover': 'Soft elbows, long arc, ribs down, feel the lats',
  'Cable Rear Delt Flyes': 'Arms long, sweep back, pause, no shrug',
  'Cable Rope Hammer Curls': 'Neutral grip, elbows pinned, squeeze at the top',
  'Cable Shrug': 'Straight arms, elevate shoulders, pause at the top',
  'Chest-Supported DB Row': 'Chest glued to pad, row to hips, pause',
  'Chest-Supported T-Bar Row': 'Brief pause at top, spares lower back',
  'Close-Grip Bench Press': 'Hands just inside shoulders, elbows tucked, lock out',
  'Close-Grip Lat Pulldown': 'Pull to upper chest, elbows down, no swing',
  'Cross-Body Hammer Curls': 'Neutral grip, curl across the body, control the lower',
  'Dumbbell Curl': 'Elbows pinned, supinate as you curl, no swing',
  'Dumbbell Lateral Raises': 'Lead with elbows, stop at shoulder height',
  'Dumbbell Romanian Deadlift': 'DBs track the thighs, flat back',
  'Dumbbell Shrug': 'Straight arms, shrug up, pause, slow lower',
  'EZ-Bar Curls': 'Elbows pinned, no swing',
  'EZ-Bar Overhead Extension': 'Elbows in, lower behind the head, full stretch',
  'Face Pulls': 'Elbows high, external rotate',
  'Flat Barbell Bench Press': 'Controlled touch, drive feet, lock out strong',
  'Flat Dumbbell Bench Press': 'Full range, press slightly inward',
  'Hack Squat': 'Feet mid-platform, deep and controlled',
  'Hammer Curls': 'Neutral grip, curl across or straight',
  'Heavy Neutral-Grip Lat Pulldown': 'MAG grip or V-bar, full stretch at top, drive elbows to ribs',
  'High-to-Low Cable Flyes': 'Slight elbow bend, sweep down and in, squeeze chest',
  'Incline Barbell Bench Press': 'Touch upper chest, elbows ~45°',
  'Incline Cable Flyes': 'Low-to-high path, stretch at the bottom, squeeze up top',
  'Incline Dumbbell Bench Press': '30° bench, deep stretch at bottom',
  'Incline Dumbbell Curls': 'Arms hang behind body, long stretch',
  'Incline Dumbbell Flyes': 'Soft elbows, deep stretch, hug back to the top',
  'Incline Machine Chest Press': 'Seat so handles line up with upper chest',
  'Lean-Away Cable Lateral Raise': 'Lean away, lead with the elbow, stop at shoulder height',
  'Leg Extension': 'Pause at the top',
  'Leg Press': 'Full depth, lower back stays on pad',
  'Leg Press Calf Raise': 'Balls of feet on edge, deep stretch',
  'Low-to-High Cable Flyes': 'Scoop up to chin height, upper-chest focus',
  'Lying Leg Curl': 'Hips pinned down, squeeze',
  'Machine Chest Press': 'Handles at mid-chest, steady tempo',
  'Machine Lateral Raise': 'Pause at top, slow down',
  'Machine Pullover': 'Long arc, big stretch, ribs down',
  'Machine Row': 'Tall chest, pull to ribs, squeeze shoulder blades',
  'Machine Single-Arm Row': 'Brace, row to hip, full stretch, no twist',
  'Machine Tricep Extension': 'Elbows fixed, full lockout, slow return',
  'Meadows Row': 'Hinge, row to hip, full lat stretch at the bottom',
  'One-Arm Cable Row': 'Square hips, row to hip, stretch the lat',
  'Overhead Cable Tricep Extensions': 'Big stretch behind head',
  'Pec Deck': 'Pause at full squeeze, slow return',
  'Pendlay Row': 'Dead stop off floor every rep, explosive pull to lower chest',
  'Rear Delt Flyes': 'Flat back, pinkies lead',
  'Reverse Dumbbell Lunge': 'Step back, front knee tracks toes, drive through the heel',
  'Reverse Pec Deck': 'Arms long, sweep back, pause',
  'Romanian Deadlift': 'Soft knees, hips back to deep hamstring stretch',
  'Rope Pushdowns': 'Split the rope at the bottom',
  'Seal Row': 'Chest on bench, strict pull, no momentum',
  'Seated Barbell Overhead Press': 'Back supported, press overhead, ribs down',
  'Seated Cable Row': 'Tall chest, squeeze shoulder blades',
  'Seated Calf Raise': 'Slow negatives',
  'Seated Dumbbell Overhead Press': 'Back supported, full range, ribs down',
  'Seated Leg Curl': 'Hard squeeze at bottom, slow return',
  'Seated Machine Overhead Press': 'Seat height so handles start at ear level',
  'Single-Arm DB Row': 'Knee on bench, row to hip, full stretch',
  'Sissy Squat Machine': 'Stay tall, knees travel forward, control the descent',
  'Smith Machine Bench Press': 'Bar to mid-chest, feet planted, lock out strong',
  'Smith Machine Calf Raise': 'Full stretch at the bottom, pause at the top',
  'Smith Machine Overhead Press': 'Seat tall, press overhead, no bounce',
  'Smith Machine Squat': 'Feet slightly forward, sit straight down',
  'Standing Calf Raises': 'Full stretch, 1 s pause at top',
  'Standing Leg Curl': 'Hips square, curl hard, slow lower',
  'Straight-Arm Cable Pulldown': 'Soft elbows, sweep bar to thighs, feel the lats',
  'Straight-Bar Cable Pushdowns': 'Elbows locked to sides',
  'Walking Dumbbell Lunge': 'Long stride, knee kisses the floor',
  'Wide-Grip Lat Pulldown': 'Pull to upper chest, no swinging',
};

function cueFor(name) {
  return CUES[name] || 'Control the tempo and keep tension on the target muscle.';
}

function attachCue(exercise) {
  if (!exercise || typeof exercise !== 'object') return exercise;
  return {
    ...exercise,
    cue: exercise.cue || cueFor(exercise.name),
  };
}

function assertAllCues() {
  const missing = [];
  for (const dayId of DAY_ORDER) {
    for (const variation of ['A', 'B', 'C']) {
      for (const exercise of VARIATIONS[dayId][variation]) {
        for (const name of [exercise.name, ...exercise.alternatives]) {
          if (!CUES[name]) missing.push(name);
        }
      }
    }
  }
  if (missing.length) {
    throw new Error(`Missing form cues: ${[...new Set(missing)].join(', ')}`);
  }
}

const FORBIDDEN_PATTERNS = [
  /pull[-\s]?ups?/i,
  /chin[-\s]?ups?/i,
  /\bdips?\b/i,
  /push[-\s]?ups?/i,
  /muscle[-\s]?ups?/i,
  /inverted rows?/i,
  /bodyweight/i,
  /weighted vest/i,
];

function assertNoBodyweightMoves() {
  const names = [];
  for (const dayId of DAY_ORDER) {
    for (const variation of ['A', 'B', 'C']) {
      for (const exercise of VARIATIONS[dayId][variation]) {
        names.push(exercise.name, ...exercise.alternatives);
      }
    }
  }
  for (const name of names) {
    for (const pattern of FORBIDDEN_PATTERNS) {
      if (pattern.test(name)) {
        throw new Error(`Forbidden bodyweight exercise in catalog: ${name}`);
      }
    }
  }
}

assertNoBodyweightMoves();
assertAllCues();

function nextDayId(dayId) {
  const index = DAY_ORDER.indexOf(dayId);
  if (index === -1) return DAY_ORDER[0];
  return DAY_ORDER[(index + 1) % DAY_ORDER.length];
}

function nextVariation(variation) {
  if (variation === 'A') return 'B';
  if (variation === 'B') return 'C';
  return 'A';
}

function getDay(dayId) {
  return DAYS[dayId] || null;
}

function getVariationExercises(dayId, variation) {
  const day = VARIATIONS[dayId];
  if (!day) return null;
  return day[variation] || day.A;
}

function catalogSummary() {
  return DAY_ORDER.map((id) => ({
    ...DAYS[id],
    variations: {
      A: VARIATIONS[id].A.map((ex) => ex.name),
      B: VARIATIONS[id].B.map((ex) => ex.name),
      C: VARIATIONS[id].C.map((ex) => ex.name),
    },
  }));
}

module.exports = {
  DAY_ORDER,
  DAYS,
  VARIATIONS,
  nextDayId,
  nextVariation,
  getDay,
  getVariationExercises,
  catalogSummary,
  CUES,
  cueFor,
  attachCue,
};
