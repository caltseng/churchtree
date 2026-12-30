'use strict';

// Cards sit at their true starts, so the visible domain determines which cards a frame must draw.
// The inset absorbs the frame or two by which painted geometry can trail the sampled domain, and
// keeps edge cards that are only partly in view out of the expectation. A frame with no expected
// card is a true calendar gap and may legitimately be blank.
function missingMovingCards(frames, anchors, inset = 0.1) {
  return frames.flatMap(({ domain: [start, end], shown, label }) => {
    const margin = (end - start) * inset;
    const drawn = new Set(shown);
    return anchors
      .filter(({ key, year }) => year > start + margin && year < end - margin && !drawn.has(key))
      .map(({ key, year }) => `${label}: ${key} (${year})`);
  });
}

module.exports = { missingMovingCards };
