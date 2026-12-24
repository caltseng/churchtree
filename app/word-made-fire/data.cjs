// Inventory/titles: owner-export manifest, 2026-12-01: 14 songs; 2 more owner
// exports added 2026-12-04 from the refreshed playlist. 2026-12-05 sync with the
// playlist (authoritative): 3 owner exports added and Shepherd with Justice
// (a82c25d3) removed because it left the playlist.
// 2026-12-14 complete playlist: Cinematic Lamb (801c5fd5) retired; two distinct
// owner exports added (19 active recording UUIDs; see tracking.json).
// 2026-12-23 complete playlist: five new owner exports, none removed.
// 2026-12-24 all additions are active; Withstand Him uses its owner-approved AI imagery.
// Exact playlist membership and cross-platform delivery remain in tracking.json.
// Existing style labels: signed-out playlist DOM, 2026-11-28T22:02:43.065Z;
// later songs: signed-out playlist API and song pages, 2026-12-04, 2026-12-05 and 2026-12-14.
// Styles are public labels. References/translation mappings are owner requests,
// supported by unique title/passage correspondence, not verified recording text.
// Artwork: exact-song large image preloads and loaded playlist thumbnails,
// verified signed-out on 2026-11-29. Local JPEGs retain the source bytes.
// The two 2026-12-02 replacement covers were verified against exact-song metadata.
module.exports = {
  playlistUrl: 'https://suno.com/playlist/b184ad9d-0841-4a49-822f-9f94f06e2706',
  playback: require('./playback.json'),
  delivery: require('./delivery.json'),
  requests: [
    {
      id: 1,
      reference: { book: '1 Corinthians', chapter: 15, start: 54, end: 57 },
      translation: 'NIV',
      inspiration: 'Melodic hip-hop',
      descriptors: 'Thunderous 808s, bold brass, syncopated drums, triumphant sing-rap, call-and-response',
    },
    {
      id: 2,
      reference: { book: 'James', chapter: 1, start: 27, end: 27 },
      translation: 'NIV',
      inspiration: 'Heavy trap hip-hop',
      descriptors: 'Distorted 808s, sliding bass, aggressive kicks, rapid hi-hats, dark funky groove',
    },
    {
      id: 3,
      reference: { book: 'James', chapter: 3, start: 16, end: 18 },
      translation: 'NIV',
      inspiration: 'Forrest Frank / Christian pop-rap',
      descriptors: 'Soulful samples, bright piano, funky bass, gospel harmonies, sunny melodic vocals',
    },
    {
      id: 4,
      reference: { book: 'Ezekiel', chapter: 11, start: 19, end: 20 },
      translation: 'NIV',
      inspiration: 'Melodic dubstep',
      descriptors: 'Growling bass, metallic synths, half-time drums, emotional vocals, euphoric drops',
    },
    {
      id: 5,
      reference: { book: 'James', chapter: 1, start: 2, end: 4 },
      translation: 'NIV',
      inspiration: 'Sail - AWOLNATION / industrial dubstep',
      descriptors: 'Distorted synth bass, stomping drums, gritty vocals, hypnotic riffs, defiant energy',
    },
    {
      id: 6,
      reference: { book: 'Jeremiah', chapter: 29, start: 7, end: 7 },
      translation: 'NIV',
      inspiration: 'String-driven melodic EDM',
      descriptors: 'Rhythmic cello, double bass ostinato, electronic drums, cinematic strings, euphoric drops',
    },
    {
      id: 7,
      reference: { book: 'Revelation', chapter: 21, start: 3, end: 5 },
      translation: 'NIV',
      inspiration: 'Epic cinematic dubstep',
      descriptors: 'Massive sub-bass, soaring synths, escalating tension, triumphant making-everything-new climax',
    },
    {
      id: 8,
      reference: { book: 'Joshua', chapter: 3, start: 5, end: 5 },
      translation: 'NIV',
      inspiration: 'Heavy dubstep / industrial electronica',
      descriptors: 'Robotic wobble bass, glitchy arpeggios, distorted synths, futuristic atmosphere, devastating drops',
    },
    {
      id: 9,
      reference: { book: '2 Corinthians', chapter: 12, start: 9, end: 9 },
      translation: 'NIV',
      inspiration: 'Summer - Calvin Harris / progressive house',
      descriptors: 'Bright sawtooth synths, sidechained bass, four-on-floor drums, euphoric festival energy',
    },
    {
      id: 10,
      reference: { book: 'Ezekiel', chapter: 34, start: 15, end: 16 },
      translation: 'NIV',
      inspiration: 'Danny Go / bass house',
      descriptors: 'Playful dance-pop, rubbery synth bass, heavy kicks, animated vocals, energetic chants',
    },
    {
      id: 11,
      reference: { book: 'Colossians', chapter: 1, start: 15, end: 20 },
      translation: 'NIV',
      inspiration: 'Forrest Frank / Christian pop-rap',
      descriptors: 'Vintage soul samples, funky bass, bright piano, melodic rap, gospel harmonies',
    },
    {
      id: 12,
      reference: { book: 'Colossians', chapter: 1, start: 15, end: 20 },
      translation: 'ESV',
      inspiration: 'Forrest Frank / Christian pop-rap',
      descriptors: 'Soulful hip-hop, heavy sub-bass, catchy sung chorus, conversational rap',
    },
    {
      id: 13,
      reference: { book: 'Colossians', chapter: 1, start: 15, end: 18 },
      translation: 'NKJV',
      inspiration: 'Forrest Frank / Christian pop-rap',
      descriptors: 'Funky bass guitar, massive sub-bass, playful flow, triumphant gospel harmonies',
    },
    {
      id: 14,
      reference: { book: 'Ezekiel', chapter: 44, start: 28, end: 28 },
      translation: 'NIV',
      inspiration: 'Paper Planes - M.I.A. / alternative hip-hop',
      descriptors: 'Looping guitar riff, rolling bass, boom-bap drums, quirky electronic effects, deadpan vocals',
    },
    {
      id: 15,
      reference: { book: '1 Corinthians', chapter: 10, start: 31, end: 31 },
      translation: 'NIV',
      inspiration: 'Modern bass-heavy hip-hop',
      descriptors: 'Thunderous 808s, bold brass, baritone sing-rap, syncopated drums, explosive call-and-response',
    },
  ],
  songs: [
    {
      id: 'a6d81126-f152-4f1b-b696-98999dac5cb4',
      title: 'Death Swallowed Up',
      references: [{ book: '1 Corinthians', chapter: 15, start: 54, end: 57 }],
      styles: ['hip-hop'],
      embed: 'suno',
      requestId: 1,
      mappingEvidence:
        'Requested passage: 1 Corinthians 15:54-57. Death swallowed up uniquely corresponds to the victory request and melodic hip-hop brief. Recording text and translation unverified.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_a6d81126-f152-4f1b-b696-98999dac5cb4.jpeg',
        sha256: '7e8fd9060cbf2f2fe75df8334a5a7e7d812f65900983237960619acce9225503',
      },
    },
    {
      id: '6e4fce44-cb9c-4bff-a420-250524b25be3',
      title: 'Heart of Flesh',
      references: [{ book: 'Ezekiel', chapter: 11, start: 19, end: 20 }],
      styles: ['dubstep'],
      embed: 'suno',
      requestId: 4,
      mappingEvidence:
        'Requested passage: Ezekiel 11:19-20. Heart of flesh uniquely corresponds to the heart-of-stone request and dubstep brief. Recording text and translation unverified.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_6e4fce44-cb9c-4bff-a420-250524b25be3.jpeg',
        sha256: 'd46dcf0cd41a411cadc6fa1a08ffe103b27657d2f66ef3b29e0d4b675c95e673',
      },
    },
    {
      id: '9eb6a528-01e5-47fd-bae3-7a885e8c7c98',
      title: 'Pure & Faultless',
      references: [{ book: 'James', chapter: 1, start: 27, end: 27 }],
      styles: ['trap'],
      embed: 'suno',
      requestId: 2,
      mappingEvidence:
        'Original public title James One Twenty-Seven explicitly identifies James 1:27; exactly one request in the original brief has that passage. Same UUID renamed in the 2026-12-01 export manifest. Recording text and translation unverified.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_9eb6a528-01e5-47fd-bae3-7a885e8c7c98.jpeg',
        sha256: 'a1c1881a5b6343a6ec3ac8a5a1a90f7232a9746a4a6701ac8fb7cc2aa2262798',
      },
    },
    {
      id: '5e70d401-e4cc-4da5-9f53-d5d358fcf6d8',
      title: 'Nothing Lacking',
      references: [{ book: 'James', chapter: 1, start: 2, end: 4 }],
      styles: ['electronic rock'],
      embed: 'suno',
      requestId: 5,
      mappingEvidence:
        'Original public title James One, Two Through Four explicitly identifies James 1:2-4; exactly one request in the original brief has that passage. Same UUID renamed in the 2026-12-01 export manifest. Recording text and translation unverified.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_5e70d401-e4cc-4da5-9f53-d5d358fcf6d8.jpeg',
        sha256: '55c2a1abbeecbf7ff188895301fb5bf8017fb4191094c9ca45bfd0e655e839ee',
      },
    },
    {
      id: 'bffc0b2c-ddb7-4d76-8cac-952f179fa356',
      title: 'Seek the Peace',
      references: [{ book: 'Jeremiah', chapter: 29, start: 7, end: 7 }],
      styles: ['EDM'],
      embed: 'suno',
      requestId: 6,
      mappingEvidence:
        'The original brief has one Jeremiah request, Jeremiah 29:7; original public chapter title Jeremiah 29 and EDM style correspond uniquely within that brief. Same UUID renamed in the 2026-12-01 export manifest. The verse is requested, not established by the chapter title or recording text.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_bffc0b2c-ddb7-4d76-8cac-952f179fa356.jpeg',
        sha256: '91d5e3c643a26d9d62897e9deddbfd91d42d9a312fac447c931f4cb17c9f2fa0',
      },
    },
    {
      id: '527af301-10cd-4c71-8ade-896a1f7068eb',
      title: 'I Am Making Everything New',
      references: [{ book: 'Revelation', chapter: 21, start: 3, end: 5 }],
      styles: ['dubstep'],
      embed: 'suno',
      requestId: 7,
      mappingEvidence:
        'Requested passage: Revelation 21:3-5. Making everything new uniquely corresponds to the Everything New request and cinematic dubstep brief. Recording text and translation unverified.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_527af301-10cd-4c71-8ade-896a1f7068eb.jpeg',
        sha256: '5ceb82b2a7e8328bc3e53f533542139a08f72085886dd8e933944c93bbb15bae',
      },
    },
    {
      id: 'f814a483-a16c-4887-a2a4-94ab11e40ed2',
      title: "Tomorrow's Wonders",
      references: [{ book: 'Joshua', chapter: 3, start: 5, end: 5 }],
      styles: ['Industrial dubstep'],
      embed: 'suno',
      requestId: 8,
      mappingEvidence:
        'Original public title Joshua Three, Five explicitly identifies Joshua 3:5; exactly one request in the original brief has that passage. Same UUID renamed in the 2026-12-01 export manifest. Recording text and translation unverified.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_ast_01a2347a-ba67-76e4-b765-72f8051232a7.jpeg',
        sourceSongUrl: 'https://suno.com/song/f814a483-a16c-4887-a2a4-94ab11e40ed2',
        sha256: '7537c2f3d4939b25f7ff7eb0fd88eb359b54761a4d6ea0b261172cca4e52a988',
      },
    },
    {
      id: 'dfea823a-2f75-4aca-ad33-228c14ccadd8',
      title: 'Sow in Peace',
      references: [{ book: 'James', chapter: 3, start: 16, end: 18 }],
      styles: ['Christian pop-rap'],
      embed: 'suno',
      requestId: 3,
      mappingEvidence:
        'Requested passage: James 3:16-18. Sowing in peace uniquely corresponds to the Harvest of Righteousness request and Christian pop-rap brief. Recording text and translation unverified.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_dfea823a-2f75-4aca-ad33-228c14ccadd8.jpeg',
        sha256: '2fb0dcda011f7b0d51bb59849979b04937b909348eb416942760ebb7ff77a1ba',
      },
    },
    {
      id: '12b65510-1346-47e6-8fab-801e06d13cc5',
      title: 'I Will Be Their Possession',
      references: [{ book: 'Ezekiel', chapter: 44, start: 28, end: 28 }],
      styles: ['Alternative hip-hop'],
      embed: 'suno',
      requestId: 14,
      mappingEvidence:
        'Requested passage: Ezekiel 44:28. Possession/inheritance uniquely corresponds to the My Inheritance request and alternative hip-hop brief. Recording text and translation unverified.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_12b65510-1346-47e6-8fab-801e06d13cc5.jpeg',
        sha256: 'b23024600758f18328864ffc62f1798413e2b078c37ee57dc59ca709e8306f21',
      },
    },
    {
      id: '1b813699-bbee-42e4-a2df-17d3a44079cc',
      title: 'Glory of God',
      references: [{ book: '1 Corinthians', chapter: 10, start: 31, end: 31 }],
      styles: ['hip-hop'],
      embed: 'suno',
      requestId: 15,
      mappingEvidence:
        'Requested passage: 1 Corinthians 10:31. Glory of God uniquely corresponds to the Do It All request and bass-heavy hip-hop brief. Recording text and translation unverified.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_1b813699-bbee-42e4-a2df-17d3a44079cc.jpeg',
        sha256: 'a04d90a56371be22323f44ca70a26df7964fe9bf350568cc134a90489200146e',
      },
    },
    {
      id: '5068350d-0b33-43e5-9b1b-88154420d61d',
      title: 'My Grace is Sufficient (Golden-Poppy)',
      references: [{ book: '2 Corinthians', chapter: 12, start: 9, end: 9 }],
      styles: ['K-pop'],
      embed: 'suno',
      requestId: 9,
      mappingEvidence:
        'Requested passage: 2 Corinthians 12:9. Grace is sufficient uniquely corresponds to the Perfect in Weakness request. Public K-pop style differs from the original requested inspiration; neither recording text nor translation is verified.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_5068350d-0b33-43e5-9b1b-88154420d61d.jpeg',
        sha256: 'f92e35014c8133ea1d15dc8f53fe3ad89e5c844eac11ae3b3cdb4a8976b0b05f',
      },
    },
    {
      id: '2ff7e852-3ff0-45a6-a8ac-5e8ee726c12a',
      title: 'Shepherd (Extended)',
      references: [{ book: 'Ezekiel', chapter: 34, start: 15, end: 16 }],
      styles: ['dance-pop'],
      embed: 'suno',
      requestId: 10,
      mappingEvidence:
        'Extended Shepherd title and public dance-pop style correspond to the same unique shepherd request, Ezekiel 34:15-16, as the earlier Shepherd with Justice recording (a82c25d3, removed 2026-12-05 after leaving the playlist). This is an association with the original brief, not verified recording text or translation.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_2ff7e852-3ff0-45a6-a8ac-5e8ee726c12a.jpeg',
        sha256: '00cb8d4dd0ef3b602f4e5f4e2ad486e06491b4ac8a9d934985f9a58c4146f3e4',
      },
    },
    {
      id: 'f65f0acc-6ee1-4070-b582-b0b10f24f531',
      title: 'Take Up Your Cross',
      references: [{ book: 'Matthew', chapter: 16, start: 24, end: 26 }],
      styles: ['hip-hop', 'urban gospel', 'soul'],
      embed: 'suno',
      mappingEvidence:
        'Public Suno lyrics explicitly identify Matthew 16:24-26, verified signed-out 2026-12-01. Public style labels: hip-hop, urban gospel, soul. Translation unverified; not mapped to an unmatched request in the original brief.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_ast_01a2347a-ba6b-70ab-a33a-2b82a2b64214.jpeg',
        sourceSongUrl: 'https://suno.com/song/f65f0acc-6ee1-4070-b582-b0b10f24f531',
        sha256: '73173e452fa71a2fa2444b6f134dbaa01543df0e7bd12327f5691de7a0e07cd1',
      },
    },
    {
      id: '86a5364c-c589-4a0e-8605-7eb83da0f205',
      title: 'The Prayer of a Righteous',
      references: [{ book: 'James', chapter: 5, start: 16, end: 16 }],
      styles: ['Electro-pop'],
      embed: 'suno',
      mappingEvidence:
        'Suno song-page lyrics explicitly identify James 5:16, viewed signed-out 2026-12-04. Playlist style label: Electro-pop. Translation unverified; not mapped to an owner request in the original brief.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_86a5364c-c589-4a0e-8605-7eb83da0f205.jpeg',
        sha256: '41517bcb965bc567208d328fc7202d96ab9db686f1ca28a241872a15b6b1597e',
      },
    },
    {
      id: '63e55571-4e77-42ac-ac9c-00b1ab22ca14',
      title: 'Worthy Is the Lamb',
      references: [{ book: 'Revelation', chapter: 5, start: 11, end: 14 }],
      styles: ['K-pop', 'electro-pop', 'theatrical'],
      embed: 'suno',
      mappingEvidence:
        'Suno song-page lyrics explicitly identify Revelation 5:11-14, viewed signed-out 2026-12-04. Song style labels: K-pop, electro-pop, theatrical. Translation unverified; not mapped to an owner request in the original brief.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_63e55571-4e77-42ac-ac9c-00b1ab22ca14.jpeg',
        sha256: '3c0b40d2cb4f93b8874a6bc67dcc0a098105ed34bebd08b3cf8d4125d1618d2e',
      },
    },
    {
      id: '19c05d47-42b7-481a-b38a-a26e930aa5aa',
      title: 'Rooted and Built Up in Him',
      references: [{ book: 'Colossians', chapter: 2, start: 6, end: 8 }],
      styles: ['electro-R&B', 'electronic hip-hop', 'dance-pop'],
      embed: 'suno',
      mappingEvidence:
        'Suno song-page lyrics explicitly identify Colossians 2:6-8, viewed signed-out 2026-12-05. Playlist style labels: electro-R&B, electronic hip-hop, dance-pop. Translation unverified; not mapped to an owner request in the original brief.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_19c05d47-42b7-481a-b38a-a26e930aa5aa.jpeg',
        sha256: 'f98786dc3f147ecdb7a52e854ce9f4ec9c3769d3b3a8004231cad34df6408b0c',
      },
    },
    {
      id: '3bf84a69-c6e1-4c6b-8324-10f742bbbfab',
      title: 'Deuteronomy 31',
      references: [{ book: 'Deuteronomy', chapter: 31, start: 8, end: 8 }],
      styles: [],
      embed: 'suno',
      mappingEvidence:
        'Suno song-page lyrics explicitly identify Deuteronomy 31:8, viewed signed-out 2026-12-05. No public style labels were shown. Translation unverified; not mapped to an owner request in the original brief.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_3bf84a69-c6e1-4c6b-8324-10f742bbbfab.jpeg',
        sha256: '5bb71ce937c7dfde4736a8f51007b9fb44c3387e94d4920a468ddb60e480d20e',
      },
    },
    {
      id: '0d2c3356-fc12-4119-93b7-841453923321',
      title: 'Out of Darkness',
      references: [{ book: '1 Peter', chapter: 2, start: 9, end: 10 }],
      styles: ['Alternative hip-hop', 'indie electronic pop', 'sample-driven global pop'],
      embed: 'suno',
      mappingEvidence:
        'Exact Suno song-page lyrics explicitly identify 1 Peter 2:9-10, viewed signed-out 2026-12-14. Public style labels: Alternative hip-hop, indie electronic pop, sample-driven global pop. Translation unverified; not mapped to an owner request in the original brief.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_0d2c3356-fc12-4119-93b7-841453923321.jpeg',
        sha256: '63d036dc6c0fb6a5181c67714576e75eb4e2c35dcc2567136a3c85578b18504b',
      },
    },
    {
      id: '926d7fcf-8590-44f5-a639-89bf44c48953',
      title: 'I Want to Know Christ',
      references: [{ book: 'Philippians', chapter: 3, start: 7, end: 11 }],
      styles: ['alternative pop-rock', 'pop-punk', 'grunge-pop'],
      embed: 'suno',
      mappingEvidence:
        'Exact Suno song-page lyrics explicitly identify Philippians 3:7-11, viewed signed-out 2026-12-14. Public style labels: alternative pop-rock, pop-punk, grunge-pop. Translation unverified; not mapped to an owner request in the original brief.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_926d7fcf-8590-44f5-a639-89bf44c48953.jpeg',
        sha256: 'eca429b3236e156c88388740ddecc57165662cb707f03f065a2d8206f0951e7a',
      },
    },
    {
      id: '3a7caf2e-9cd0-49b9-8265-3197a2b23391',
      title: 'Christ is the Head of the',
      references: [{ book: 'Ephesians', chapter: 5, start: 22, end: 24 }],
      styles: [],
      embed: 'suno',
      mappingEvidence:
        'Exact public Suno title retained, including its apparent truncation. Song-page lyrics explicitly identify Ephesians 5:22-24, viewed signed-out 2026-12-23. No public display_tags were supplied. Translation unverified; not mapped to an owner request.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_3a7caf2e-9cd0-49b9-8265-3197a2b23391.jpeg',
        sha256: '009a0e4aefe64c9c3d3de92de5fcaa859d1fb66098de31135621da740ed63e7d',
      },
    },
    {
      id: 'dc200149-f5db-46ae-8060-83c4b1451e92',
      title: 'Love Each Other Deeply',
      references: [{ book: '1 Peter', chapter: 4, start: 7, end: 10 }],
      styles: ['funk-pop', 'electro-R&B', 'dance-pop'],
      embed: 'suno',
      mappingEvidence:
        'Exact Suno song-page lyrics explicitly identify 1 Peter 4:7-10, viewed signed-out 2026-12-23. Styles are the public playlist display_tags. Translation unverified; not mapped to an owner request.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_dc200149-f5db-46ae-8060-83c4b1451e92.jpeg',
        sha256: 'a195b4fb24d405950f018ce24f2b0974a128959fbf415469f4d5d150f89d9618',
      },
    },
    {
      id: 'bff044ab-aeab-4da6-af09-b8bca0cfe660',
      title: 'Feet That Bring Good News',
      references: [{ book: 'Romans', chapter: 10, start: 14, end: 15 }],
      styles: ['Melbourne bounce', 'electro house', 'festival EDM'],
      embed: 'suno',
      mappingEvidence:
        'Exact Suno song-page lyrics explicitly identify Romans 10:14-15, viewed signed-out 2026-12-23. Styles are the public playlist display_tags. Translation unverified; not mapped to an owner request.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_bff044ab-aeab-4da6-af09-b8bca0cfe660.jpeg',
        sha256: 'c60238da8ca025c8c5056857b8ff735dee43df5be24f17bdc5e7ee8e58a397ec',
      },
    },
    {
      id: 'd18410a9-0440-4a63-8cc7-058376ea4c6e',
      title: 'His Divine Power',
      references: [{ book: '2 Peter', chapter: 1, start: 3, end: 4 }],
      styles: ['alternative R&B', 'electro-funk', 'melodic hip-hop'],
      embed: 'suno',
      mappingEvidence:
        'Exact Suno song-page lyrics explicitly identify 2 Peter 1:3-4, viewed signed-out 2026-12-23. Styles are the public playlist display_tags. Translation unverified; not mapped to an owner request.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_d18410a9-0440-4a63-8cc7-058376ea4c6e.jpeg',
        sha256: '2f269eeed4d3c42f6cbd9879c5b05754c15ab826147e564b3702f532aeb81398',
      },
    },
    {
      id: 'e33744f2-fd3c-4ff2-98d2-df03ca4c55c2',
      title: 'Withstand Him',
      references: [{ book: '1 Peter', chapter: 5, start: 8, end: 9 }],
      styles: [],
      embed: 'suno',
      mappingEvidence:
        'Exact Suno song-page lyrics explicitly identify 1 Peter 5:8-9, viewed signed-out 2026-12-23. No public display_tags were supplied. Translation unverified; not mapped to an owner request.',
      artwork: {
        sourceUrl: 'https://cdn2.suno.ai/image_large_e33744f2-fd3c-4ff2-98d2-df03ca4c55c2.jpeg',
        sha256: '20bef145ad682cf313829341c8a1d4cb56ce1aee8c2fa30092ef0d292f699f13',
      },
    },
  ],
};
