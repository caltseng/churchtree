/* global BABYLON, startLittleScenes */
// Missions page stages and Caleb's poses; the shared kit lives in scenes.js.
startLittleScenes({
  tour: false,
  walkZ: -0.7,
  renderWhenReady: true,
  build(kit) {
    const {
      scene,
      colors,
      material,
      box,
      node,
      spacing,
      sceneIds,
      island,
      bench,
      createSpeechBubble,
      tree,
      table,
      book,
      person,
      facing,
      caleb,
    } = kit;
    function openScripture(parent, x, y, z) {
      const bible = node('open-scripture', [x, y, z], parent);
      box('scripture-cover', 0, 0, 0, 1.05, 0.08, 0.68, 'navy', bible);
      [-0.26, 0.26].forEach((side) => box('scripture-pages', side, 0.065, 0, 0.48, 0.06, 0.61, 'paper', bible));
      box('scripture-bookmark', 0, 0.1, 0.04, 0.035, 0.015, 0.68, 'gold', bible);
      box('page-cross-upright', -0.26, 0.105, -0.02, 0.04, 0.01, 0.25, 'gold', bible);
      box('page-cross-bar', -0.26, 0.105, -0.065, 0.2, 0.01, 0.04, 'gold', bible);
      for (let i = 0; i < 5; i++) box('scripture-line', 0.26, 0.105, -0.2 + i * 0.09, 0.32, 0.01, 0.018, 'ink', bible);
      return bible;
    }
    function buildMissionStages() {
      const roots = Object.fromEntries(
        sceneIds.map((id, index) => {
          const root = node('profile-' + id, [index * spacing, 0, 0]);
          island(root, index, id === 'kingdom-work' ? 'white' : 'grass', 'profile-');
          return [id, root];
        }),
      );
      function planter(root, x, z) {
        box('planter', x, 0.3, z, 0.75, 0.55, 0.75, 'clay', root);
        box('planter-leaves', x, 0.75, z, 0.65, 0.5, 0.65, 'leaf', root);
        [-0.2, 0.2].forEach((dx) => box('garden-flower', x + dx, 1.05, z, 0.15, 0.15, 0.15, 'gold', root));
      }
      function guests(root, spots) {
        return spots.map(([x, z], i) => {
          const guest = person(root, x, z, i ? 'clay' : 'gold', 0.9);
          guest.root.rotation.y = facing(x, z, 0, -0.2);
          return guest;
        });
      }

      const calling = roots.calling;
      bench(calling, 0, 1);
      tree(calling, -2.8, 2.2);
      tree(calling, 2.8, 2.2, true);
      planter(calling, -2, -0.8);
      planter(calling, 2, -0.8);
      [-1.8, -0.9, 0].forEach((z) => box('garden-step', 0, 0.1, z, 1.35, 0.06, 0.45, 'paper', calling));

      const fellowship = roots.fellowship;
      box('chapel', 0, 1.1, 2.5, 2.7, 2.15, 1.7, 'paper', fellowship);
      [-1, 1].forEach((side) => {
        const roof = box('chapel-roof', side * 0.67, 2.45, 2.5, 1.75, 0.16, 2, 'clay', fellowship);
        roof.rotation.z = -side * 0.45;
        box('chapel-window', side * 0.88, 1.5, 1.635, 0.46, 0.7, 0.04, 'blue', fellowship);
      });
      box('chapel-door', 0, 0.65, 1.63, 0.65, 1.2, 0.06, 'wood', fellowship);
      box('chapel-cross-upright', 0, 3.02, 2.5, 0.13, 0.85, 0.13, 'gold', fellowship);
      box('chapel-cross-bar', 0, 3.13, 2.5, 0.52, 0.13, 0.13, 'gold', fellowship);
      table(fellowship, 0, -0.2, 'fellowship');
      openScripture(fellowship, 0, 0.99, -0.2);
      tree(fellowship, -3, 2.4, true);
      planter(fellowship, 2.9, 2.5);
      const churchGuests = guests(fellowship, [
        [1.05, -0.8],
        [1.25, 1],
      ]);

      const familyGarden = roots['family-discernment'];
      tree(familyGarden, -2.7, 2.4);
      tree(familyGarden, 2.7, 2.4);
      bench(familyGarden, 1.2, 2.1, 'garden', 2.2);
      [-2.6, 2.6].forEach((x) => planter(familyGarden, x, -0.9));
      box('shared-garden-path', 0, 0.1, 0.1, 2.6, 0.07, 4.6, 'paper', familyGarden);
      function familyMember(role, x, z, outfit, scale) {
        const actor = person(familyGarden, x, z, outfit, scale);
        actor.root.name = 'family-' + role;
        actor.capBrim.setEnabled(false);
        if (role !== 'boy') {
          box('family-hair-back', 0, 1.66, 0.26, 0.65, 0.82, 0.14, 'hair', actor.root);
          [-1, 1].forEach((side) =>
            box('family-hair-side', side * 0.3, 1.65, 0.035, 0.12, 0.72, 0.48, 'hair', actor.root),
          );
          box('family-dress', 0, 0.55, 0, 0.84, 0.4, 0.48, outfit, actor.root);
        }
        return actor;
      }
      const familyCompanion = familyMember('woman', 0.85, 0.1, 'navy', 0.94);
      const children = [
        familyMember('girl', -0.45, -1.1, '#c995b5', 0.58),
        familyMember('boy', 0.7, -1.1, 'blue', 0.5),
      ];
      [familyCompanion, ...children].forEach((actor) => (actor.root.rotation.y = -0.18));

      const kingdom = roots['kingdom-work'];
      box('community-workshop-wall', 0, 1.75, 3.3, 7.6, 3.5, 0.15, 'wall', kingdom);
      [-2.7, 2.7].forEach((x) => box('workshop-window', x, 2, 3.2, 1.15, 1.2, 0.05, 'blue', kingdom));
      box('workshop-cross-upright', 0, 2.75, 3.18, 0.12, 0.75, 0.06, 'gold', kingdom);
      box('workshop-cross-bar', 0, 2.9, 3.18, 0.48, 0.12, 0.06, 'gold', kingdom);
      table(kingdom, 0, -0.35, 'kingdom');
      const learningScreens = [];
      [-0.85, 0.85].forEach((x) => {
        box('shared-laptop-base', x, 1.27, -0.55, 0.95, 0.06, 0.55, 'navy', kingdom);
        box('shared-laptop-lid', x, 1.57, -0.25, 0.95, 0.6, 0.06, 'navy', kingdom);
        box('shared-laptop-screen', x, 1.57, -0.29, 0.82, 0.47, 0.02, 'screen', kingdom);
        for (let i = 0; i < 3; i++)
          learningScreens.push(
            box('shared-code', x - 0.04, 1.7 - i * 0.12, -0.305, 0.5, 0.025, 0.01, i === 1 ? 'gold' : 'teal', kingdom),
          );
      });
      book(kingdom, -2.7, 0.35, 0.8, 'navy');
      planter(kingdom, 3, 1.8);
      const learners = guests(kingdom, [
        [-1.4, -1.4],
        [1.45, -1.4],
      ]);

      const exploration = roots.exploration;
      table(exploration, 0, -0.3, 'exploration');
      box('possibility-map', 0, 1.27, -0.3, 2.8, 0.05, 1.25, 'blue', exploration);
      [
        [-0.9, -0.45, 0.7, 0.5],
        [-0.3, -0.12, 0.4, 0.55],
        [0.55, -0.4, 1.1, 0.35],
        [0.9, 0.05, 0.4, 0.35],
      ].forEach(([x, z, w, d]) => box('schematic-land', x, 1.31, z, w, 0.03, d, 'leaf', exploration));
      const possibilities = [-0.65, 0.05, 0.75].map((x, i) => {
        const marker = node('possible-place', [x, 1.35, -0.3 + (i % 2) * 0.28], exploration);
        box('possible-place-post', 0, 0.12, 0, 0.055, 0.25, 0.055, 'gold', marker);
        box('possible-place-marker', 0, 0.28, 0, 0.16, 0.16, 0.16, 'gold', marker);
        return marker;
      });
      box('travel-case', -2.45, 0.6, -0.5, 0.7, 1.05, 0.4, 'clay', exploration);
      box('case-handle', -2.45, 1.19, -0.5, 0.3, 0.12, 0.12, 'gold', exploration);
      box('globe-base', 2.6, 0.17, 1.6, 1, 0.2, 0.85, 'wood', exploration);
      box('globe-stand', 2.6, 0.55, 1.6, 0.16, 0.8, 0.16, 'gold', exploration);
      const globeFrame = node('tilted-globe-frame', [2.6, 1.85, 1.6], exploration);
      globeFrame.rotation.z = -0.3;
      const meridian = BABYLON.MeshBuilder.CreateTorus(
        'globe-meridian-frame',
        { diameter: 1.96, thickness: 0.065, tessellation: 32 },
        scene,
      );
      meridian.parent = globeFrame;
      meridian.rotation.x = Math.PI / 2;
      meridian.material = material(colors.gold);
      box('globe-axis', 0, 0, 0, 0.055, 2.05, 0.055, 'gold', globeFrame);
      const globe = node('possibility-globe', [0, 0, 0], globeFrame);
      const sphere = BABYLON.MeshBuilder.CreateSphere('schematic-globe', { diameter: 1.75, segments: 16 }, scene);
      sphere.parent = globe;
      const atlas = new BABYLON.DynamicTexture('schematic-world-atlas', { width: 512, height: 256 }, scene, false);
      const atlasContext = atlas.getContext();
      atlasContext.fillStyle = '#367d9c';
      atlasContext.fillRect(0, 0, 512, 256);
      atlasContext.strokeStyle = '#8dc6d1';
      atlasContext.lineWidth = 3;
      for (let x = 0; x <= 512; x += 64) {
        atlasContext.beginPath();
        atlasContext.moveTo(x, 0);
        atlasContext.lineTo(x, 256);
        atlasContext.stroke();
      }
      for (let y = 32; y < 256; y += 32) {
        atlasContext.beginPath();
        atlasContext.moveTo(0, y);
        atlasContext.lineTo(512, y);
        atlasContext.stroke();
      }
      const continents = [
        [
          [60, 38],
          [95, 20],
          [133, 24],
          [149, 50],
          [135, 74],
          [110, 78],
          [100, 100],
          [83, 93],
          [75, 68],
          [62, 66],
        ],
        [
          [105, 110],
          [124, 105],
          [150, 129],
          [144, 156],
          [129, 185],
          [119, 207],
          [106, 170],
          [101, 130],
        ],
        [
          [135, 12],
          [162, 10],
          [173, 23],
          [153, 34],
          [139, 27],
        ],
        [
          [245, 43],
          [265, 36],
          [287, 45],
          [280, 61],
          [257, 64],
          [240, 57],
        ],
        [
          [239, 80],
          [275, 72],
          [298, 105],
          [281, 137],
          [268, 163],
          [251, 150],
          [236, 119],
        ],
        [
          [279, 42],
          [332, 24],
          [392, 29],
          [451, 55],
          [437, 81],
          [406, 86],
          [391, 110],
          [362, 115],
          [338, 97],
          [299, 82],
          [291, 62],
        ],
        [
          [390, 163],
          [415, 152],
          [445, 167],
          [434, 190],
          [402, 190],
        ],
      ];
      atlasContext.fillStyle = '#a3c888';
      atlasContext.strokeStyle = '#42694f';
      atlasContext.lineWidth = 2;
      continents.forEach((points) => {
        atlasContext.beginPath();
        points.forEach(([x, y], i) => (i ? atlasContext.lineTo(x, y) : atlasContext.moveTo(x, y)));
        atlasContext.closePath();
        atlasContext.fill();
        atlasContext.stroke();
      });
      atlasContext.fillStyle = '#e9eddd';
      atlasContext.fillRect(0, 240, 512, 16);
      atlas.update(false);
      const globeMaterial = new BABYLON.StandardMaterial('atlas-globe', scene);
      globeMaterial.diffuseTexture = atlas;
      globeMaterial.diffuseColor = BABYLON.Color3.White();
      globeMaterial.specularColor = BABYLON.Color3.Black();
      sphere.material = globeMaterial;
      const explorationGuests = guests(exploration, [[1.7, 0.6]]);

      const conversation = roots.conversation;
      box('welcome-wall', 0, 1.45, 2.8, 3.4, 2.8, 0.16, 'paper', conversation);
      box('open-doorway', 0, 1.18, 2.69, 1.05, 2.25, 0.06, 'navy', conversation);
      const door = box('welcome-door', -0.53, 1.18, 2.3, 0.9, 2.25, 0.08, 'wood', conversation);
      door.rotation.y = -0.65;
      [-2.4, 2.4].forEach((x) => planter(conversation, x, 2));
      table(conversation, 0, -0.1, 'conversation');
      book(conversation, 0, 0.98, -0.1, 'clay');
      const conversationGuests = guests(conversation, [[1.2, -0.55]]);
      const { root: dialogue } = createSpeechBubble(conversation, 'welcome-dialogue', 'welcome');
      dialogue.position.y = 2.5;
      return {
        churchGuests,
        familyCompanion,
        children,
        learners,
        learningScreens,
        possibilities,
        globe,
        explorationGuests,
        conversationGuests,
        dialogue,
      };
    }
    const missionStages = buildMissionStages();
    const callingBible = openScripture(caleb.root, 0, 1.03, -0.5);
    callingBible.setEnabled(false);

    function accessories(activeId, still) {
      callingBible.setEnabled(activeId === 'calling' && still);
    }
    function pose(id, time, positionX) {
      const gesture = Math.sin(time * 2.5);
      if (id === 'calling') {
        caleb.root.position.set(positionX, 0.04, 1);
        caleb.root.rotation.x = 0.045;
        caleb.arms.forEach((arm) => (arm.rotation.x = 1.25));
        callingBible.rotation.x = -0.08;
      } else if (id === 'family-discernment') {
        caleb.root.position.set(positionX - 0.75, Math.abs(gesture) * 0.03, 0.1);
        const family = [caleb, missionStages.familyCompanion, ...missionStages.children];
        family.forEach((actor, i) => {
          const stride = Math.sin(time * 2.5 + i * 0.4) * 0.22;
          actor.legs[0].rotation.x = stride;
          actor.legs[1].rotation.x = -stride;
          actor.arms[0].rotation.x = -stride * 0.5;
          actor.arms[1].rotation.x = stride * 0.5;
          if (i) actor.root.position.y = Math.abs(stride) * 0.1;
        });
      } else {
        const talking = id === 'conversation';
        caleb.root.position.set(positionX - 0.85, 0, 0.8);
        caleb.root.rotation.y = facing(-0.85, 0.8, talking ? 1.2 : 0.3, talking ? -0.55 : -0.2);
        caleb.arms[1].rotation.set(talking ? 0.55 : 1.2, 0, -0.2 + gesture * 0.08);
        caleb.arms[0].rotation.x = 0.2;
        const companions =
          id === 'fellowship'
            ? missionStages.churchGuests
            : id === 'kingdom-work'
              ? missionStages.learners
              : id === 'exploration'
                ? missionStages.explorationGuests
                : missionStages.conversationGuests;
        companions.forEach((guest, i) => {
          guest.arms[0].rotation.x = 0.45 + Math.sin(time * 2 + i) * 0.12;
          guest.root.rotation.x = Math.sin(time * 1.4 + i) * 0.025;
        });
        if (id === 'kingdom-work') {
          missionStages.learningScreens.forEach((line, i) => (line.scaling.x = 0.8 + Math.sin(time * 2 + i) * 0.2));
        } else if (id === 'exploration') {
          missionStages.possibilities.forEach((marker, i) =>
            marker.scaling.setAll(1 + Math.sin(time * 1.5 + i * 2) * 0.12),
          );
          missionStages.globe.rotation.y = time * 0.18;
        } else if (talking) {
          const guestSpeaking = Math.floor(time / 3) % 2;
          missionStages.dialogue.position.set(guestSpeaking ? 1.2 : -0.85, 2.5, guestSpeaking ? -0.55 : 0.8);
          missionStages.dialogue.rotation.y = -0.6;
        }
      }
    }
    return {
      animated: Object.values(missionStages)
        .flat()
        .map((actor) => actor.root || actor),
      seated: ['calling'],
      accessories,
      pose,
    };
  },
});
