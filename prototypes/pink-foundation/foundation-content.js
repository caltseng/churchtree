'use strict';

const foundationContent = (() => {
  const origin = 'https://pink.foundation/';
  const program = `${origin}programs/pink-program/`;
  const uploads = `${origin}wp-content/uploads/`;
  const about = `${origin}about/`;
  const press = `${about}press-room/`;
  const catalog = `${program}club-catalog/`;
  const documents = [
    { id: 'brochure', title: 'A Fair Chance for Every Child', description: 'The original 18-page introduction to Pink Foundation.', url: `${uploads}2024/03/PINK-Foundation-eBook-A-Fair-Chance-for-Every-Child-small-file.pdf`, format: 'PDF · 2.7 MB', note: 'Image-based original; text extraction is unavailable. The HTML pages here cover the website’s program and organization descriptions, not a transcription of this brochure.' },
    { id: 'innovaid-release', title: 'InnovAid launch announcement', description: 'The original healthcare volunteer program release, dated 22 November 2022.', url: `${uploads}2024/03/2022-11-22-InnovAid-Annnouncement.pdf`, format: 'PDF · 84 KB' },
    { id: 'tran-release', title: 'Tran cooperation agreement announcement', description: 'The original community-center partnership release, dated 28 March 2024.', url: `${uploads}2024/03/Pink-Foundation-Agreement-with-Gyurga-Pindzuova-Community-Center.pdf`, format: 'PDF · 86 KB' }
  ];
  const social = [
    { label: 'Facebook updates', icon: 'facebook', url: 'https://www.facebook.com/pinkamorphosis' },
    { label: 'Facebook Bulgaria', icon: 'facebook', badge: 'BG', url: 'https://www.facebook.com/pinkfoundationbg' },
    { label: 'Instagram', icon: 'instagram', url: 'https://www.instagram.com/pinkamorphosis/' },
    { label: 'YouTube', icon: 'youtube', url: 'https://www.youtube.com/@pinkamorphosis1909' }
  ];
  const communities = [
    { id: 'tran', name: 'Tran', coordinates: [22.65, 42.83333333], coordinateSource: 'https://en.wikipedia.org/wiki/Tran,_Bulgaria', reading: 'tran-partnership' },
    { id: 'peshtera', name: 'Peshtera', coordinates: [24.3, 42.03333333], coordinateSource: 'https://en.wikipedia.org/wiki/Peshtera', reading: 'cheering-for-everyone' },
    { id: 'breznik', name: 'Breznik', coordinates: [22.90666667, 42.74083333], coordinateSource: 'https://en.wikipedia.org/wiki/Breznik', reading: 'breznik-games' },
    { id: 'sofia', name: 'Sofia', coordinates: [23.33, 42.7], coordinateSource: 'https://en.wikipedia.org/wiki/Sofia', reading: 'about/bulgaria' }
  ];
  const give = 'https://www.aplos.com/aws/give/SaltVenturesNFP/pink-foundation';
  const clubs = [
    { id: 'cooking', name: 'Pink Cooking Academy', category: 'Work & life', copy: 'A two-year culinary course covering cooking and food handling, with preparation for hospitality work.', photo: 'cooking', related: 'life-skills' },
    { id: 'innovaid', name: 'InnovAid', category: 'Work & life', copy: 'A two-year hospital volunteer program that introduces teenagers to possible healthcare careers.', photo: 'innovaid', related: 'innovaid-launch' },
    { id: 'english', name: 'Rockin’ English', category: 'Learning', copy: 'Songs and games support conversational English across ages and skill levels.', photo: 'english', related: 'rockin-english' },
    { id: 'ceramics', name: 'Ceramics Club', category: 'Arts', copy: 'Introductory pottery: making and decorating objects, for children of different ages.', related: 'education' },
    { id: 'dance', name: 'Hip Hop Dancing', category: 'Play & movement', copy: 'A contemporary dance troupe built around the popular hip hop style.', related: 'work' },
    { id: 'jewelry', name: 'Jewelry Making', category: 'Arts', copy: 'Making jewelry together introduces children to business principles as well as creative work.', related: 'education' },
    { id: 'drawing', name: 'Draw with Me', category: 'Arts', copy: 'Themed group drawing lessons use different media and welcome a range of ages.', related: 'education' },
    { id: 'crafts', name: 'Craft Workshop', category: 'Arts', copy: 'Holiday projects, decoupage and other themed crafts make use of available materials.', related: 'tran-partnership' },
    { id: 'carpentry', name: 'Young Carpenter', category: 'Work & life', copy: 'A woodworking club in which children make things by hand and assemble kits.', related: 'education' },
    { id: 'ping-pong', name: 'Ping Pong', category: 'Play & movement', copy: 'Weekly practice and tournaments combine friendly competition with recreation.', related: 'socialization' },
    { id: 'tutoring', name: 'Tutoring', category: 'Learning', copy: 'Extra after-school learning time is coordinated with local schools.', related: 'education' },
    { id: 'home-skills', name: 'Mama’s Little Helper', category: 'Work & life', copy: 'The catalog describes household skills, including cooking, cleaning and organizing family life. The Health & Hygiene page also describes an introductory health course under this name.', related: 'health-hygiene' }
  ];
  const news = [
    {
      id: 'what-is-socialization', title: 'What is Socialization?', date: '2026-10-21', kind: 'story', author: 'Bob Faber',
      source: `${origin}2026/10/what-is-socialization/`, photo: 'socialization', topics: ['social'],
      intro: 'How shared play, everyday situations and relationships help children learn to live alongside others.',
      sections: [
        { id: 'learning-together', title: 'Learning to play together', paragraphs: ['Bob Faber describes socialization as one of the Pink Program’s five pillars. Waiting for a turn, following a game’s rules and handling disagreements give children opportunities to learn about themselves and other people.', 'For preschool children aged three to seven, the emphasis is on getting along with others through playground games, crafts and story time. These early experiences provide a foundation for more advanced activities later.'] },
        { id: 'moms-and-tots', title: 'Trust grows alongside play', paragraphs: ['Moms and Tots brings parents and young children together in the morning. Children play nearby while staff talk with parents, building relationships with the family as well as getting to know the children.'] }
      ]
    },
    {
      id: 'cheering-for-everyone', title: 'Cheering for Everyone', date: '2026-10-21', kind: 'story', author: 'Paige Cates',
      source: `${origin}2026/10/cheering-for-everyone/`, photo: 'games', topics: ['social', 'community'],
      intro: 'Summer games in four Bulgarian towns became a story about making room for one another.',
      sections: [
        { id: 'summer-games', title: 'Four towns. Four teams. A shared summer.', paragraphs: ['Paige Cates recounts July Olympic-style activities in Peshtera, Breznik, Tran and Veliko Tarnovo. Children joined four season-themed teams, taking part in daily challenges and medal ceremonies.', 'Competition mattered, but the staff also noticed children celebrating one another across team boundaries. In Breznik, a first-place winner invited others onto the podium rather than celebrating alone.'] },
        { id: 'community', title: 'More than who won', quote: 'The children wanted each other to succeed.', paragraphs: ['Across the four towns, children found different ways to participate: competing, surprising themselves, cheering from the sidelines and supporting someone after disappointment.', 'The account’s central lesson is that community can grow through small gestures: sharing a celebration, encouraging a friend and making space for others.'] }
      ]
    },
    {
      id: 'rockin-english', title: 'Back to School, Back to Rockin’ English', date: '2026-10-21', kind: 'story', author: 'Paige Cates',
      source: `${origin}2026/10/back-to-school-back-to-rockin-english/`, photo: 'english', topics: ['education'],
      intro: 'Music, games and encouragement bring English learning back into the school year.',
      sections: [
        { id: 'clubs', title: 'Learning through a song', paragraphs: ['The story follows the return of Rockin’ English after the summer, including three English clubs in Veliko Tarnovo. A song from Moana provided a starting point for vocabulary about nature, landforms, weather and the sky; games then put the words into practice.'] },
        { id: 'confidence', title: 'A small word. A big moment.', paragraphs: ['Cates describes a young participant practicing the word “sky” alongside older children. Reading it independently became a moment of pride and encouragement from the group.', 'The article connects language learning with confidence, curiosity and the willingness to try. It also discusses how English can support communication, access to information, education and future work.'] },
        { id: 'bigger-picture', title: 'Part of a bigger picture', paragraphs: ['Rockin’ English sits alongside after-school clubs, camps and vocational training in Pink’s five-discipline approach. The emphasis is on purposeful enjoyment: developing skills, strengthening friendships and encouraging children to recognize their potential.'] }
      ]
    },
    {
      id: 'breznik-games', title: 'Pink Foundation Announces Inaugural Week-Long Summer Olympic Games in Breznik at Vasil Levski School', date: '2024-05-09', kind: 'announcement', author: 'Anna Town',
      source: `${origin}2024/05/pink-foundation-announces-inaugural-week-long-summer-olympic-games-in-breznik-at-vasil-levski-school/`, photo: 'games2024', extraPhotos: ['gamesTeam'], topics: ['social', 'community'],
      intro: 'The 2024 announcement planned a first Breznik summer camp around teamwork, fair play and friendly competition.',
      notice: 'Archive · Announced for 17–22 June 2024.',
      sections: [
        { id: 'plan', title: 'A first summer camp in Breznik', paragraphs: ['The 9 May 2024 release announced games at Vasil Levski School from 17 to 22 June. Pink described this as its first summer camp in Breznik, after two years of school-term work there.', 'An opening ceremony would introduce teams and emphasize teamwork and fair play. Planned events included sprints, relays, frisbee throwing and bean bag tossing.'] },
        { id: 'partnership', title: 'School and community together', paragraphs: ['School director Lina Simeonova welcomed the collaboration as a way to enrich children’s experiences and strengthen community ties. Pink chairman Bob Faber expressed the hope that the games would become a regular part of the summer.'] },
        { id: 'celebration', title: 'Celebrating more than medals', paragraphs: ['The planned closing ceremony included an ice cream social and recognition for sportsmanship, alongside the competition’s medals. The release emphasized character, belonging and year-round opportunities for young people.'] }
      ]
    },
    {
      id: 'seeds-of-hope', title: 'Join the Movement: Pink Foundation Launches ‘Seeds of Hope’ Campaign to Expand Donor Base', date: '2024-05-09', kind: 'announcement', author: 'Anna Town',
      source: `${origin}2024/05/join-the-movement-pink-foundation-launches-seeds-of-hope-campaign-to-expand-donor-base/`, photo: 'seeds', extraPhotos: ['seedsCommunity'], topics: ['community'],
      intro: 'A historical campaign to grow a sustainable community of monthly supporters.',
      notice: 'Archive · Fundraising goals announced in April 2024.',
      info: ['Published 9 May 2024; the release is dated 15 April 2024.'],
      sections: [
        { id: 'goals', title: 'The 2024 campaign', paragraphs: ['Seeds of Hope set out to double Pink’s donor base by the end of 2024 and grow it tenfold by 2026. The announcement does not establish that either goal was reached.', 'The campaign proposed banquets in the United States and United Kingdom, supported by monthly newsletters, social media and website updates.'] },
        { id: 'support', title: 'A lasting base for the work', paragraphs: ['The purpose was to build a recurring support community around Pink’s work with under-resourced children, families and local institutions.', 'Founder Bob Faber connected large initiatives such as InnovAid with practical individual help, including providing children with warm beds. The release presents both as parts of the same commitment to children’s well-being.'] }
      ]
    },
    {
      id: 'tran-partnership', title: 'Pink Foundation Announces Three Year Cooperation Agreement with Gyurga Pindzhuova Community Center in Tran, Bulgaria', date: '2024-03-31', kind: 'announcement',
      source: `${origin}2024/03/cooperation-agreement-gyurga-pindzuova-community-center-tran-bulgaria/`, photo: 'tran', extraPhotos: ['tranPartnership'], topics: ['education', 'life', 'community'],
      intro: 'A three-year agreement brought an office, after-school activities and shared community plans to Tran.',
      notice: 'Archive · Release dated 28 March 2024.',
      document: 'tran-release',
      sections: [
        { id: 'agreement', title: 'A shared home for activities', paragraphs: ['Pink and the Gyurga Pindzhuova Community Center announced a three-year agreement in Tran. Plans included a Pink office inside the center to support coordination.', 'Longstanding Pink team member Ani Stanimirova was named to guide activities including Art Workshop, Ceramics, Young Carpenters and Jewelry Making for Fun and Profit. The agreement also described renovation support and participation in the center’s cultural programs.'] },
        { id: 'games', title: 'Bringing back the Tran Summer Games', paragraphs: ['The partners planned to renew the week-long Olympic-style Tran Summer Games after interruption during the COVID-19 pandemic.'] },
        { id: 'voices', title: 'A partnership with local roots', paragraphs: ['Community-center director Sashka Ilcheva Ivanova emphasized opportunities for children’s well-being. Pink executive director Bob Faber described Tran’s importance as the place where the organization’s community work began.'] }
      ]
    },
    {
      id: 'innovaid-launch', title: 'PINK Foundation Launches InnovAid Healthcare Volunteer Program for Bulgarian Teens', date: '2022-11-22', kind: 'announcement',
      source: `${origin}2022/11/pink-foundation-launches-innovaid-teenage-healthcare-volunteer-program/`, photo: 'innovaidBanner', extraPhotos: ['innovaidGraphic'], topics: ['life', 'health', 'community'],
      intro: 'The original announcement of a practical introduction to work in healthcare.',
      notice: 'Archive · Program launch, November 2022.',
      document: 'innovaid-release',
      sections: [
        { id: 'volunteering', title: 'An on-ramp to healthcare', paragraphs: ['The launch release describes Bulgarian teenagers volunteering in local healthcare institutions in exchange for practical training, experience and career guidance. Executive director Bob Faber explained the aim as exposure to meaningful work that might encourage further healthcare study.'] },
        { id: 'hospitals', title: 'Useful support for hospitals', paragraphs: ['The release also describes benefits for hospitals: help with supporting and non-medical tasks, allowing healthcare professionals more time for patient relationships and care. It does not describe teenagers replacing trained clinical staff.'] },
        { id: 'context', title: 'The announcement’s historical context', paragraphs: ['The 2022 release cited workforce shortages and reported that more than 40% of Bulgarian doctors and 45% of nurses were over 55, attributing its context to a 2022 WHO Regional Office for Europe warning.', 'Those figures are retained as claims in the historical announcement, not updated statistics. The original article and downloadable release provide the source’s wording and footnote.'] }
      ]
    }
  ];
  const pages = {
    about: {
      title: 'A little help became a bigger purpose.', label: 'About Pink', source: `${about}`, photo: 'beginnings',
      intro: 'From practical help for children to long-term work alongside families, schools and communities.',
      sections: [
        { id: 'beginnings', title: 'How Pink got started', paragraphs: ['Pink began with efforts to improve conditions for children in orphanages, then recognized a wider need among families in the surrounding community.', 'In 2010, the founders approached the municipal government in Tran, Bulgaria, for permission to help local families. Over the following years, that work developed into after-school activities that taught skills and encouraged children to pursue better life outcomes.'] },
        { id: 'founder', title: 'A word from the founder', photo: 'founder', paragraphs: ['The founder’s account starts with a businessman who had mainly supported charitable causes financially. After moving to Bulgaria, raising money for beds and mattresses for children in orphanages became a turning point: a practical improvement could make a meaningful difference even when it could not change a child’s family circumstances.', 'That experience developed into support through neighborhood gatherings, educational assistance, clubs, vocational training and summer camps. The account places ambitious programs such as InnovAid alongside practical, personal acts of care. Bob Faber is identified as the founder in Pink’s Seeds of Hope announcement.'], links: [{ label: 'The founder in the Seeds of Hope announcement', page: 'seeds-of-hope' }] },
        { id: 'bulgaria', title: 'Pink Bulgaria', paragraphs: ['Pink works alongside local governments, schools and other institutions in Tran, Peshtera, Breznik and Sofia, offering after-school activities, special events and summer programs.', 'The October 2026 stories also describe activities in Veliko Tarnovo.'], links: [{ label: 'Summer games across four towns', page: 'cheering-for-everyone' }] },
        { id: 'nigeria', title: 'Pink Nigeria', photo: 'nigeria', paragraphs: ['Pink’s published account describes five Pink Program locations in and around Aba, Abia State, and a first Pink House in development to reach children from several rural communities.'] },
        { id: 'people', title: 'People and local relationships', paragraphs: ['Founder Bob Faber, staff and volunteers work alongside schools and local institutions. In Tran, longstanding team member Ani Stanimirova helps guide activities and community partnerships.'], links: [{ label: 'Meet the Tran partnership', page: 'tran-partnership' }] }
      ],
      info: ['Locations and the proposed Pink House reflect the original site’s account, not a live office directory.', 'Unfinished template-like staff profiles on the original About page were not treated as verified Foundation personnel.'],
      related: ['work', 'clubs', 'contact']
    },
    work: {
      title: 'Fun. With a purpose.', label: 'The Pink Program', source: program, additionalSources: [`${origin}programs/`], photo: 'cooking',
      intro: 'A multidisciplinary educational program open to all children, with particular attention to children at risk.',
      sections: [
        { id: 'community', title: 'Start with the community', paragraphs: ['Pink staff consult schools, churches and other local institutions about children’s needs and families’ aspirations. Activities are then shaped around the community rather than offered as an identical package everywhere.'] },
        { id: 'purpose', title: 'Enjoyment is a beginning', paragraphs: ['Activities are intended to be enjoyable while also teaching skills, building friendships and encouraging children’s development. The five connected disciplines are Socialization, Education, Health & Hygiene, Life Skills / Job Skills and Community Service.'] },
        { id: 'interests', title: 'Many interests. Different ways in.', paragraphs: ['Activities are shaped by local needs, interests and children’s ages. Explore cooking, healthcare, language, art and more.', 'The program includes the two-year Cooking Academy, the two-year InnovAid hospital volunteer program, Rockin’ English and introductory ceramics.'], links: [{ label: 'Explore the clubs', page: 'clubs' }] },
        { id: 'questions', title: 'Questions about taking part?', paragraphs: ['Get in touch with Pink to find out more about activities in your community.'], links: [{ label: 'Contact and follow Pink', page: 'contact' }] }
      ], info: ['The original overview mentions more than 30 activities; the published catalog supplies 12 entries.', 'The original program page has no published FAQ answers or enrollment form.'], related: ['socialization', 'education', 'health-hygiene', 'life-skills', 'community-service']
    },
    socialization: {
      title: 'Learning to play well together.', label: '01 / Socialization', source: `${program}core-discipline-socialization/`, photo: 'socialization',
      intro: 'Everyday play becomes a place to practice getting along with others.',
      sections: [
        { id: 'early-years', title: 'A foundation in the early years', paragraphs: ['For preschool children aged three to seven, Pink emphasizes the social basics: playing games, making crafts and listening to stories together. These experiences prepare children for more complex activities as they get older.'] },
        { id: 'parents', title: 'Moms and Tots', paragraphs: ['This morning activity invites parents to come with their children. Children practice playing alongside one another while staff and parents talk, helping Pink build trust with families.'] },
        { id: 'connected', title: 'One part of a connected program', paragraphs: ['Pink describes all five disciplines as working together across age groups. Social learning is not limited to a single club or lesson.'], links: [{ label: 'Bob Faber on socialization', page: 'what-is-socialization' }] }
      ], related: ['clubs', 'education', 'work']
    },
    education: {
      title: 'Curiosity has somewhere to grow.', label: '02 / Education', source: `${program}core-discipline-education/`, photo: 'english',
      intro: 'Support for school learning, creative exploration and practical skills.',
      sections: [
        { id: 'school', title: 'Working alongside schools', paragraphs: ['As children reach school age, Pink places greater emphasis on education. The source page describes close work with local schools and an expectation that children remain in good standing at school to participate.'] },
        { id: 'basics', title: 'Reading, writing and arithmetic', paragraphs: ['In Aba, Nigeria, Pink volunteers teach basic reading, writing and arithmetic to children who cannot get to school.'] },
        { id: 'clubs', title: 'Learning takes different forms', paragraphs: ['Pink Story Hour, Rockin’ English and Draw with Me offer different ways into learning. Jewelry Making for Fun and Profit connects creativity with small-business lessons, while Young Carpenters introduces woodworking and simple tools.'], links: [{ label: 'Browse the clubs', page: 'clubs' }, { label: 'Rockin’ English in the school year', page: 'rockin-english' }] }
      ], related: ['socialization', 'life-skills']
    },
    'health-hygiene': {
      title: 'Care becomes an everyday habit.', label: '03 / Health & Hygiene', source: `${program}core-discipline-health-hygiene/`,
      intro: 'Everyday hygiene, growing up safely and recognizing when a child needs protection.',
      sections: [
        { id: 'habits', title: 'Small routines, practiced often', paragraphs: ['Pink describes handwashing, cleanliness and covering coughs as habits developed through instruction, repetition and encouragement throughout the program.'] },
        { id: 'protection', title: 'Respect and protection', paragraphs: ['Pink also addresses care for the body during puberty, peer pressure and the risk of sexual abuse. Staff are trained to recognize signs of abuse and advocate for children at risk.'] },
        { id: 'course', title: 'Mama’s Little Helper', paragraphs: ['The Health & Hygiene program describes an introductory course delivered in a simple, safe way. The club catalog also includes household skills such as cooking, cleaning and organizing home life.'] }
      ], related: ['clubs', 'innovaid-launch', 'work']
    },
    'life-skills': {
      title: 'Skills for work. Skills for life.', label: '04 / Life Skills', source: `${program}core-discipline-life-skills/`, photo: 'innovaid',
      intro: 'Practical training and the relationship skills that help young people navigate adult life.',
      sections: [
        { id: 'two-kinds', title: 'Two kinds of preparation', paragraphs: ['Pink distinguishes vocational abilities used in work from interpersonal skills used in personal and professional relationships. Its life-skills approach includes both.'] },
        { id: 'cooking', title: 'Pink Cooking Academy', photo: 'cooking', paragraphs: ['The two-year program covers food handling, cooking and hospitality. Preparing and serving meals is combined with communication and understanding customers’ expectations.'] },
        { id: 'innovaid', title: 'InnovAid', paragraphs: ['Teenagers receive weekly preparation in skills such as communication and effective listening, then spend time each week volunteering in a hospital. This exposure is intended to help them understand healthcare roles and consider possible careers.'], links: [{ label: 'Read the original InnovAid launch story', page: 'innovaid-launch' }] }
      ], related: ['clubs', 'education']
    },
    'community-service': {
      title: 'A place in the community.', label: '05 / Community Service', source: `${program}core-discipline-community-service/`,
      intro: 'Community Service is one of the Pink Program’s five named disciplines.',
      info: ['The original Community Service page repeats the Socialization article. These related stories describe volunteering and local collaboration, not a separate official curriculum.'],
      sections: [
        { id: 'published', title: 'Community connections', paragraphs: ['Explore Pink’s stories of hospital volunteering and partnerships with local institutions.'], links: [{ label: 'Hospital volunteering through InnovAid', page: 'innovaid-launch' }, { label: 'Collaboration in Tran', page: 'tran-partnership' }] }
      ], related: ['work', 'clubs', 'contact']
    },
    clubs: {
      title: 'Find the thing that lights them up.', label: 'Club catalog', source: catalog,
      intro: 'From pottery to practical skills, there’s a whole world to try.',
      type: 'clubs', sections: [], related: ['work', 'contact']
    },
    news: {
      title: 'Stories from a growing community.', label: 'News archive', source: `${origin}blog/`,
      intro: 'News, stories and shared moments from Pink’s communities.',
      type: 'news', sections: [], related: ['press', 'photos']
    },
    photos: {
      title: 'A closer look at Pink.', label: 'Photo collection', source: origin,
      intro: 'Shared moments, creative work and everyday joy.',
      type: 'photos', sections: [], related: ['news', 'about']
    },
    resources: {
      title: 'A little more to explore.', label: 'Resources', source: `${origin}resources/`,
      intro: 'The original brochure, press documents, newsletter information and official social channels.',
      type: 'resources',
      sections: [
        { id: 'newsletter', title: 'Pinkamorphosis', paragraphs: ['Pinkamorphosis is Pink’s monthly newsletter. Follow Pink’s social channels for more news and everyday glimpses of the work.'] },
        { id: 'courses', title: 'Existing-site account registration', paragraphs: ['Access your account through Pink’s original website.'], links: [{ label: 'Open account registration', url: `${origin}apprentice-registration-page/` }] }
      ], info: ['The original Resources page has no document list. These publications come from Pink’s existing articles and public media library.', 'The original newsletter signup is not configured. Account registration is separate from program enrollment.'], related: ['press', 'clubs', 'contact']
    },
    press: {
      title: 'The story, on the record.', label: 'Press room', source: press,
      intro: 'Published announcements, original release PDFs and the organization’s existing media links.',
      sections: [
        { id: 'announcements', title: 'Press releases', paragraphs: ['Read about InnovAid, the Tran partnership, Seeds of Hope and the Breznik Summer Games.'], links: [{ label: 'Browse the press-release archive', page: 'press-releases' }] },
        { id: 'media', title: 'Media information', paragraphs: ['Find Pink’s identity assets, images, publications and contact channels.'], links: [{ label: 'Brand Kit', page: 'brand-kit' }, { label: 'Media Resources', page: 'media-resources' }, { label: 'Media Contact List', page: 'media-contact-list' }] }
      ], related: ['resources', 'about']
    },
    'press-releases': {
      title: 'Announcements, in their own time.', label: 'Press releases', source: `${press}press-releases/`,
      intro: 'The four published announcements, plus the original downloadable releases where available.',
      type: 'press', sections: [],
      info: ['These announcements bring together Pink’s news posts and existing release PDFs. The original Press Releases landing page has no list.'],
      related: ['press', 'resources']
    },
    'brand-kit': {
      title: 'The same Pink.', label: 'Brand kit', source: `${press}brand-kit/`,
      intro: 'The original logo and the original pink, retained in this redesign.',
      type: 'brand',
      info: ['The original Brand Kit page has no downloadable kit or usage guide.', 'No open reuse license is asserted. Confirm publication rights with Pink.'],
      sections: [
        { id: 'identity', title: 'Existing identity', paragraphs: ['The original round Pink Foundation logo and signature pink: #CC0066.'], links: [{ label: 'Open the original logo asset', url: `${uploads}2022/11/pink-logo-round-250x.png` }] }
      ], related: ['press', 'media-resources']
    },
    'media-resources': {
      title: 'Images with their stories attached.', label: 'Media resources', source: `${press}media-resources/`,
      intro: 'Explore source-linked images and the Foundation’s existing publications.',
      info: ['The original Media Resources page has no media pack. Confirm image publication rights with Pink; availability is not a reuse license.'],
      sections: [
        { id: 'available', title: 'Available material', paragraphs: ['Explore Pink’s photo collection, introductory brochure and press releases.'], links: [{ label: 'Browse the image collection', page: 'photos' }, { label: 'Open the document library', page: 'resources' }] }
      ], related: ['brand-kit', 'media-contact-list']
    },
    'media-contact-list': {
      title: 'Reach the people behind the work.', label: 'Media contact list', source: `${press}media-contact-list/`,
      intro: 'Use the official channels published by Pink.',
      info: ['The original Media Contact List page provides no named media contact, email address or phone number.'],
      sections: [{ id: 'channels', title: 'Connect with Pink', paragraphs: ['Find Pink on Facebook, Instagram and YouTube.'] }],
      type: 'contact', related: ['press', 'contact']
    },
    contact: {
      title: 'Good things start with a conversation.', label: 'Contact & get involved', source: `${origin}contact-us/`,
      intro: 'The original site invites people to get involved and to follow Pink’s everyday work.',
      info: ['The original Contact Us page provides no working form, email address, phone number or office address.'],
      type: 'contact',
      sections: [
        { id: 'involvement', title: 'Find your way into the work', paragraphs: ['Learn more about the program and connect with Pink through its social channels.'], links: [{ label: 'Get to know the program', page: 'work' }, { label: 'Explore the clubs', page: 'clubs' }] },
        { id: 'giving', title: 'Help the work grow', paragraphs: ['Support Pink Foundation through its donation page on Aplos.'], links: [{ label: 'Give on Aplos', url: give }] }
      ], related: ['resources', 'about']
    }
  };
  const photos = [
    { id: 'socialization', file: 'pink-socialization.jpg', width: 1024, height: 683, alt: 'Children hold hands in a group outdoors.', caption: 'Learning to play together.', source: news[0].source, category: 'Community' },
    { id: 'games', file: 'pink-games.jpg', width: 1024, height: 683, alt: 'Participants wearing medals share an outdoor winners’ podium.', caption: 'Cheering for Everyone.', source: news[1].source, category: 'Events' },
    { id: 'english', file: 'pink-english.jpg', width: 1024, height: 768, alt: 'A Pink group holds learning materials together.', caption: 'Back to Rockin’ English.', source: news[2].source, category: 'Programs' },
    { id: 'games2024', file: 'pink-games-2024.jpg', width: 1024, height: 683, alt: 'Children wearing medals stand on an outdoor podium.', caption: 'From the 2024 Breznik games announcement.', source: news[3].source, imageSource: `${uploads}2024/05/DSCF5841-1024x683.jpg`, category: 'Events' },
    { id: 'gamesTeam', file: 'pink-games-team.jpg', width: 1024, height: 683, alt: 'A group on a sports court reaches upward toward a basketball.', caption: 'An image accompanying the Breznik games announcement.', source: news[3].source, imageSource: `${uploads}2024/05/DSCF6243-1024x683.jpg`, category: 'Events' },
    { id: 'seeds', file: 'pink-seeds-2024.jpg', width: 1024, height: 683, alt: 'A group outdoors holds a handmade sign together.', caption: 'From the Seeds of Hope campaign announcement.', source: news[4].source, imageSource: `${uploads}2024/05/DSCF6876-1024x683.jpg`, category: 'Community' },
    { id: 'seedsCommunity', file: 'pink-seeds-community.jpg', width: 1024, height: 683, alt: 'A group sits together in the open back of a vehicle outdoors.', caption: 'Another image published with Seeds of Hope.', source: news[4].source, imageSource: `${uploads}2024/05/DSCF5250-1024x683.jpg`, category: 'Community' },
    { id: 'tran', file: 'pink-tran.jpg', width: 1024, height: 576, alt: 'A paved square and garden outside the community center in Tran.', caption: 'The Tran community-center partnership.', source: news[5].source, imageSource: `${uploads}2024/03/tran-0016-for-web-1024x576.jpg`, category: 'Community' },
    { id: 'tranPartnership', file: 'pink-tran-partnership.jpg', width: 1024, height: 576, alt: 'A statue and commemorative stone in a garden.', caption: 'An image accompanying the Tran partnership announcement.', source: news[5].source, imageSource: `${uploads}2024/03/tran-0017-for-web-1024x576.jpg`, category: 'Community' },
    { id: 'innovaidBanner', file: 'pink-innovaid-banner.png', width: 1024, height: 576, alt: 'The InnovAid name with a lightbulb graphic on a purple background.', caption: 'InnovAid launch artwork.', source: news[6].source, imageSource: `${uploads}2024/03/InnovAid-Announcement-Banner-1024x576.png`, category: 'Artwork' },
    { id: 'innovaidGraphic', file: 'pink-innovaid-team.png', width: 1024, height: 576, alt: 'Three illustrated lightbulbs, the last containing a flower.', caption: 'Artwork from the InnovAid announcement.', source: news[6].source, imageSource: `${uploads}2024/03/InnovAid-Announcement-Banner-bottom-1024x576.png`, category: 'Artwork' },
    { id: 'beginnings', file: 'pink-beginnings.jpg', width: 1024, height: 1024, alt: 'An adult and two children smile together.', caption: 'From Pink’s account of how the work began.', source: about, imageSource: `${uploads}2022/11/pink-fun-1-480x-square-1024x1024.jpg`, category: 'Community' },
    { id: 'founder', file: 'pink-founder.jpg', width: 768, height: 432, alt: 'Bob Faber holds a Pink Foundation sign.', caption: 'The photograph accompanying the founder’s account.', source: about, imageSource: `${uploads}2024/03/2015-pink-bob-768x432.jpg`, category: 'Community' },
    { id: 'nigeria', file: 'pink-nigeria.jpg', width: 768, height: 450, alt: 'Children and adults gather around a table of learning materials.', caption: 'Pink Nigeria, from the public image library.', source: `${origin}wp-json/wp/v2/media/405`, imageSource: `${uploads}2022/12/pink-nigeria-003-768x450.jpg`, category: 'Programs' },
    { id: 'cooking', file: 'pink-cooking.jpg', width: 1024, height: 539, alt: 'A group wearing chef uniforms stands together in a kitchen.', caption: 'Pink Cooking Academy.', source: program, imageSource: `${uploads}2024/03/cooking-academy-tran-for-web-1024x539.jpg`, category: 'Programs' },
    { id: 'innovaid', file: 'pink-innovaid.jpg', width: 1024, height: 539, alt: 'A group stands together beside an InnovAid lightbulb display.', caption: 'Introducing InnovAid.', source: program, imageSource: `${uploads}2024/03/innovaid-3-for-web-1024x539.jpg`, category: 'Programs' },
    { id: 'peshtera', file: 'pink-peshtera.jpg', width: 960, height: 540, alt: 'A child aims a colorful toy outdoors.', caption: 'A photograph from the original homepage.', source: origin, imageSource: `${uploads}2022/11/web-peshtera-02.jpg`, category: 'Events' },
    { id: 'summer', file: 'pink-summer-camp.jpg', width: 1200, height: 675, alt: 'Children smile and paint together outdoors.', caption: 'A summer-camp image from the original homepage.', source: origin, imageSource: `${uploads}2024/03/pink-2023-BBU-summer-camp.jpg`, category: 'Events' },
    { id: 'communityWork', file: 'pink-community-work.jpg', width: 1200, height: 675, alt: 'Two young people work on a colorful alphabet mural.', caption: 'Community work, as pictured on the original homepage.', source: origin, imageSource: `${uploads}2024/03/pink-pink-peshtera-work.jpg`, category: 'Community' },
    { id: 'suppliedCrafts', file: 'pink-arts-and-crafts.jpg', width: 929, height: 1238, alt: 'Children and adults make paper crafts around a table.', caption: 'A little color. A shared moment.', credit: 'Photo supplied for this redesign', category: 'Supplied' },
    { id: 'suppliedCourtyard', file: 'pink-courtyard.jpg', width: 929, height: 1238, alt: 'A child holds a younger child in a courtyard.', caption: 'The everyday joy of being together.', credit: 'Photo supplied for this redesign', category: 'Supplied' }
  ];
  return { reviewed: '2026-12-01', pages, news, clubs, photos, documents, social, communities, give, catalog, origin };
})();

if (typeof module !== 'undefined') module.exports = foundationContent;
