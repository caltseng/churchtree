'use strict';

const fullPinkSite = document.body.classList.contains('futures');
const programs = {
  social: {
    number: '01',
    name: 'Socialization',
    title: 'There’s a place for you here.',
    copy: 'A shared game. A new teammate. An invitation to join in. Imagine everyday moments that help children practice friendship and feel they belong.',
    activity: 'Invent a game where everyone gets a turn.',
    symbol: '✳',
    color: '#b9c9b0',
    label: 'CONNECTION IS A BEGINNING.',
    steps: [
      'Invite a partner to invent a new playground game.',
      'Give everyone a role and a chance to change the rules.',
      'Ask: what helped each person feel included?',
    ],
  },
  education: {
    number: '02',
    name: 'Education',
    title: 'What if is a wonderful start.',
    copy: 'A question becomes an experiment. A story sparks another story. Picture learning that makes room for curiosity, imagination, and the delight of finding out.',
    activity: 'Build a tiny bridge from paper. What can it hold?',
    symbol: '✺',
    color: '#f6d880',
    label: 'CURIOSITY OPENS DOORS.',
    steps: [
      'Fold a sheet of paper into a bridge between two books.',
      'Test it with light objects, then try a different fold.',
      'Ask: what did you discover, and what would you try next?',
    ],
  },
  health: {
    number: '03',
    name: 'Health & hygiene',
    title: 'Feeling good starts with care.',
    copy: 'Noticing how we feel. Practicing everyday routines. Imagine children exploring healthy habits in an encouraging space, one small act of care at a time.',
    activity: 'Make up a handwashing song with your group.',
    symbol: '♡',
    color: 'color-mix(in srgb, #cc0066 25%, #fbf4e7)',
    label: 'CARE IS AN EVERYDAY PRACTICE.',
    steps: [
      'Talk together about a daily routine that helps you feel well.',
      'Turn handwashing steps into a short group song.',
      'Ask: how could we remind and encourage one another?',
    ],
  },
  life: {
    number: '04',
    name: 'Life skills',
    title: 'A little “I can” goes a long way.',
    copy: 'Trying again. Making a choice. Asking for help. Picture a space where everyday challenges become opportunities to practice confidence and independence.',
    activity: 'Plan a pretend picnic together, from idea to checklist.',
    symbol: '↗',
    color: '#f79d72',
    label: 'CONFIDENCE GROWS BY DOING.',
    steps: [
      'Choose a pretend picnic spot and agree on what to bring.',
      'Make a shared checklist and give each person a task.',
      'Ask: what could we do if the plan changes?',
    ],
  },
  community: {
    number: '05',
    name: 'Community service',
    title: 'Good things are made to be shared.',
    copy: 'A kind gesture can be a beginning. Imagine children noticing the world around them, listening to others, and discovering little ways to contribute together.',
    activity: 'Create a thank-you wall for everyday helpers.',
    symbol: '✿',
    color: '#c3b4dc',
    label: 'BELONGING BECOMES CONTRIBUTION.',
    steps: [
      'Name the everyday helpers in an imagined neighborhood.',
      'Create colorful notes celebrating how they help.',
      'Ask: what is one kind thing our group could do together?',
    ],
  },
};

const programBase = 'https://pink.foundation/programs/pink-program/';
Object.assign(programs.social, {
  title: 'Teaching Children How to Play Well Together',
  copy: 'At pre-school ages, 3 to 7 years old, the Pink program focuses on just that: teaching children how to get along with others.',
  source: `${programBase}core-discipline-socialization/`,
});
Object.assign(programs.education, {
  title: 'Reinforcing the Value of Education',
  copy: 'In addition to basic skills, we have many different educational activities, including Pink Story Hour, Rockin’ English, and the Draw With Me art club.',
  source: `${programBase}core-discipline-education/`,
});
Object.assign(programs.health, {
  title: 'How to Stay Clean and Healthy',
  copy: 'Health & hygiene is part of everything we do. Washing hands, keeping clean, and covering mouths when coughing are habits everyone needs to develop.',
  source: `${programBase}core-discipline-health-hygiene/`,
});
Object.assign(programs.life, {
  title: 'Life skills for adult life.',
  copy: 'Life skills fall in two broad categories. The first includes vocational skills that are useful for finding jobs and completing job tasks successfully. The second are the soft skills that help people survive and thrive in personal and professional relationships.',
  source: `${programBase}core-discipline-life-skills/`,
});

let selectedProgram = '';
const programButtons = [...document.querySelectorAll('[data-program]')];
const programSource = document.createElement(fullPinkSite ? 'div' : 'p');
programSource.id = 'program-source';
programSource.className = 'program-source';
document.querySelector('#program-copy').after(programSource);
function selectProgram(key) {
  if (selectedProgram === key) return;
  selectedProgram = key;
  const program = programs[selectedProgram];
  programButtons.forEach((item) => {
    const selected = item.dataset.program === key;
    item.setAttribute('aria-pressed', String(selected));
    if (item.classList.contains('flower-petal')) {
      item.setAttribute('aria-expanded', String(selected));
      item.querySelector('.petal-teaser').hidden = !selected;
    }
  });
  document.querySelector('#program-kicker').textContent = `${program.number} / ${program.name.toUpperCase()}`;
  document.querySelector('#program-title').textContent = program.title;
  const details = {
    social: ['socialization', 'Play, crafts, story time and Moms and Tots.'],
    education: ['education', 'School support, basic learning, Pink Story Hour, Rockin’ English and creative clubs.'],
    health: ['health-hygiene', 'Everyday habits, growing up safely and recognizing risks to children.'],
    life: ['life-skills', 'Cooking Academy, InnovAid, practical work skills and communication.'],
    community: ['community-service', 'Hospital volunteering and partnerships within our communities.'],
  };
  document.querySelector('#program-copy').textContent = fullPinkSite
    ? foundationContent.pages[details[key][0]].sections[0].paragraphs[0]
    : program.copy;
  document.querySelector('#program-activity').textContent = fullPinkSite
    ? details[key][1]
    : `TRY THIS: ${program.activity}`;
  if (fullPinkSite) document.querySelector('[data-program-detail-link]').href = `explore.html#${details[key][0]}`;
  const source = document.createElement('a');
  source.href = program.source || `${programBase}core-discipline-community-service/`;
  source.target = '_blank';
  source.rel = 'noopener';
  source.textContent = program.source
    ? 'Pink Foundation · original program excerpt ↗'
    : fullPinkSite
      ? 'Pink Foundation · Community Service ↗'
      : 'Official page repeats Socialization copy; this description is illustrative ↗';
  if (fullPinkSite) {
    const disclosure = document.createElement('details');
    disclosure.className = 'content-info source-info';
    const summary = document.createElement('summary');
    summary.textContent = 'Info';
    summary.setAttribute('aria-label', `Info and references for ${program.name}`);
    source.textContent = 'Original program page ↗';
    disclosure.append(summary, source);
    programSource.replaceChildren(disclosure);
  } else programSource.replaceChildren(source);
  const art = document.querySelector('.explorer-art');
  if (art) {
    art.style.backgroundColor = program.color;
    document.querySelector('#explorer-symbol').textContent = program.symbol;
    document.querySelector('.explorer-art-label').textContent = program.label;
  }
}
programButtons.forEach((button, index) => {
  button.addEventListener('click', () => selectProgram(button.dataset.program));
  if (!button.classList.contains('flower-petal')) return;
  button.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'touch') selectProgram(button.dataset.program);
  });
  selectProgram('social');
  button.addEventListener('focus', () => selectProgram(button.dataset.program));
  button.addEventListener('keydown', (event) => {
    const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (direction || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? programButtons.length - 1
            : (index + direction + programButtons.length) % programButtons.length;
      programButtons[next].focus();
    }
  });
});

const audiences = {
  families: {
    name: 'For families',
    title: 'Little moments. A whole lot of growing.',
    copy: 'Looking for a place to begin? Imagine simple ways to nurture connection and curiosity together, at home and in your community.',
    type: '01 / SOMETHING TO TRY',
    resource: 'Make a little room for play.',
    resourceCopy: 'A sample collection of conversation starters and playful ideas for a shared afternoon.',
    button: 'Open a family idea kit ↗',
    next: 'Start with belonging.',
    nextCopy: 'Explore the Socialization discipline and a sample activity where everyone has a part.',
    program: 'social',
    kit: 'An afternoon of little discoveries.',
    steps: [
      'Ask everyone to choose an object and tell an imaginary story about it.',
      'Invent a game where each person adds a rule and everyone gets a turn.',
      'Finish with a question: what made you feel included today?',
    ],
  },
  schools: {
    name: 'For schools',
    title: 'A school day with more room to flourish.',
    copy: 'Start with your learning community. Imagine a shared rhythm of curiosity, care, and connection that complements the everyday life of a school.',
    type: '01 / A STARTING CHECKLIST',
    resource: 'Picture a Pink kind of day.',
    resourceCopy:
      'Walk through a sample planning checklist for an imagined school activity. No registration or partnership application required.',
    button: 'Open a school planning kit ↗',
    next: 'Let curiosity lead the way.',
    nextCopy:
      'Follow the Education discipline into a sample paper-bridge challenge, then see how the other disciplines connect.',
    program: 'education',
    kit: 'Sketch out a day of possibility.',
    steps: [
      'Listen first: what do children in your imagined group enjoy exploring?',
      'Choose a theme and look at the five Pink Program disciplines for inspiration.',
      'Plan an inclusive sample activity, then decide how the group could reflect on it together.',
    ],
  },
  supporters: {
    name: 'For supporters',
    title: 'Your little bit of big starts here.',
    copy: 'Curious about being part of the picture? Explore a few imagined ways to support brighter childhoods, then try the giving experience without making a real donation.',
    type: '01 / WAYS TO GET INVOLVED',
    resource: 'Find the part that feels like you.',
    resourceCopy:
      'A sample guide to giving, sharing the story, and learning about the work. These are design ideas, not verified opportunities.',
    button: 'Explore a supporter starter kit ↗',
    next: 'See the circle of good.',
    nextCopy:
      'Discover the Community Service discipline and an imagined activity that encourages children to notice everyday helpers.',
    program: 'community',
    kit: 'Good grows through connection.',
    steps: [
      'Get to know the program and the ideas behind each discipline.',
      'Share a sample story or explore what thoughtful involvement could look like.',
      'Try the giving demo. No payment information or real donation is involved.',
    ],
  },
};
let selectedAudience = 'families';
function updateAudience(key) {
  selectedAudience = key;
  const audience = audiences[key];
  document.querySelectorAll('[data-audience-route]').forEach((link) => {
    if (link.dataset.audienceRoute === key) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  document.querySelector('#audience-breadcrumb').textContent = `PINK / ${audience.name.toUpperCase()}`;
  document.querySelector('#audience-title').textContent = audience.title;
  document.querySelector('#audience-copy').textContent = audience.copy;
  document.querySelector('#path-resource-type').textContent = audience.type;
  document.querySelector('#path-resource-title').textContent = audience.resource;
  document.querySelector('#path-resource-copy').textContent = audience.resourceCopy;
  document.querySelector('#path-resource-button').textContent = audience.button;
  document.querySelector('#path-next-title').textContent = audience.next;
  document.querySelector('#path-next-copy').textContent = audience.nextCopy;
  document.querySelector('#path-program-link').dataset.selectProgram = audience.program;
}
if (document.querySelector('.audience-hub')) {
  const readAudienceRoute = () => {
    const key = location.hash.slice(1);
    if (Object.hasOwn(audiences, key)) updateAudience(key);
  };
  window.addEventListener('hashchange', readAudienceRoute);
  readAudienceRoute();
}

const library = {
  invitation: {
    kind: 'SAMPLE STORY',
    topic: 'social',
    title: 'It starts with “come join us.”',
    copy: 'Imagine a child watching a game from the edge of a group. A teammate notices, makes space, and asks them to join. The rules change a little. The circle gets a little bigger.',
    reflection:
      'A fictional moment about the everyday practice of belonging. What helps someone feel that there is a place for them?',
  },
  bridge: {
    kind: 'SAMPLE ACTIVITY',
    topic: 'education',
    title: 'One sheet of paper. So many what-ifs.',
    copy: 'Place two books a little apart. Could a sheet of folded paper become a bridge between them? Try a few shapes, test them with light objects, and compare what you discover.',
    reflection:
      'An illustrative activity about curiosity. Follow it into the Education discipline for a sample step-by-step challenge.',
  },
  care: {
    kind: 'SAMPLE NOTE',
    topic: 'health',
    title: 'Care is a collection of little things.',
    copy: 'Imagine a group making room to talk about everyday routines: pausing, noticing how they feel, and encouraging one another in small acts of care.',
    reflection:
      'A filler editorial note, not health advice or an official program resource. Explore the connected discipline to see how this topic could link to an activity.',
  },
  again: {
    kind: 'SAMPLE STORY',
    topic: 'life',
    title: 'The quiet power of trying again.',
    copy: 'In this imagined scene, a carefully built tower tumbles. There is a pause, a laugh, and a new idea. Someone asks for help. The next version is different, and that is part of the discovery.',
    reflection:
      'A fictional vignette about confidence, patience, and the space to keep trying. No real participant is depicted.',
  },
  thanks: {
    kind: 'SAMPLE ACTIVITY',
    topic: 'community',
    title: 'A wall full of thank-yous.',
    copy: 'Think of the everyday helpers in an imaginary neighborhood. Write a kind note or draw a picture for each one, then bring the pieces together into a colorful thank-you wall.',
    reflection:
      'An illustrative starting point for noticing and appreciating others. Explore Community Service for the sample activity steps.',
  },
  together: {
    kind: 'SAMPLE NOTE',
    topic: 'social',
    title: 'Belonging isn’t a solo project.',
    copy: 'A group can make its own small traditions: a welcome, a shared question, a way to make sure every voice has a turn. Imagine what those rituals might feel like over time.',
    reflection:
      'A filler reflection on connection. Not a research finding, reported outcome, or official Pink Foundation resource.',
  },
};
Object.assign(library.invitation, {
  kind: 'PUBLISHED STORY',
  title: 'Cheering for Everyone',
  copy: 'The children wanted each other to succeed.',
  reflection: 'These kids reminded us that community can be built in small moments.',
  author: 'Paige Cates',
  photo: 'pink-games.jpg',
  photoAlt: 'Two participants wearing medals stand together on a podium outdoors.',
  source: 'https://pink.foundation/2026/10/cheering-for-everyone/',
});
Object.assign(library.bridge, {
  kind: 'PUBLISHED STORY',
  title: 'Back to School, Back to Rockin’ English',
  copy: 'After a summer full of camps, activities, and new experiences, Rockin’ English is back!',
  reflection:
    'As the new school year begins, we are hitting the road again and joining the children in the Pink Program for another year of learning English through music, games, and fun.',
  author: 'Paige Cates',
  photo: 'pink-english.jpg',
  photoAlt: 'A Pink Foundation group sits together with learning materials.',
  source: 'https://pink.foundation/2026/10/back-to-school-back-to-rockin-english/',
});
Object.assign(library.together, {
  kind: 'PUBLISHED STORY',
  title: 'What is Socialization?',
  copy: 'Socialization is one of the five pillars of the Pink program.',
  reflection: 'Childhood is still much the same, and children still need to learn how to play nice together.',
  author: 'Bob Faber',
  photo: 'pink-socialization.jpg',
  photoAlt: 'Children hold hands in a group outdoors.',
  source: 'https://pink.foundation/2026/10/what-is-socialization/',
});
function filterLibrary(kind, topic = null) {
  let count = 0;
  document.querySelectorAll('[data-entry]').forEach((card) => {
    const entry = library[card.dataset.entry];
    card.hidden = !((kind === 'all' || card.dataset.kind === kind) && (!topic || entry.topic === topic));
    if (!card.hidden) count += 1;
  });
  document
    .querySelectorAll('[data-library-filter]')
    .forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.libraryFilter === kind)));
  document.querySelector('#library-count').textContent =
    `${count} ${count === 1 ? 'piece' : 'pieces'} · originals & samples${topic ? ` · ${programs[topic].name}` : ''}`;
  const clearTopic = document.querySelector('#clear-library-topic');
  clearTopic.hidden = !topic;
  clearTopic.textContent = topic ? `${programs[topic].name} ×` : '';
}
if (document.querySelector('.story-library')) {
  const clearTopic = document.createElement('button');
  clearTopic.id = 'clear-library-topic';
  clearTopic.className = 'clear-topic';
  clearTopic.hidden = true;
  clearTopic.setAttribute('aria-label', 'Clear program topic filter');
  document.querySelector('.library-toolbar').append(clearTopic);
  clearTopic.addEventListener('click', () => filterLibrary('all'));
  document
    .querySelectorAll('[data-library-filter]')
    .forEach((button) => button.addEventListener('click', () => filterLibrary(button.dataset.libraryFilter)));
  const related = document.createElement('a');
  related.href = '#stories';
  related.className = 'text-link related-library';
  related.textContent = 'Follow this topic into the library ↗';
  related.addEventListener('click', () => filterLibrary('all', selectedProgram));
  document.querySelector('.explorer-copy').append(related);
}

document.querySelector('#dialogs').innerHTML = `
  <dialog id="give-dialog" aria-labelledby="give-title">
    <button class="dialog-close circle-button" aria-label="Close giving options">×</button>
    ${
      fullPinkSite
        ? `<p class="eyebrow">PINK FOUNDATION / GIVE</p>
    <h2 id="give-title">A little care.<br>A shared future.</h2>
    <p>Support our work through our donation page on Aplos.</p>
    <a class="button future-give" href="https://www.aplos.com/aws/give/SaltVenturesNFP/pink-foundation" target="_blank" rel="noopener" aria-label="Give — opens Pink’s external donation page">Give</a>`
        : `<p class="eyebrow">A LITTLE GENEROSITY / A DEMO ONLY</p>
    <h2 id="give-title">Big-hearted.<br>Small beginning.</h2>
    <p>Try a giving experience. These are sample amounts, not a donation request. No payment details, transactions, or data collection.</p>
    <fieldset class="gift-options"><legend>Choose a sample gift</legend>
      <label><input type="radio" name="gift" value="10"><span>$10</span></label>
      <label><input type="radio" name="gift" value="25" checked><span>$25</span></label>
      <label><input type="radio" name="gift" value="50"><span>$50</span></label>
      <label><input type="radio" name="gift" value="100"><span>$100</span></label>
    </fieldset>
    <button class="button dialog-primary" id="preview-gift">Preview a $25 gift ↗</button>
    <p class="gift-status" role="status"></p>
    <small>PROTOTYPE · NOT CONNECTED TO A PAYMENT PROVIDER</small>`
    }
  </dialog>
  <dialog id="story-dialog" aria-labelledby="story-title">
    <button class="dialog-close circle-button" aria-label="Close Pink Foundation story">×</button>
    <p class="eyebrow">FROM PINK FOUNDATION / BY PAIGE CATES</p>
    <img class="source-story-photo" src="pink-games.jpg" loading="lazy" width="1024" height="683" alt="Two participants wearing medals stand together on a podium outdoors.">
    <h2 id="story-title">Cheering for Everyone</h2>
    <blockquote><p>The children wanted each other to succeed.</p></blockquote>
    <p>These kids reminded us that community can be built in small moments.</p>
    <p class="story-original-credit">Photo &amp; short excerpts: Pink Foundation · Paige Cates. <a href="https://pink.foundation/2026/10/cheering-for-everyone/" target="_blank" rel="noopener">Read the original story ↗</a></p>
    <a class="button dialog-primary" href="#programs" id="story-program-link">Explore the program ↗</a>
  </dialog>
  <dialog id="program-dialog" aria-labelledby="activity-title">
    <button class="dialog-close circle-button" aria-label="Close sample activity">×</button>
    <p class="eyebrow">INSIDE THE PROGRAM / ILLUSTRATIVE ACTIVITY</p>
    <h2 id="activity-title"></h2>
    <ol id="activity-steps"></ol>
    <p class="activity-note">A sample interaction for design review, not an official Pink Foundation lesson or professional guidance.</p>
  </dialog>
  <dialog id="path-dialog" aria-labelledby="path-title">
    <button class="dialog-close circle-button" aria-label="Close sample audience kit">×</button>
    <p class="eyebrow" id="path-kicker">A SAMPLE STARTING POINT</p>
    <h2 id="path-title"></h2>
    <ol id="path-steps"></ol>
    <p class="path-dialog-note">Illustrative ideas for this prototype. Not an official resource, service offer, school partnership, or current volunteer opportunity.</p>
    <div class="path-dialog-links"><a class="text-link" id="path-kit-program" href="#programs">Explore the connected discipline ↗</a><button class="text-link" id="path-gift">Try a giving demo ↗</button></div>
  </dialog>
  <dialog class="library-dialog" id="library-dialog" aria-labelledby="library-entry-title">
    <button class="dialog-close circle-button" aria-label="Close sample library piece">×</button>
    <p class="eyebrow" id="library-entry-kind"></p>
    <img class="source-story-photo" id="library-entry-photo" width="1024" height="683" alt="" hidden>
    <h2 id="library-entry-title"></h2>
    <p id="library-entry-copy"></p>
    <p id="library-entry-reflection"></p>
    <p class="story-original-credit" id="library-entry-credit" hidden><span id="library-entry-byline"></span> <a id="library-original-link" target="_blank" rel="noopener">Read the original story ↗</a></p>
    <p class="related-label">FOLLOW THE CONNECTION</p>
    <a class="text-link" id="library-program-link" href="#programs"></a>
  </dialog>`;

let dialogTrigger;
function openDialog(dialog, trigger) {
  dialogTrigger = trigger;
  trigger.focus({ preventScroll: true });
  dialog.showModal();
}
document.querySelectorAll('[data-open]').forEach((button) =>
  button.addEventListener('click', () => {
    const dialog = document.getElementById(button.dataset.open);
    if (dialog.id === 'program-dialog') {
      const program = programs[selectedProgram];
      document.querySelector('#activity-title').textContent = program.activity;
      const steps = document.querySelector('#activity-steps');
      steps.replaceChildren(
        ...program.steps.map((text) => {
          const step = document.createElement('li');
          step.textContent = text;
          return step;
        }),
      );
    }
    if (dialog.id === 'path-dialog') {
      const audience = audiences[selectedAudience];
      document.querySelector('#path-kicker').textContent = `SAMPLE KIT / ${audience.name.toUpperCase()}`;
      document.querySelector('#path-title').textContent = audience.kit;
      document.querySelector('#path-steps').replaceChildren(
        ...audience.steps.map((text) => {
          const step = document.createElement('li');
          step.textContent = text;
          return step;
        }),
      );
      document.querySelector('#path-gift').hidden = selectedAudience !== 'supporters';
    }
    openDialog(dialog, button);
  }),
);
document.querySelectorAll('[data-entry]').forEach((button) =>
  button.addEventListener('click', () => {
    const entry = library[button.dataset.entry];
    document.querySelector('#library-entry-kind').textContent =
      `${entry.kind} / ${entry.source ? 'PINK FOUNDATION ORIGINAL' : 'ILLUSTRATIVE CONTENT'}`;
    document.querySelector('#library-entry-title').textContent = entry.title;
    document.querySelector('#library-entry-copy').textContent = entry.copy;
    document.querySelector('#library-entry-reflection').textContent = entry.reflection;
    const photo = document.querySelector('#library-entry-photo');
    photo.hidden = !entry.photo;
    if (entry.photo) {
      photo.src = entry.photo;
      photo.alt = entry.photoAlt;
    } else {
      photo.removeAttribute('src');
      photo.alt = '';
    }
    document.querySelector('#library-entry-credit').hidden = !entry.source;
    if (entry.source) {
      document.querySelector('#library-entry-byline').textContent =
        `Photo & short excerpts: Pink Foundation · ${entry.author}.`;
      document.querySelector('#library-original-link').href = entry.source;
    }
    document.querySelector('#library-program-link').textContent = `Explore ${programs[entry.topic].name} ↗`;
    document.querySelector('#library-program-link').dataset.selectProgram = entry.topic;
    openDialog(document.querySelector('#library-dialog'), button);
  }),
);
document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.close();
    }
    if (event.key === 'Tab') {
      const controls = [...dialog.querySelectorAll('button:not([disabled]), a[href], input:not([disabled])')].filter(
        (control) => control.checkVisibility(),
      );
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  dialog.addEventListener('click', (event) => {
    const rect = dialog.getBoundingClientRect();
    if (
      event.target === dialog &&
      (event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom)
    )
      dialog.close();
  });
  dialog.addEventListener('close', () => dialogTrigger?.focus());
});
document
  .querySelector('#story-program-link')
  .addEventListener('click', () => document.querySelector('#story-dialog').close());
document.querySelectorAll('[data-select-program], #path-kit-program, #library-program-link').forEach((link) =>
  link.addEventListener('click', () => {
    const key = link.id === 'path-kit-program' ? audiences[selectedAudience].program : link.dataset.selectProgram;
    selectProgram(key);
    const dialog = link.closest('dialog');
    if (dialog) dialog.close();
  }),
);
document.querySelector('#path-gift').addEventListener('click', () => {
  document.querySelector('#path-dialog').close();
  document.querySelector('[data-open="give-dialog"]').click();
});
document.querySelectorAll('[name="gift"]').forEach((radio) =>
  radio.addEventListener('change', () => {
    document.querySelector('#preview-gift').textContent = `Preview a $${radio.value} gift ↗`;
    document.querySelector('.gift-status').textContent = '';
  }),
);
document.querySelector('#preview-gift')?.addEventListener('click', () => {
  const amount = document.querySelector('[name="gift"]:checked').value;
  document.querySelector('.gift-status').textContent =
    `That’s the feeling! Your sample $${amount} gift is previewed. No money was charged and nothing was submitted.`;
});
document.querySelectorAll('.newsletter').forEach((form) =>
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    form.querySelector('.form-status').textContent =
      'A little joy, delivered — in the real version. This demo hasn’t subscribed you or saved your email.';
    form.reset();
  }),
);

const joyButton = document.querySelector('#joy-button');
if (joyButton) {
  const joys = [
    'YOU BELONG<br>RIGHT HERE',
    'SMALL STEPS.<br>GIANT LEAPS.',
    'CURIOUS IS<br>A SUPERPOWER',
    'PASS THE<br>GOOD AROUND',
    'MORE PLAY.<br>MORE POSSIBILITY.',
  ];
  let joyIndex = 0;
  joyButton.addEventListener('click', () => {
    document.querySelector('#joy-caption').innerHTML = joys[joyIndex % joys.length];
    document.querySelector('#joy-status').textContent = joys[joyIndex % joys.length].replace('<br>', ' ');
    joyIndex += 1;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document
        .querySelector('.play-art')
        .animate(
          [
            { transform: 'rotate(0) scale(1)' },
            { transform: 'rotate(-5deg) scale(.96)' },
            { transform: 'rotate(3deg) scale(1.03)' },
            { transform: 'rotate(0) scale(1)' },
          ],
          { duration: 600, easing: 'ease-out' },
        );
    }
  });
}
