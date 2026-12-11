'use strict';

const foundationContent = (() => {
  const origin = 'https://pink.foundation/';
  const program = `${origin}programs/pink-program/`;
  const uploads = `${origin}wp-content/uploads/`;
  const about = `${origin}about/`;
  const press = `${about}press-room/`;
  const catalog = `${program}club-catalog/`;
  const documents = [
    {
      id: 'brochure',
      title: 'A Fair Chance for Every Child',
      description: 'Get to know our work in this 18-page introduction.',
      url: `${uploads}2024/03/PINK-Foundation-eBook-A-Fair-Chance-for-Every-Child-small-file.pdf`,
      format: 'PDF · 2.7 MB',
      note: 'Image-based original; text extraction is unavailable. The HTML pages here cover the website’s program and organization descriptions, not a transcription of this brochure.',
    },
    {
      id: 'innovaid-release',
      title: 'InnovAid launch announcement',
      description: 'Introducing our healthcare volunteer program, 22 November 2022.',
      url: `${uploads}2024/03/2022-11-22-InnovAid-Annnouncement.pdf`,
      format: 'PDF · 84 KB',
    },
    {
      id: 'tran-release',
      title: 'Tran cooperation agreement announcement',
      description: 'Our community-center partnership in Tran, announced 28 March 2024.',
      url: `${uploads}2024/03/Pink-Foundation-Agreement-with-Gyurga-Pindzuova-Community-Center.pdf`,
      format: 'PDF · 86 KB',
    },
  ];
  const social = [
    { label: 'Facebook updates', icon: 'facebook', url: 'https://www.facebook.com/pinkamorphosis' },
    { label: 'Facebook Bulgaria', icon: 'facebook', badge: 'BG', url: 'https://www.facebook.com/pinkfoundationbg' },
    { label: 'Instagram', icon: 'instagram', url: 'https://www.instagram.com/pinkamorphosis/' },
    { label: 'YouTube', icon: 'youtube', url: 'https://www.youtube.com/@pinkamorphosis1909' },
  ];
  const communities = [
    {
      id: 'tran',
      name: 'Tran',
      coordinates: [22.65, 42.83333333],
      coordinateSource: 'https://en.wikipedia.org/wiki/Tran,_Bulgaria',
      reading: 'tran-partnership',
    },
    {
      id: 'peshtera',
      name: 'Peshtera',
      coordinates: [24.3, 42.03333333],
      coordinateSource: 'https://en.wikipedia.org/wiki/Peshtera',
      reading: 'cheering-for-everyone',
    },
    {
      id: 'breznik',
      name: 'Breznik',
      coordinates: [22.90666667, 42.74083333],
      coordinateSource: 'https://en.wikipedia.org/wiki/Breznik',
      reading: 'breznik-games',
    },
    {
      id: 'sofia',
      name: 'Sofia',
      coordinates: [23.33, 42.7],
      coordinateSource: 'https://en.wikipedia.org/wiki/Sofia',
      reading: 'about/bulgaria',
    },
  ];
  const give = 'https://www.aplos.com/aws/give/SaltVenturesNFP/pink-foundation';
  const clubs = [
    {
      id: 'cooking',
      name: 'Pink Cooking Academy',
      category: 'Work & life',
      copy: 'A two-year culinary course covering cooking and food handling, with preparation for hospitality work.',
      photo: 'cooking',
      related: 'life-skills',
    },
    {
      id: 'innovaid',
      name: 'InnovAid',
      category: 'Work & life',
      copy: 'A two-year hospital volunteer program that introduces teenagers to possible healthcare careers.',
      photo: 'innovaid',
      related: 'innovaid-launch',
    },
    {
      id: 'english',
      name: 'Rockin’ English',
      category: 'Learning',
      copy: 'Songs and games support conversational English across ages and skill levels.',
      photo: 'english',
      related: 'rockin-english',
    },
    {
      id: 'ceramics',
      name: 'Ceramics Club',
      category: 'Arts',
      copy: 'Introductory pottery: making and decorating objects, for children of different ages.',
      related: 'education',
    },
    {
      id: 'dance',
      name: 'Hip Hop Dancing',
      category: 'Play & movement',
      copy: 'A contemporary dance troupe built around the popular hip hop style.',
      related: 'work',
    },
    {
      id: 'jewelry',
      name: 'Jewelry Making',
      category: 'Arts',
      copy: 'Making jewelry together introduces children to business principles as well as creative work.',
      related: 'education',
    },
    {
      id: 'drawing',
      name: 'Draw with Me',
      category: 'Arts',
      copy: 'Themed group drawing lessons use different media and welcome a range of ages.',
      related: 'education',
    },
    {
      id: 'crafts',
      name: 'Craft Workshop',
      category: 'Arts',
      copy: 'Holiday projects, decoupage and other themed crafts make use of available materials.',
      related: 'tran-partnership',
    },
    {
      id: 'carpentry',
      name: 'Young Carpenter',
      category: 'Work & life',
      copy: 'A woodworking club in which children make things by hand and assemble kits.',
      related: 'education',
    },
    {
      id: 'ping-pong',
      name: 'Ping Pong',
      category: 'Play & movement',
      copy: 'Weekly practice and tournaments combine friendly competition with recreation.',
      related: 'socialization',
    },
    {
      id: 'tutoring',
      name: 'Tutoring',
      category: 'Learning',
      copy: 'Extra after-school learning time is coordinated with local schools.',
      related: 'education',
    },
    {
      id: 'home-skills',
      name: 'Mama’s Little Helper',
      category: 'Work & life',
      copy: 'Practical household skills, from cooking and cleaning to keeping home life organized.',
      related: 'health-hygiene',
    },
  ];
  const news = [
    {
      id: 'what-is-socialization',
      title: 'What is Socialization?',
      date: '2026-10-21',
      kind: 'story',
      author: 'Bob Faber',
      source: `${origin}2026/10/what-is-socialization/`,
      photo: 'socialization',
      topics: ['social'],
      intro: 'A shared game can teach us a lot about getting along.',
      sections: [
        {
          id: 'learning-together',
          title: 'Learning to play together',
          paragraphs: [
            'Think back to the playground: waiting for a turn, learning the rules, or working through a disagreement. Those moments helped us understand ourselves and the people around us. Socialization is one of our five core disciplines because children still need room to learn those lessons together.',
            'With children aged three to seven, we start with shared games, crafts and stories. We help them practice getting along before moving on to more demanding activities as they grow.',
          ],
        },
        {
          id: 'moms-and-tots',
          title: 'Trust grows alongside play',
          paragraphs: [
            'At Moms and Tots, we welcome parents and young children for a morning together. While the children play, our staff spend time talking with parents. We get to know the whole family, and parents have a chance to get to know us.',
          ],
        },
      ],
    },
    {
      id: 'cheering-for-everyone',
      title: 'Cheering for Everyone',
      date: '2026-10-21',
      kind: 'story',
      author: 'Paige Cates',
      source: `${origin}2026/10/cheering-for-everyone/`,
      photo: 'games',
      topics: ['social', 'community'],
      intro: 'We came together for the games. The children showed us how to celebrate one another.',
      sections: [
        {
          id: 'summer-games',
          title: 'Four towns. Four teams. A shared summer.',
          paragraphs: [
            'In July, we spent time with children in Peshtera, Breznik, Tran and Veliko Tarnovo for our Olympic-style games. Four teams took their names from the seasons, with daily challenges and medal ceremonies giving everyone something to work toward.',
            'The children played to win, but we noticed just as much enthusiasm for one another. In Breznik, one first-place winner brought other children onto the podium to share the celebration. That moment stayed with us.',
          ],
        },
        {
          id: 'community',
          title: 'More than who won',
          quote: 'The children wanted each other to succeed.',
          paragraphs: [
            'We saw children find their own ways into the games. Some loved competing; others surprised themselves with a win or found joy in cheering for friends. Disappointment was part of the week too, and gave us chances to encourage one another.',
            'Looking back, we’re grateful for more than the competitions. A shared place on the podium, a cheer from the sidelines, a friend’s success celebrated together: the children reminded us how much those small moments can matter.',
          ],
        },
      ],
    },
    {
      id: 'rockin-english',
      title: 'Back to School, Back to Rockin’ English',
      date: '2026-10-21',
      kind: 'story',
      author: 'Paige Cates',
      source: `${origin}2026/10/back-to-school-back-to-rockin-english/`,
      photo: 'english',
      topics: ['education'],
      intro: 'We’re back for another school year of songs, games and new discoveries in English.',
      sections: [
        {
          id: 'clubs',
          title: 'Learning through a song',
          paragraphs: [
            'After a summer of camps and activities, we returned to Veliko Tarnovo for three English clubs. A song from Moana helped us explore words for the natural world, from landforms and weather to the sky. Then we turned the vocabulary into games so the children could try it out.',
          ],
        },
        {
          id: 'confidence',
          title: 'A small word. A big moment.',
          paragraphs: [
            'Alex was among the youngest in her group, but she was eager to join the older children. We practiced “sky” together, and when she read it by herself, we celebrated with her. Her pride in that small achievement was a reminder of why we do this.',
            'We want children to feel comfortable trying something difficult and discovering they can learn it. English can help them connect with people, find information and pursue education or work. Encouragement, curiosity and the confidence to keep learning matter along the way.',
          ],
        },
        {
          id: 'bigger-picture',
          title: 'Part of a bigger picture',
          paragraphs: [
            'Rockin’ English is part of our wider work with children, families and schools. Across clubs, camps and vocational training, we bring the five disciplines together through activities that give children a chance to learn, make friends and discover what they can do.',
          ],
        },
      ],
    },
    {
      id: 'breznik-games',
      title: 'Pink Foundation Announces Inaugural Week-Long Summer Olympic Games in Breznik at Vasil Levski School',
      date: '2024-05-09',
      kind: 'announcement',
      author: 'Anna Town',
      source: `${origin}2024/05/pink-foundation-announces-inaugural-week-long-summer-olympic-games-in-breznik-at-vasil-levski-school/`,
      photo: 'games2024',
      extraPhotos: ['gamesTeam'],
      topics: ['social', 'community'],
      intro:
        'Plans for a first summer camp in Breznik, bringing children together through teamwork and friendly competition.',
      notice: 'Archive · Announced for 17–22 June 2024.',
      sections: [
        {
          id: 'plan',
          title: 'A first summer camp in Breznik',
          paragraphs: [
            'On 9 May 2024, Pink Foundation announced plans for games at Vasil Levski School from 17 to 22 June. The camp would extend two years of school-term activities into Pink’s first summer program in Breznik.',
            'An opening ceremony would bring the teams together around fair play and teamwork. Sprints, relays, frisbee throwing and bean bag tossing were among the planned competitions.',
          ],
        },
        {
          id: 'partnership',
          title: 'School and community together',
          paragraphs: [
            'School director Lina Simeonova welcomed the collaboration as a way to enrich children’s experiences and strengthen community ties. Pink chairman Bob Faber expressed the hope that the games would become a regular part of the summer.',
          ],
        },
        {
          id: 'celebration',
          title: 'Celebrating more than medals',
          paragraphs: [
            'Plans for the closing ceremony included ice cream, medals and awards for good sportsmanship. Alongside the competitions, the camp aimed to encourage character, friendships and a stronger sense of community.',
          ],
        },
      ],
    },
    {
      id: 'seeds-of-hope',
      title: 'Join the Movement: Pink Foundation Launches ‘Seeds of Hope’ Campaign to Expand Donor Base',
      date: '2024-05-09',
      kind: 'announcement',
      author: 'Anna Town',
      source: `${origin}2024/05/join-the-movement-pink-foundation-launches-seeds-of-hope-campaign-to-expand-donor-base/`,
      photo: 'seeds',
      extraPhotos: ['seedsCommunity'],
      topics: ['community'],
      intro: 'A campaign to bring more monthly supporters into Pink’s work with children and families.',
      notice: 'Archive · Fundraising goals announced in April 2024.',
      info: [
        'Published 9 May 2024; the release is dated 15 April 2024.',
        'The announcement does not establish that either goal was reached.',
      ],
      sections: [
        {
          id: 'goals',
          title: 'The 2024 campaign',
          paragraphs: [
            'Seeds of Hope launched with a goal to double Pink’s donor base by the end of 2024 and grow it tenfold by 2026. The aim was to build lasting monthly support for children and their communities.',
            'Plans included banquets in the United States and United Kingdom, with newsletters, social media and website updates keeping supporters connected to the work.',
          ],
        },
        {
          id: 'support',
          title: 'A lasting base for the work',
          paragraphs: [
            'Monthly donors would help sustain work with under-resourced children, families and local institutions, giving Pink a dependable foundation for its programs.',
            'Founder Bob Faber pointed to the same commitment behind both InnovAid and the practical help of providing a child with a warm bed: supporting children’s well-being, whether through a large program or an individual act of care.',
          ],
        },
      ],
    },
    {
      id: 'tran-partnership',
      title:
        'Pink Foundation Announces Three Year Cooperation Agreement with Gyurga Pindzhuova Community Center in Tran, Bulgaria',
      date: '2024-03-31',
      kind: 'announcement',
      source: `${origin}2024/03/cooperation-agreement-gyurga-pindzuova-community-center-tran-bulgaria/`,
      photo: 'tran',
      extraPhotos: ['tranPartnership'],
      topics: ['education', 'life', 'community'],
      intro: 'A three-year partnership to support children’s activities and community life in Tran.',
      notice: 'Archive · Release dated 28 March 2024.',
      document: 'tran-release',
      sections: [
        {
          id: 'agreement',
          title: 'A shared home for activities',
          paragraphs: [
            'Pink Foundation and the Gyurga Pindzhuova Community Center agreed to work together in Tran for three years. A Pink office at the center was part of the plan to make coordination easier.',
            'Longstanding team member Ani Stanimirova would guide Art Workshop, Ceramics, Young Carpenters and Jewelry Making for Fun and Profit. Pink also committed to renovation support and involvement in the center’s cultural programs.',
          ],
        },
        {
          id: 'games',
          title: 'Bringing back the Tran Summer Games',
          paragraphs: [
            'The partners planned to renew the week-long Olympic-style Tran Summer Games after interruption during the COVID-19 pandemic.',
          ],
        },
        {
          id: 'voices',
          title: 'A partnership with local roots',
          paragraphs: [
            'Community-center director Sashka Ilcheva Ivanova emphasized opportunities for children’s well-being. Pink executive director Bob Faber described Tran’s importance as the place where the organization’s community work began.',
          ],
        },
      ],
    },
    {
      id: 'innovaid-launch',
      title: 'PINK Foundation Launches InnovAid Healthcare Volunteer Program for Bulgarian Teens',
      date: '2022-11-22',
      kind: 'announcement',
      source: `${origin}2022/11/pink-foundation-launches-innovaid-teenage-healthcare-volunteer-program/`,
      photo: 'innovaidBanner',
      extraPhotos: ['innovaidGraphic'],
      topics: ['life', 'health', 'community'],
      intro: 'Introducing InnovAid: practical training and hospital volunteering for Bulgarian teenagers.',
      notice: 'Archive · Program launch, November 2022.',
      document: 'innovaid-release',
      sections: [
        {
          id: 'volunteering',
          title: 'An on-ramp to healthcare',
          paragraphs: [
            'InnovAid pairs volunteer service in Bulgarian healthcare institutions with training, practical experience and guidance about possible careers. Executive director Bob Faber hoped that meaningful work in a hospital would encourage some teenagers to consider further healthcare study.',
          ],
        },
        {
          id: 'hospitals',
          title: 'Useful support for hospitals',
          paragraphs: [
            'Volunteers help with supporting and non-medical tasks, giving healthcare professionals more time for patients. The program offers teenagers a way to contribute while learning about hospital life; it is not a substitute for trained clinical staff.',
          ],
        },
        {
          id: 'context',
          title: 'The healthcare picture in 2022',
          paragraphs: [
            'The launch came amid concern about healthcare staffing. In 2022, the announcement cited a WHO Regional Office for Europe warning and reported that more than 40% of Bulgarian doctors and 45% of nurses were over 55.',
            'These figures describe the context of the November 2022 launch, not today’s workforce. The release PDF includes the original reference.',
          ],
        },
      ],
    },
  ];
  const pages = {
    about: {
      title: 'A little help became a bigger purpose.',
      label: 'About Pink',
      source: `${about}`,
      additionalSources: [news.find((item) => item.id === 'seeds-of-hope').source],
      photo: 'beginnings',
      intro:
        'We started with practical help for children. Today, we work with families, schools and communities to help children build their futures.',
      sections: [
        {
          id: 'beginnings',
          title: 'How our work began',
          paragraphs: [
            'Our work began with children living in orphanages. As we tried to improve their everyday conditions, we met families in the surrounding community who needed support too.',
            'In 2010, we asked Tran’s municipal leaders if we could support families in town. With their approval, we began developing after-school activities where children could learn useful skills and work toward better futures.',
          ],
        },
        {
          id: 'founder',
          title: 'A word from Bob Faber, our founder',
          photo: 'founder',
          paragraphs: [
            'I never expected to make helping children my work. As a businessman, I usually supported causes I believed in by giving money. Moving to Bulgaria showed me other ways to help.',
            'My first project was helping raise money for beds and mattresses in orphanages. When I visited afterward, the difference was clear. We couldn’t change a child’s family situation, but we could make a night’s sleep warmer and more comfortable. Asking friends for a donation felt like a small effort beside that.',
            'Now our work brings families together through neighborhood gatherings, learning support, clubs, vocational training and summer camps. Whether we’re introducing teenagers to healthcare through InnovAid or helping a child sleep in a better bed, our staff and volunteers are working toward the same thing: a better future for that child.',
          ],
          links: [{ label: 'Bob Faber on Seeds of Hope', page: 'seeds-of-hope' }],
        },
        {
          id: 'bulgaria',
          title: 'Pink Bulgaria',
          paragraphs: [
            'We partner with local governments, schools and other institutions in Tran, Peshtera, Breznik and Sofia to offer after-school activities, special events and summer programs.',
            'In our October 2026 stories, you’ll also meet children taking part in activities in Veliko Tarnovo.',
          ],
          links: [{ label: 'Summer games across four towns', page: 'cheering-for-everyone' }],
        },
        {
          id: 'nigeria',
          title: 'Pink Nigeria',
          photo: 'nigeria',
          paragraphs: [
            'In Nigeria, our team brings the Pink Program to five locations around Aba, Abia State. The team is developing its first Pink House to welcome children from several rural communities.',
          ],
        },
        {
          id: 'people',
          title: 'People and local relationships',
          paragraphs: [
            'We work alongside schools and local institutions, with staff and volunteers bringing the program into community life. In Tran, Ani Stanimirova, a longstanding member of our team, helps lead local activities and partnerships.',
          ],
          links: [{ label: 'Meet the Tran partnership', page: 'tran-partnership' }],
        },
      ],
      info: [
        'Locations and the proposed Pink House reflect the original site’s account, not a live office directory.',
        'Unfinished template-like staff profiles on the original About page were not treated as verified Foundation personnel.',
      ],
      related: ['work', 'clubs', 'contact'],
    },
    work: {
      title: 'Fun. With a purpose.',
      label: 'The Pink Program',
      source: program,
      additionalSources: [`${origin}programs/`],
      photo: 'cooking',
      intro:
        'A multidisciplinary educational program open to all children, with particular attention to children at risk.',
      sections: [
        {
          id: 'community',
          title: 'Start with the community',
          paragraphs: [
            'We listen to schools, churches and other local institutions to understand what children and families need and hope for. Then we work with that community to shape activities, rather than bringing the same package everywhere.',
          ],
        },
        {
          id: 'purpose',
          title: 'Enjoyment is a beginning',
          paragraphs: [
            'We want children to enjoy taking part and to come away with new skills, friendships and room to grow. Our five connected disciplines are Socialization, Education, Health & Hygiene, Life Skills / Job Skills and Community Service.',
          ],
        },
        {
          id: 'interests',
          title: 'Many interests. Different ways in.',
          paragraphs: [
            'We shape activities around local interests, needs and children’s ages, with opportunities in cooking, healthcare, language, art and more.',
            'Our programs include the two-year Cooking Academy, the two-year InnovAid hospital volunteer program, Rockin’ English and introductory ceramics.',
          ],
          links: [{ label: 'Explore the clubs', page: 'clubs' }],
        },
        {
          id: 'questions',
          title: 'Questions about taking part?',
          paragraphs: ['Get in touch to learn more about activities in your community.'],
          links: [{ label: 'Contact and follow Pink', page: 'contact' }],
        },
      ],
      info: [
        'The original overview mentions more than 30 activities; the published catalog supplies 12 entries.',
        'The original program page has no published FAQ answers or enrollment form.',
      ],
      related: ['socialization', 'education', 'health-hygiene', 'life-skills', 'community-service'],
    },
    socialization: {
      title: 'Learning to play well together.',
      label: '01 / Socialization',
      source: `${program}core-discipline-socialization/`,
      photo: 'socialization',
      intro: 'Everyday play becomes a place to practice getting along with others.',
      sections: [
        {
          id: 'early-years',
          title: 'A foundation in the early years',
          paragraphs: [
            'We help children aged three to seven practice being together through shared games, crafts and stories. These early experiences lay the groundwork for more demanding activities as they grow.',
          ],
        },
        {
          id: 'parents',
          title: 'Moms and Tots',
          paragraphs: [
            'We welcome parents and their children for a morning together. While the children play nearby, our staff talk with parents, getting to know each family and giving them a chance to get to know us.',
          ],
        },
        {
          id: 'connected',
          title: 'One part of a connected program',
          paragraphs: [
            'We bring all five disciplines together as children grow. Learning to get along with others is part of that wider experience, not a lesson confined to one club.',
          ],
          links: [{ label: 'Bob Faber on socialization', page: 'what-is-socialization' }],
        },
      ],
      related: ['clubs', 'education', 'work'],
    },
    education: {
      title: 'Curiosity has somewhere to grow.',
      label: '02 / Education',
      source: `${program}core-discipline-education/`,
      photo: 'english',
      intro: 'Support for school learning, creative exploration and practical skills.',
      sections: [
        {
          id: 'school',
          title: 'Working alongside schools',
          paragraphs: [
            'As children get older, we give education a bigger place in the program. We work closely with local schools, and children need to remain in good standing at school to take part.',
          ],
        },
        {
          id: 'basics',
          title: 'Reading, writing and arithmetic',
          paragraphs: [
            'In Aba, Nigeria, our volunteers teach reading, writing and arithmetic to children who cannot get to school.',
          ],
        },
        {
          id: 'clubs',
          title: 'Learning takes different forms',
          paragraphs: [
            'We make room for learning through Pink Story Hour, Rockin’ English and Draw with Me. Jewelry Making for Fun and Profit brings small-business lessons into creative work, while Young Carpenters introduces children to woodworking and simple tools.',
          ],
          links: [
            { label: 'Browse the clubs', page: 'clubs' },
            { label: 'Rockin’ English in the school year', page: 'rockin-english' },
          ],
        },
      ],
      related: ['socialization', 'life-skills'],
    },
    'health-hygiene': {
      title: 'Care becomes an everyday habit.',
      label: '03 / Health & Hygiene',
      source: `${program}core-discipline-health-hygiene/`,
      intro: 'Everyday hygiene, growing up safely and recognizing when a child needs protection.',
      sections: [
        {
          id: 'habits',
          title: 'Small routines, practiced often',
          paragraphs: [
            'We make everyday care part of the program: washing hands, keeping clean and covering coughs. Children learn through practice, reminders and encouragement over time.',
          ],
        },
        {
          id: 'protection',
          title: 'Respect and protection',
          paragraphs: [
            'As children approach puberty, we help them understand and care for their bodies. We also take peer pressure and sexual abuse seriously, training our staff to recognize signs of abuse and speak up for children who need protection.',
          ],
        },
        {
          id: 'course',
          title: 'Mama’s Little Helper',
          paragraphs: [
            'We introduce children to health and hygiene through simple activities in a safe, reassuring setting.',
          ],
        },
      ],
      info: [
        'The Health & Hygiene page uses Mama’s Little Helper for a health course; the club catalog uses the same name for household skills. Those descriptions remain separate.',
      ],
      related: ['clubs', 'innovaid-launch', 'work'],
    },
    'life-skills': {
      title: 'Skills for work. Skills for life.',
      label: '04 / Life Skills',
      source: `${program}core-discipline-life-skills/`,
      photo: 'innovaid',
      intro: 'Practical training and the relationship skills that help young people navigate adult life.',
      sections: [
        {
          id: 'two-kinds',
          title: 'Two kinds of preparation',
          paragraphs: [
            'We help young people prepare for both the practical demands of a job and the relationships that come with adult life. Knowing how to do a task matters, and so does learning to communicate and work with other people.',
          ],
        },
        {
          id: 'cooking',
          title: 'Pink Cooking Academy',
          photo: 'cooking',
          paragraphs: [
            'In our two-year Cooking Academy, teenagers learn food handling, cooking and hospitality. Preparing and serving a meal goes hand in hand with communicating well and understanding what customers need.',
          ],
        },
        {
          id: 'innovaid',
          title: 'InnovAid',
          paragraphs: [
            'Through InnovAid, we combine weekly training in communication and effective listening with time volunteering in a hospital. Teenagers get to see healthcare work up close and consider whether it could be part of their future.',
          ],
          links: [{ label: 'How InnovAid began', page: 'innovaid-launch' }],
        },
      ],
      related: ['clubs', 'education'],
    },
    'community-service': {
      title: 'A place in the community.',
      label: '05 / Community Service',
      source: `${program}core-discipline-community-service/`,
      intro: 'Helping children find ways to take part in community life.',
      info: [
        'The original Community Service page repeats the Socialization article. These related stories describe volunteering and local collaboration, not a separate official curriculum.',
      ],
      sections: [
        {
          id: 'published',
          title: 'Community connections',
          paragraphs: [
            'Discover how we work with our communities through hospital volunteering and partnerships with local institutions.',
          ],
          links: [
            { label: 'Hospital volunteering through InnovAid', page: 'innovaid-launch' },
            { label: 'Collaboration in Tran', page: 'tran-partnership' },
          ],
        },
      ],
      related: ['work', 'clubs', 'contact'],
    },
    clubs: {
      title: 'Find the thing that lights them up.',
      label: 'Club catalog',
      source: catalog,
      intro: 'From pottery to practical skills, there’s a whole world to try.',
      type: 'clubs',
      sections: [],
      related: ['work', 'contact'],
    },
    news: {
      title: 'Stories from a growing community.',
      label: 'News archive',
      source: `${origin}blog/`,
      intro: 'News, stories and shared moments from our communities.',
      type: 'news',
      sections: [],
      related: ['press', 'photos'],
    },
    photos: {
      title: 'A closer look at Pink.',
      label: 'Photo collection',
      source: origin,
      intro: 'Shared moments, creative work and everyday joy.',
      type: 'photos',
      sections: [],
      related: ['news', 'about'],
    },
    resources: {
      title: 'A little more to explore.',
      label: 'Resources',
      source: `${origin}resources/`,
      intro: 'Get to know our work through our brochure, announcements, newsletter and social channels.',
      type: 'resources',
      sections: [
        {
          id: 'newsletter',
          title: 'Pinkamorphosis',
          paragraphs: [
            'Pinkamorphosis is our monthly newsletter. Follow us on social media for news and everyday moments from our communities.',
          ],
        },
        {
          id: 'courses',
          title: 'Your Pink account',
          paragraphs: ['Visit our existing website to access your account.'],
          links: [{ label: 'Open account registration', url: `${origin}apprentice-registration-page/` }],
        },
      ],
      info: [
        'The original Resources page has no document list. These publications come from Pink’s existing articles and public media library.',
        'The original newsletter signup is not configured. Account registration is separate from program enrollment.',
      ],
      related: ['press', 'clubs', 'contact'],
    },
    press: {
      title: 'The story, on the record.',
      label: 'Press room',
      source: press,
      intro: 'Our announcements, release PDFs and resources for sharing Pink’s story.',
      sections: [
        {
          id: 'announcements',
          title: 'Press releases',
          paragraphs: ['Read about InnovAid, the Tran partnership, Seeds of Hope and the Breznik Summer Games.'],
          links: [{ label: 'Browse the press-release archive', page: 'press-releases' }],
        },
        {
          id: 'media',
          title: 'Media information',
          paragraphs: ['Find our logo, photographs, publications and ways to get in touch.'],
          links: [
            { label: 'Brand Kit', page: 'brand-kit' },
            { label: 'Media Resources', page: 'media-resources' },
            { label: 'Media Contact List', page: 'media-contact-list' },
          ],
        },
      ],
      related: ['resources', 'about'],
    },
    'press-releases': {
      title: 'Announcements, in their own time.',
      label: 'Press releases',
      source: `${press}press-releases/`,
      intro: 'Explore our announcements and download the accompanying releases.',
      type: 'press',
      sections: [],
      info: [
        'These announcements bring together Pink’s news posts and existing release PDFs. The original Press Releases landing page has no list.',
      ],
      related: ['press', 'resources'],
    },
    'brand-kit': {
      title: 'The same Pink.',
      label: 'Brand kit',
      source: `${press}brand-kit/`,
      intro: 'Our familiar logo. Our unmistakable pink.',
      type: 'brand',
      info: [
        'The original Brand Kit page has no downloadable kit or usage guide.',
        'No open reuse license is asserted. Confirm publication rights with Pink.',
      ],
      sections: [
        {
          id: 'identity',
          title: 'Our identity',
          paragraphs: ['Our round Pink Foundation logo pairs with our signature color, #CC0066.'],
          links: [{ label: 'Open the logo', url: `${uploads}2022/11/pink-logo-round-250x.png` }],
        },
      ],
      related: ['press', 'media-resources'],
    },
    'media-resources': {
      title: 'Images with their stories attached.',
      label: 'Media resources',
      source: `${press}media-resources/`,
      intro: 'Meet our communities through photographs and explore the work behind them.',
      info: [
        'The original Media Resources page has no media pack. Confirm image publication rights with Pink; availability is not a reuse license.',
      ],
      sections: [
        {
          id: 'available',
          title: 'Photos and publications',
          paragraphs: [
            'Browse our photographs, get to know the program through our brochure, or explore our press releases.',
          ],
          links: [
            { label: 'Browse the image collection', page: 'photos' },
            { label: 'Open the document library', page: 'resources' },
          ],
        },
      ],
      related: ['brand-kit', 'media-contact-list'],
    },
    'media-contact-list': {
      title: 'Reach the people behind the work.',
      label: 'Media contact list',
      source: `${press}media-contact-list/`,
      intro: 'Connect with us through our official social channels.',
      info: ['The original Media Contact List page provides no named media contact, email address or phone number.'],
      sections: [
        { id: 'channels', title: 'Connect with Pink', paragraphs: ['Find us on Facebook, Instagram and YouTube.'] },
      ],
      type: 'contact',
      related: ['press', 'contact'],
    },
    contact: {
      title: 'Good things start with a conversation.',
      label: 'Contact & get involved',
      source: `${origin}contact-us/`,
      intro: 'Get to know our communities, follow the work and find your way to take part.',
      info: ['The original Contact Us page provides no working form, email address, phone number or office address.'],
      type: 'contact',
      sections: [
        {
          id: 'involvement',
          title: 'Find your way into the work',
          paragraphs: ['Explore our programs and connect with us on social media.'],
          links: [
            { label: 'Get to know the program', page: 'work' },
            { label: 'Explore the clubs', page: 'clubs' },
          ],
        },
        {
          id: 'giving',
          title: 'Help the work grow',
          paragraphs: ['You can support our work with a gift through Aplos.'],
          links: [{ label: 'Give on Aplos', url: give }],
        },
      ],
      related: ['resources', 'about'],
    },
  };
  const photos = [
    {
      id: 'socialization',
      file: 'pink-socialization.jpg',
      width: 1024,
      height: 683,
      alt: 'Children hold hands in a group outdoors.',
      caption: 'Learning to play together.',
      source: news[0].source,
      category: 'Community',
    },
    {
      id: 'games',
      file: 'pink-games.jpg',
      width: 1024,
      height: 683,
      alt: 'Participants wearing medals share an outdoor winners’ podium.',
      caption: 'Cheering for Everyone.',
      source: news[1].source,
      category: 'Events',
    },
    {
      id: 'english',
      file: 'pink-english.jpg',
      width: 1024,
      height: 768,
      alt: 'A Pink group holds learning materials together.',
      caption: 'Back to Rockin’ English.',
      source: news[2].source,
      category: 'Programs',
    },
    {
      id: 'games2024',
      file: 'pink-games-2024.jpg',
      width: 1024,
      height: 683,
      alt: 'Children wearing medals stand on an outdoor podium.',
      caption: 'A shared place on the podium.',
      source: news[3].source,
      imageSource: `${uploads}2024/05/DSCF5841-1024x683.jpg`,
      category: 'Events',
    },
    {
      id: 'gamesTeam',
      file: 'pink-games-team.jpg',
      width: 1024,
      height: 683,
      alt: 'A group on a sports court reaches upward toward a basketball.',
      caption: 'A game brings everyone together.',
      source: news[3].source,
      imageSource: `${uploads}2024/05/DSCF6243-1024x683.jpg`,
      category: 'Events',
    },
    {
      id: 'seeds',
      file: 'pink-seeds-2024.jpg',
      width: 1024,
      height: 683,
      alt: 'A group outdoors holds a handmade sign together.',
      caption: 'Seeds of Hope · Our 2024 campaign.',
      source: news[4].source,
      imageSource: `${uploads}2024/05/DSCF6876-1024x683.jpg`,
      category: 'Community',
    },
    {
      id: 'seedsCommunity',
      file: 'pink-seeds-community.jpg',
      width: 1024,
      height: 683,
      alt: 'A group sits together in the open back of a vehicle outdoors.',
      caption: 'Together for the journey.',
      source: news[4].source,
      imageSource: `${uploads}2024/05/DSCF5250-1024x683.jpg`,
      category: 'Community',
    },
    {
      id: 'tran',
      file: 'pink-tran.jpg',
      width: 1024,
      height: 576,
      alt: 'A paved square and garden outside the community center in Tran.',
      caption: 'The Tran community-center partnership.',
      source: news[5].source,
      imageSource: `${uploads}2024/03/tran-0016-for-web-1024x576.jpg`,
      category: 'Community',
    },
    {
      id: 'tranPartnership',
      file: 'pink-tran-partnership.jpg',
      width: 1024,
      height: 576,
      alt: 'A statue and commemorative stone in a garden.',
      caption: 'A closer look at Tran.',
      source: news[5].source,
      imageSource: `${uploads}2024/03/tran-0017-for-web-1024x576.jpg`,
      category: 'Community',
    },
    {
      id: 'innovaidBanner',
      file: 'pink-innovaid-banner.png',
      width: 1024,
      height: 576,
      alt: 'The InnovAid name with a lightbulb graphic on a purple background.',
      caption: 'InnovAid launch artwork.',
      source: news[6].source,
      imageSource: `${uploads}2024/03/InnovAid-Announcement-Banner-1024x576.png`,
      category: 'Artwork',
    },
    {
      id: 'innovaidGraphic',
      file: 'pink-innovaid-team.png',
      width: 1024,
      height: 576,
      alt: 'Three illustrated lightbulbs, the last containing a flower.',
      caption: 'Artwork from the InnovAid announcement.',
      source: news[6].source,
      imageSource: `${uploads}2024/03/InnovAid-Announcement-Banner-bottom-1024x576.png`,
      category: 'Artwork',
    },
    {
      id: 'beginnings',
      file: 'pink-beginnings.jpg',
      width: 1024,
      height: 1024,
      alt: 'An adult and two children smile together.',
      caption: 'Our work starts with people.',
      source: about,
      imageSource: `${uploads}2022/11/pink-fun-1-480x-square-1024x1024.jpg`,
      category: 'Community',
    },
    {
      id: 'founder',
      file: 'pink-founder.jpg',
      width: 768,
      height: 432,
      alt: 'Bob Faber holds a Pink Foundation sign.',
      caption: 'Bob Faber, our founder.',
      source: about,
      imageSource: `${uploads}2024/03/2015-pink-bob-768x432.jpg`,
      category: 'Community',
    },
    {
      id: 'nigeria',
      file: 'pink-nigeria.jpg',
      width: 768,
      height: 450,
      alt: 'Children and adults gather around a table of learning materials.',
      caption: 'Learning together with Pink Nigeria.',
      source: `${origin}wp-json/wp/v2/media/405`,
      imageSource: `${uploads}2022/12/pink-nigeria-003-768x450.jpg`,
      category: 'Programs',
    },
    {
      id: 'cooking',
      file: 'pink-cooking.jpg',
      width: 1024,
      height: 539,
      alt: 'A group wearing chef uniforms stands together in a kitchen.',
      caption: 'Pink Cooking Academy.',
      source: program,
      imageSource: `${uploads}2024/03/cooking-academy-tran-for-web-1024x539.jpg`,
      category: 'Programs',
    },
    {
      id: 'innovaid',
      file: 'pink-innovaid.jpg',
      width: 1024,
      height: 539,
      alt: 'A group stands together beside an InnovAid lightbulb display.',
      caption: 'Introducing InnovAid.',
      source: program,
      imageSource: `${uploads}2024/03/innovaid-3-for-web-1024x539.jpg`,
      category: 'Programs',
    },
    {
      id: 'peshtera',
      file: 'pink-peshtera.jpg',
      width: 960,
      height: 540,
      alt: 'A child aims a colorful toy outdoors.',
      caption: 'A little time to play.',
      source: origin,
      imageSource: `${uploads}2022/11/web-peshtera-02.jpg`,
      category: 'Events',
    },
    {
      id: 'summer',
      file: 'pink-summer-camp.jpg',
      width: 1200,
      height: 675,
      alt: 'Children smile and paint together outdoors.',
      caption: 'Summer, in full color.',
      source: origin,
      imageSource: `${uploads}2024/03/pink-2023-BBU-summer-camp.jpg`,
      category: 'Events',
    },
    {
      id: 'communityWork',
      file: 'pink-community-work.jpg',
      width: 1200,
      height: 675,
      alt: 'Two young people work on a colorful alphabet mural.',
      caption: 'Creating something together.',
      source: origin,
      imageSource: `${uploads}2024/03/pink-pink-peshtera-work.jpg`,
      category: 'Community',
    },
    {
      id: 'suppliedCrafts',
      file: 'pink-arts-and-crafts.jpg',
      width: 929,
      height: 1238,
      alt: 'Children and adults make paper crafts around a table.',
      caption: 'A little color. A shared moment.',
      credit: 'Photo supplied for this redesign',
      category: 'Supplied',
    },
    {
      id: 'suppliedCourtyard',
      file: 'pink-courtyard.jpg',
      width: 929,
      height: 1238,
      alt: 'A child holds a younger child in a courtyard.',
      caption: 'The everyday joy of being together.',
      credit: 'Photo supplied for this redesign',
      category: 'Supplied',
    },
  ];
  return { reviewed: '2026-12-01', pages, news, clubs, photos, documents, social, communities, give, catalog, origin };
})();

if (typeof module !== 'undefined') module.exports = foundationContent;
