/* global BABYLON, startLittleScenes */
// Missions page stages and Caleb's poses; the shared kit lives in scenes.js.
startLittleScenes({
  tour: false,
  walkZ: -.7,
  renderWhenReady: true,
  build(kit) {
    const {
      scene, colors, material, box, node, spacing, sceneIds, island, bench, createSpeechBubble, tree, table, book, person, facing, caleb
    } = kit;
    function openScripture(parent, x, y, z) {
      const bible = node("open-scripture", [x, y, z], parent);
      box("scripture-cover", 0, 0, 0, 1.05, .08, .68, "navy", bible);
      [-.26, .26].forEach((side) => box("scripture-pages", side, .065, 0, .48, .06, .61, "paper", bible));
      box("scripture-bookmark", 0, .1, .04, .035, .015, .68, "gold", bible);
      box("page-cross-upright", -.26, .105, -.02, .04, .01, .25, "gold", bible);
      box("page-cross-bar", -.26, .105, -.065, .2, .01, .04, "gold", bible);
      for (let i = 0; i < 5; i++) box("scripture-line", .26, .105, -.2 + i * .09, .32, .01, .018, "ink", bible);
      return bible;
    }
    function buildMissionStages() {
      const roots = Object.fromEntries(sceneIds.map((id, index) => {
        const root = node("profile-" + id, [index * spacing, 0, 0]);
        island(root, index, id === "kingdom-work" ? "white" : "grass", "profile-");
        return [id, root];
      }));
      function planter(root, x, z) {
        box("planter", x, .3, z, .75, .55, .75, "clay", root);
        box("planter-leaves", x, .75, z, .65, .5, .65, "leaf", root);
        [-.2, .2].forEach((dx) => box("garden-flower", x + dx, 1.05, z, .15, .15, .15, "gold", root));
      }
      function guests(root, spots) {
        return spots.map(([x, z], i) => {
          const guest = person(root, x, z, i ? "clay" : "gold", .9);
          guest.root.rotation.y = facing(x, z, 0, -.2);
          return guest;
        });
      }

      const calling = roots.calling;
      bench(calling, 0, 1);
      tree(calling, -2.8, 2.2);
      tree(calling, 2.8, 2.2, true);
      planter(calling, -2, -.8);
      planter(calling, 2, -.8);
      [-1.8, -.9, 0].forEach((z) => box("garden-step", 0, .1, z, 1.35, .06, .45, "paper", calling));

      const fellowship = roots.fellowship;
      box("chapel", 0, 1.1, 2.5, 2.7, 2.15, 1.7, "paper", fellowship);
      [-1, 1].forEach((side) => {
        const roof = box("chapel-roof", side * .67, 2.45, 2.5, 1.75, .16, 2, "clay", fellowship);
        roof.rotation.z = -side * .45;
        box("chapel-window", side * .88, 1.5, 1.635, .46, .7, .04, "blue", fellowship);
      });
      box("chapel-door", 0, .65, 1.63, .65, 1.2, .06, "wood", fellowship);
      box("chapel-cross-upright", 0, 3.02, 2.5, .13, .85, .13, "gold", fellowship);
      box("chapel-cross-bar", 0, 3.13, 2.5, .52, .13, .13, "gold", fellowship);
      table(fellowship, 0, -.2, "fellowship");
      openScripture(fellowship, 0, .99, -.2);
      tree(fellowship, -3, 2.4, true);
      planter(fellowship, 2.9, 2.5);
      const churchGuests = guests(fellowship, [[1.05, -.8], [1.25, 1]]);

      const familyGarden = roots["family-discernment"];
      tree(familyGarden, -2.7, 2.4);
      tree(familyGarden, 2.7, 2.4);
      bench(familyGarden, 1.2, 2.1, "garden", 2.2);
      [-2.6, 2.6].forEach((x) => planter(familyGarden, x, -.9));
      box("shared-garden-path", 0, .1, .1, 2.6, .07, 4.6, "paper", familyGarden);
      function familyMember(role, x, z, outfit, scale) {
        const actor = person(familyGarden, x, z, outfit, scale);
        actor.root.name = "family-" + role;
        actor.capBrim.setEnabled(false);
        if (role !== "boy") {
          box("family-hair-back", 0, 1.66, .26, .65, .82, .14, "hair", actor.root);
          [-1, 1].forEach((side) => box("family-hair-side", side * .3, 1.65, .035, .12, .72, .48, "hair", actor.root));
          box("family-dress", 0, .55, 0, .84, .4, .48, outfit, actor.root);
        }
        return actor;
      }
      const familyCompanion = familyMember("woman", .85, .1, "navy", .94);
      const children = [
        familyMember("girl", -.45, -1.1, "#c995b5", .58),
        familyMember("boy", .7, -1.1, "blue", .5)
      ];
      [familyCompanion, ...children].forEach((actor) => actor.root.rotation.y = -.18);

      const kingdom = roots["kingdom-work"];
      box("community-workshop-wall", 0, 1.75, 3.3, 7.6, 3.5, .15, "wall", kingdom);
      [-2.7, 2.7].forEach((x) => box("workshop-window", x, 2, 3.2, 1.15, 1.2, .05, "blue", kingdom));
      box("workshop-cross-upright", 0, 2.75, 3.18, .12, .75, .06, "gold", kingdom);
      box("workshop-cross-bar", 0, 2.9, 3.18, .48, .12, .06, "gold", kingdom);
      table(kingdom, 0, -.35, "kingdom");
      const learningScreens = [];
      [-.85, .85].forEach((x) => {
        box("shared-laptop-base", x, 1.27, -.55, .95, .06, .55, "navy", kingdom);
        box("shared-laptop-lid", x, 1.57, -.25, .95, .6, .06, "navy", kingdom);
        box("shared-laptop-screen", x, 1.57, -.29, .82, .47, .02, "screen", kingdom);
        for (let i = 0; i < 3; i++) learningScreens.push(box("shared-code", x - .04, 1.7 - i * .12, -.305, .5, .025, .01, i === 1 ? "gold" : "teal", kingdom));
      });
      book(kingdom, -2.7, .35, .8, "navy");
      planter(kingdom, 3, 1.8);
      const learners = guests(kingdom, [[-1.4, -1.4], [1.45, -1.4]]);

      const exploration = roots.exploration;
      table(exploration, 0, -.3, "exploration");
      box("possibility-map", 0, 1.27, -.3, 2.8, .05, 1.25, "blue", exploration);
      [[-.9, -.45, .7, .5], [-.3, -.12, .4, .55], [.55, -.4, 1.1, .35], [.9, .05, .4, .35]].forEach(([x, z, w, d]) => box("schematic-land", x, 1.31, z, w, .03, d, "leaf", exploration));
      const possibilities = [-.65, .05, .75].map((x, i) => {
        const marker = node("possible-place", [x, 1.35, -.3 + (i % 2) * .28], exploration);
        box("possible-place-post", 0, .12, 0, .055, .25, .055, "gold", marker);
        box("possible-place-marker", 0, .28, 0, .16, .16, .16, "gold", marker);
        return marker;
      });
      box("travel-case", -2.45, .6, -.5, .7, 1.05, .4, "clay", exploration);
      box("case-handle", -2.45, 1.19, -.5, .3, .12, .12, "gold", exploration);
      box("globe-base", 2.6, .17, 1.6, 1, .2, .85, "wood", exploration);
      box("globe-stand", 2.6, .55, 1.6, .16, .8, .16, "gold", exploration);
      const globeFrame = node("tilted-globe-frame", [2.6, 1.85, 1.6], exploration);
      globeFrame.rotation.z = -.3;
      const meridian = BABYLON.MeshBuilder.CreateTorus("globe-meridian-frame", { diameter: 1.96, thickness: .065, tessellation: 32 }, scene);
      meridian.parent = globeFrame;
      meridian.rotation.x = Math.PI / 2;
      meridian.material = material(colors.gold);
      box("globe-axis", 0, 0, 0, .055, 2.05, .055, "gold", globeFrame);
      const globe = node("possibility-globe", [0, 0, 0], globeFrame);
      const sphere = BABYLON.MeshBuilder.CreateSphere("schematic-globe", { diameter: 1.75, segments: 16 }, scene);
      sphere.parent = globe;
      const atlas = new BABYLON.DynamicTexture("schematic-world-atlas", { width: 512, height: 256 }, scene, false);
      const atlasContext = atlas.getContext();
      atlasContext.fillStyle = "#367d9c";
      atlasContext.fillRect(0, 0, 512, 256);
      atlasContext.strokeStyle = "#8dc6d1";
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
        [[60, 38], [95, 20], [133, 24], [149, 50], [135, 74], [110, 78], [100, 100], [83, 93], [75, 68], [62, 66]],
        [[105, 110], [124, 105], [150, 129], [144, 156], [129, 185], [119, 207], [106, 170], [101, 130]],
        [[135, 12], [162, 10], [173, 23], [153, 34], [139, 27]],
        [[245, 43], [265, 36], [287, 45], [280, 61], [257, 64], [240, 57]],
        [[239, 80], [275, 72], [298, 105], [281, 137], [268, 163], [251, 150], [236, 119]],
        [[279, 42], [332, 24], [392, 29], [451, 55], [437, 81], [406, 86], [391, 110], [362, 115], [338, 97], [299, 82], [291, 62]],
        [[390, 163], [415, 152], [445, 167], [434, 190], [402, 190]]
      ];
      atlasContext.fillStyle = "#a3c888";
      atlasContext.strokeStyle = "#42694f";
      atlasContext.lineWidth = 2;
      continents.forEach((points) => {
        atlasContext.beginPath();
        points.forEach(([x, y], i) => i ? atlasContext.lineTo(x, y) : atlasContext.moveTo(x, y));
        atlasContext.closePath();
        atlasContext.fill();
        atlasContext.stroke();
      });
      atlasContext.fillStyle = "#e9eddd";
      atlasContext.fillRect(0, 240, 512, 16);
      atlas.update(false);
      const globeMaterial = new BABYLON.StandardMaterial("atlas-globe", scene);
      globeMaterial.diffuseTexture = atlas;
      globeMaterial.diffuseColor = BABYLON.Color3.White();
      globeMaterial.specularColor = BABYLON.Color3.Black();
      sphere.material = globeMaterial;
      const explorationGuests = guests(exploration, [[1.7, .6]]);

      const conversation = roots.conversation;
      box("welcome-wall", 0, 1.45, 2.8, 3.4, 2.8, .16, "paper", conversation);
      box("open-doorway", 0, 1.18, 2.69, 1.05, 2.25, .06, "navy", conversation);
      const door = box("welcome-door", -.53, 1.18, 2.3, .9, 2.25, .08, "wood", conversation);
      door.rotation.y = -.65;
      [-2.4, 2.4].forEach((x) => planter(conversation, x, 2));
      table(conversation, 0, -.1, "conversation");
      book(conversation, 0, .98, -.1, "clay");
      const conversationGuests = guests(conversation, [[1.2, -.55]]);
      const { root: dialogue } = createSpeechBubble(conversation, "welcome-dialogue", "welcome");
      dialogue.position.y = 2.5;
      return { churchGuests, familyCompanion, children, learners, learningScreens, possibilities, globe, explorationGuests, conversationGuests, dialogue };
    }
    const missionStages = buildMissionStages();
    const callingBible = openScripture(caleb.root, 0, 1.03, -.5);
    callingBible.setEnabled(false);

    function accessories(activeId, still) {
      callingBible.setEnabled(activeId === "calling" && still);
    }
    function pose(id, time, positionX) {
      const gesture = Math.sin(time * 2.5);
      if (id === "calling") {
        caleb.root.position.set(positionX, .04, 1);
        caleb.root.rotation.x = .045;
        caleb.arms.forEach((arm) => arm.rotation.x = 1.25);
        callingBible.rotation.x = -.08;
      } else if (id === "family-discernment") {
        caleb.root.position.set(positionX - .75, Math.abs(gesture) * .03, .1);
        const family = [caleb, missionStages.familyCompanion, ...missionStages.children];
        family.forEach((actor, i) => {
          const stride = Math.sin(time * 2.5 + i * .4) * .22;
          actor.legs[0].rotation.x = stride;
          actor.legs[1].rotation.x = -stride;
          actor.arms[0].rotation.x = -stride * .5;
          actor.arms[1].rotation.x = stride * .5;
          if (i) actor.root.position.y = Math.abs(stride) * .1;
        });
      } else {
        const talking = id === "conversation";
        caleb.root.position.set(positionX - .85, 0, .8);
        caleb.root.rotation.y = facing(-.85, .8, talking ? 1.2 : .3, talking ? -.55 : -.2);
        caleb.arms[1].rotation.set(talking ? .55 : 1.2, 0, -.2 + gesture * .08);
        caleb.arms[0].rotation.x = .2;
        const companions = id === "fellowship" ? missionStages.churchGuests
          : id === "kingdom-work" ? missionStages.learners
          : id === "exploration" ? missionStages.explorationGuests
          : missionStages.conversationGuests;
        companions.forEach((guest, i) => {
          guest.arms[0].rotation.x = .45 + Math.sin(time * 2 + i) * .12;
          guest.root.rotation.x = Math.sin(time * 1.4 + i) * .025;
        });
        if (id === "kingdom-work") {
          missionStages.learningScreens.forEach((line, i) => line.scaling.x = .8 + Math.sin(time * 2 + i) * .2);
        } else if (id === "exploration") {
          missionStages.possibilities.forEach((marker, i) => marker.scaling.setAll(1 + Math.sin(time * 1.5 + i * 2) * .12));
          missionStages.globe.rotation.y = time * .18;
        } else if (talking) {
          const guestSpeaking = Math.floor(time / 3) % 2;
          missionStages.dialogue.position.set(guestSpeaking ? 1.2 : -.85, 2.5, guestSpeaking ? -.55 : .8);
          missionStages.dialogue.rotation.y = -.6;
        }
      }
    }
    return {
      animated: Object.values(missionStages).flat().map((actor) => actor.root || actor),
      seated: ["calling"],
      accessories,
      pose
    };
  }
});
