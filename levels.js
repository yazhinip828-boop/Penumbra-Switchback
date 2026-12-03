// All 10 phases of Penumbra Switchback.
// Rail coordinates use normalized posRatio in [-1, 1] along the rail length:
// -1 is the left end, +1 is the right end.
// dir: +1 means start on the left, exit on the right.
// dir: -1 means start on the right, exit on the left.

const PHASES = [
  {
    id: 1,
    name: "First Light",
    subtitle: "One straight observatory balcony with an exit at the far end.",
    tip: "Press Space to release, hold Right to tilt and accelerate, then hold Left to brake gently at the glowing exit.",
    clearMessage: "Smooth arrival. You mastered tilting to accelerate and counter-tilting to brake.",
    rails: [
      {
        dir: 1,
        length: 780,
        nodes: [],
        penumbra: null,
      },
    ],
  },
  {
    id: 2,
    name: "Long Shadow",
    subtitle: "Two long switchback rails reverse direction between balconies.",
    tip: "Brake before the first exit—carrying too much speed makes settling onto the return rail harder.",
    clearMessage: "Clean switchback! Controlling approach speed makes every turn steady.",
    rails: [
      {
        dir: 1,
        length: 810,
        nodes: [],
        penumbra: null,
      },
      {
        dir: -1,
        length: 810,
        nodes: [],
        penumbra: null,
      },
    ],
  },
  {
    id: 3,
    name: "Twin Charges",
    subtitle: "Each rail holds one positive (+) and one negative (−) staggered charge node.",
    tip: "Cross nodes while they are dim. Touching a node while it glows short-circuits the capsule.",
    clearMessage: "Perfect charge timing across both switchback balconies.",
    rails: [
      {
        dir: 1,
        length: 760,
        nodes: [
          { posRatio: -0.32, charge: "+", period: 3.6, activeDuration: 1.05, offset: 0.2 },
          { posRatio: 0.34, charge: "-", period: 3.6, activeDuration: 1.05, offset: 2.0 },
        ],
        penumbra: null,
      },
      {
        dir: -1,
        length: 760,
        nodes: [
          { posRatio: 0.32, charge: "-", period: 3.6, activeDuration: 1.05, offset: 0.8 },
          { posRatio: -0.34, charge: "+", period: 3.6, activeDuration: 1.05, offset: 2.6 },
        ],
        penumbra: null,
      },
    ],
  },
  {
    id: 4,
    name: "Moving Penumbra",
    subtitle: "A sweeping solar penumbra glides along each active rail.",
    tip: "Watch the shadow cycle, release into an opening, and adjust tilt to stay clear of the dark zone.",
    clearMessage: "You read the eclipse rhythm cleanly on both rails.",
    rails: [
      {
        dir: 1,
        length: 760,
        nodes: [],
        penumbra: { width: 112, rangeRatio: 0.54, period: 5.0, offset: 0.0 },
      },
      {
        dir: -1,
        length: 760,
        nodes: [],
        penumbra: { width: 116, rangeRatio: 0.54, period: 4.8, offset: 2.1 },
      },
    ],
  },
  {
    id: 5,
    name: "Sunward Descent",
    subtitle: "Three rails escalate from charges to moving penumbra, then both together.",
    tip: "Adapt on each balcony: time the charges first, then the shadow, then both on the final rail.",
    clearMessage: "Steady nerve down all three tiers of the Sunward Descent.",
    rails: [
      {
        dir: 1,
        length: 740,
        nodes: [
          { posRatio: -0.32, charge: "+", period: 3.5, activeDuration: 1.0, offset: 0.0 },
          { posRatio: 0.32, charge: "-", period: 3.5, activeDuration: 1.0, offset: 1.75 },
        ],
        penumbra: null,
      },
      {
        dir: -1,
        length: 740,
        nodes: [],
        penumbra: { width: 114, rangeRatio: 0.54, period: 4.6, offset: 1.1 },
      },
      {
        dir: 1,
        length: 740,
        nodes: [
          { posRatio: -0.34, charge: "-", period: 3.6, activeDuration: 1.0, offset: 0.6 },
          { posRatio: 0.34, charge: "+", period: 3.6, activeDuration: 1.0, offset: 2.4 },
        ],
        penumbra: { width: 110, rangeRatio: 0.54, period: 5.0, offset: 2.5 },
      },
    ],
  },
  {
    id: 6,
    name: "Pulse Relay",
    subtitle: "Three alternating rails with continuously cycling (+) and (−) nodes.",
    tip: "Nodes keep cycling mid-crossing—pace your tilt so each node dims before you pass it.",
    clearMessage: "Impressive pacing through the alternating Pulse Relay.",
    rails: [
      {
        dir: 1,
        length: 740,
        nodes: [
          { posRatio: -0.34, charge: "+", period: 3.1, activeDuration: 0.95, offset: 0.3 },
          { posRatio: 0.34, charge: "-", period: 3.4, activeDuration: 0.95, offset: 1.8 },
        ],
        penumbra: null,
      },
      {
        dir: -1,
        length: 740,
        nodes: [
          { posRatio: 0.34, charge: "-", period: 3.2, activeDuration: 0.95, offset: 1.0 },
          { posRatio: -0.34, charge: "+", period: 3.0, activeDuration: 0.95, offset: 2.4 },
        ],
        penumbra: null,
      },
      {
        dir: 1,
        length: 740,
        nodes: [
          { posRatio: -0.3, charge: "+", period: 2.9, activeDuration: 0.95, offset: 0.7 },
          { posRatio: 0.36, charge: "-", period: 3.3, activeDuration: 0.95, offset: 2.1 },
        ],
        penumbra: null,
      },
    ],
  },
  {
    id: 7,
    name: "Shadow Circuit",
    subtitle: "Three switchback balconies, each swept by a moving solar penumbra.",
    tip: "Pause at each safe landing zone if needed, time your push into the opening, and brake before turning.",
    clearMessage: "Every shadow opening read to perfection across the circuit.",
    rails: [
      {
        dir: 1,
        length: 740,
        nodes: [],
        penumbra: { width: 114, rangeRatio: 0.55, period: 4.5, offset: 0.4 },
      },
      {
        dir: -1,
        length: 740,
        nodes: [],
        penumbra: { width: 118, rangeRatio: 0.55, period: 4.2, offset: 2.3 },
      },
      {
        dir: 1,
        length: 740,
        nodes: [],
        penumbra: { width: 120, rangeRatio: 0.55, period: 4.0, offset: 1.2 },
      },
    ],
  },
  {
    id: 8,
    name: "Charged Eclipse",
    subtitle: "All three rails combine staggered charge pulses and moving penumbras.",
    tip: "Find an overlap window where both the approaching node and penumbra clear your lane, then brake for the exit.",
    clearMessage: "Masterful balance between overlapping pulses and solar shadows.",
    rails: [
      {
        dir: 1,
        length: 740,
        nodes: [
          { posRatio: -0.34, charge: "+", period: 3.4, activeDuration: 0.95, offset: 0.2 },
          { posRatio: 0.34, charge: "-", period: 3.4, activeDuration: 0.95, offset: 1.9 },
        ],
        penumbra: { width: 108, rangeRatio: 0.54, period: 4.8, offset: 0.9 },
      },
      {
        dir: -1,
        length: 740,
        nodes: [
          { posRatio: 0.34, charge: "-", period: 3.3, activeDuration: 0.95, offset: 1.2 },
          { posRatio: -0.34, charge: "+", period: 3.3, activeDuration: 0.95, offset: 2.8 },
        ],
        penumbra: { width: 110, rangeRatio: 0.54, period: 4.5, offset: 2.7 },
      },
      {
        dir: 1,
        length: 740,
        nodes: [
          { posRatio: -0.32, charge: "+", period: 3.2, activeDuration: 0.95, offset: 0.5 },
          { posRatio: 0.34, charge: "-", period: 3.2, activeDuration: 0.95, offset: 2.1 },
        ],
        penumbra: { width: 112, rangeRatio: 0.54, period: 4.4, offset: 1.5 },
      },
    ],
  },
  {
    id: 9,
    name: "Observatory Spiral",
    subtitle: "Four alternating rails: clear → charges → charges + penumbra → penumbra.",
    tip: "Read each balcony ahead of you—the capsule reverses direction three times down the spiral.",
    clearMessage: "All three switchback reversals handled with precision.",
    rails: [
      {
        dir: 1,
        length: 720,
        nodes: [],
        penumbra: null,
      },
      {
        dir: -1,
        length: 720,
        nodes: [
          { posRatio: 0.34, charge: "+", period: 3.3, activeDuration: 0.95, offset: 0.4 },
          { posRatio: -0.34, charge: "-", period: 3.3, activeDuration: 0.95, offset: 2.0 },
        ],
        penumbra: null,
      },
      {
        dir: 1,
        length: 720,
        nodes: [
          { posRatio: -0.34, charge: "-", period: 3.2, activeDuration: 0.95, offset: 0.9 },
          { posRatio: 0.34, charge: "+", period: 3.2, activeDuration: 0.95, offset: 2.5 },
        ],
        penumbra: { width: 108, rangeRatio: 0.54, period: 4.5, offset: 1.4 },
      },
      {
        dir: -1,
        length: 720,
        nodes: [],
        penumbra: { width: 116, rangeRatio: 0.55, period: 4.1, offset: 2.9 },
      },
    ],
  },
  {
    id: 10,
    name: "Total Eclipse",
    subtitle: "Four alternating switchbacks—every balcony carries charge nodes and a moving penumbra.",
    tip: "Stay calm, manage momentum at every turn, and read each balcony before committing.",
    clearMessage: "Observatory run complete! The survey capsule cleared all ten phases of Total Eclipse.",
    rails: [
      {
        dir: 1,
        length: 720,
        nodes: [
          { posRatio: -0.34, charge: "+", period: 3.2, activeDuration: 0.95, offset: 0.0 },
          { posRatio: 0.34, charge: "-", period: 3.2, activeDuration: 0.95, offset: 1.6 },
        ],
        penumbra: { width: 108, rangeRatio: 0.54, period: 4.6, offset: 0.6 },
      },
      {
        dir: -1,
        length: 720,
        nodes: [
          { posRatio: 0.34, charge: "-", period: 3.1, activeDuration: 0.95, offset: 0.8 },
          { posRatio: -0.34, charge: "+", period: 3.1, activeDuration: 0.95, offset: 2.3 },
        ],
        penumbra: { width: 110, rangeRatio: 0.54, period: 4.3, offset: 2.2 },
      },
      {
        dir: 1,
        length: 720,
        nodes: [
          { posRatio: -0.34, charge: "+", period: 3.0, activeDuration: 0.95, offset: 0.4 },
          { posRatio: 0.34, charge: "-", period: 3.2, activeDuration: 0.95, offset: 1.9 },
        ],
        penumbra: { width: 112, rangeRatio: 0.54, period: 4.1, offset: 1.3 },
      },
      {
        dir: -1,
        length: 720,
        nodes: [
          { posRatio: 0.34, charge: "-", period: 2.95, activeDuration: 0.95, offset: 1.1 },
          { posRatio: -0.34, charge: "+", period: 3.1, activeDuration: 0.95, offset: 2.5 },
        ],
        penumbra: { width: 114, rangeRatio: 0.54, period: 3.9, offset: 3.0 },
      },
    ],
  },
];
