import { SUSTAIN_AI_PAGE_RECORD } from "./sustainAiData";

/**
 * Canonical scraped & media-migrated fallback + CMS seed data for the 9
 * Phase-2 migrated institutional pages.
 *
 * Every image/media URL in this module points to persistent migrated assets under
 * `/uploads/cms/pages/...` (zero hotlinks to geetauniversity.edu.in).
 */

export interface MigratedPageSeo {
  title: string;
  description: string;
  keywords: string[];
  canonical: string;
  ogImage: string;
}

export interface MigratedPageRecord {
  slug: string;
  pageTitle: string;
  template: string;
  seo: MigratedPageSeo;
  sections: Array<{
    sectionKey: string;
    title: string;
    sortOrder: number;
    body: Record<string, any>;
  }>;
}

export const ABOUT_GEETA_UNIVERSITY_DEFAULT = {
  hero: {
    badge: "Panipat • Delhi NCR • Since 1985",
    title: "About Geeta University",
    subtitle: "LOCATED AT THE HISTORICAL CITY OF PANIPAT, DELHI NCR, INDIA",
    heroImage: "/uploads/cms/pages/shared/new-building-3-1-full.webp",
    heroImageAlt: "Campus view of educational institution in Panipat",
    ctaLabel: "WE HAVE XEDGE",
    ctaHref: "/xedge",
    secondaryCtaLabel: "Explore Programs",
    secondaryCtaHref: "/programs-after-12th",
  },
  aboutStory: {
    heading: "About",
    highlight: "Geeta University",
    paragraphs: [
      "Geeta University comes from the Lineage of Geeta Group of Institutions, a giant educational hub with a presence since 1985.",
      "Geeta Group of Institutions provide the runway for thousands of dreams to take flight and reach the destination of chosen careers through a journey marked with expertise, experience, and excellence.",
      "Today Geeta University represents the culmination of the aspirations, ambitions, and the honest attempts of its founders at providing a world class professional curriculum rendered through an invigorating campus environment.",
      "Geeta University is poised to take you to great heights because its wings are made of the vision of higher global knowledge and it is rooted in the philosophy of Karma.",
      "One notable factor about Geeta University is the thrust on ethics and preparation to offer to the country a Complete Corporate Citizen; citizens, who are national assets; citizens, who are productive resources; Citizens, who lead the charge of innovation; and citizens, who are living examples of Empowering Education, Empowering Minds.",
      "At Geeta University, sophisticated learning finds place with street smart common sense that Indians are known for. International students gain much practical experience about India and Indian values. They can take this knowledge, learned at Geeta University campus and through its curriculum, to their home countries and share it with the world.",
      "This endeavor is aided by experienced faculty that inspires the students to achieve their passion and reach for the best. These teachers come from diverse backgrounds of academics, industry expertise, and business leadership. They teach with the common goal of channeling the energy and enthusiasm of the students to their best.",
      "Our programs add value to your education and our campus is designed to give you access to all round personality development. Our curriculum helps to bring out and nurture your innate passion and our international exchange programs pave the way for our students to explore and trace the impact of the diverse tapestry of global cultures.",
      "Inspiring Faculty, Invigorating Campus, Globally Accepted Curriculum, and an Eye on Future Ready Complete Corporate Citizens.",
      "THIS IS THE EDGE OF GEETA UNIVERSITY.",
    ],
    galleryImages: [
      {
        image: "/uploads/cms/pages/about-geeta-university/campus-life-12.webp",
        alt: "Geeta Campus life",
        caption: "Vibrant Student Campus Life",
      },
      {
        image: "/uploads/cms/pages/about-geeta-university/geeta_university.webp",
        alt: "Geeta University Campus View",
        caption: "Geeta University Campus View",
      },
      {
        image: "/uploads/cms/pages/about-geeta-university/geeta_university2.webp",
        alt: "University Buildings",
        caption: "Modern Academic Blocks",
      },
      {
        image: "/uploads/cms/pages/about-geeta-university/geeta_university3.webp",
        alt: "Campus Facilities",
        caption: "World-Class Campus Facilities",
      },
      {
        image: "/uploads/cms/pages/about-geeta-university/new-building-3.webp",
        alt: "Campus view of educational institution in Panipat",
        caption: "Geeta University Panipat Campus",
      },
    ],
  },
  identity: {
    heading: "Our Identity",
    subtitle:
      "Building on the best pedigree from the past to fast forward into the future. Our identity reflects the bold, brave, and brilliant vision for the future of Geeta University.",
    introLabel: "Our theme colours hold a deeper meaning:",
    colors: [
      {
        name: "Saffron",
        hex: "#E8871A",
        description:
          "Reflects the knowledge of the Indian saints from our glorious past.",
      },
      {
        name: "Blue",
        hex: "#0A1F44",
        description:
          "Represents the future driven by technology, promoting an open learning environment and reaching new heights of academic excellence.",
      },
    ],
    crestStatement:
      "The crest of our logo icon represents the bold and brave new world our students inhabit and our faculties envision. It informs the world that Geeta University is the hub of knowledge and the future of the students is secure here.",
  },
  coreValues: {
    heading: "Core Values Of Geeta University",
    values: [
      {
        title: "Journey of Excellence",
        description:
          "Since 1985, Geeta Group of Institutions has built a legacy of academic rigor, continuous improvement, and student achievement across disciplines.",
      },
      {
        title: "On the Wheels of Ethics",
        description:
          "Rooted in the philosophy of Karma and integrity, we nurture responsible, Complete Corporate Citizens guided by ethical conduct.",
      },
      {
        title: "Taking the Enterprise on Fast Track",
        description:
          "Through industry integration, global exposure, and practical skill building, students accelerate from classroom foundations to career impact.",
      },
      {
        title: "Towards Destination Future",
        description:
          "A technology-enabled, globally connected learning environment empowering minds for leadership, innovation, and lifelong success.",
      },
    ],
  },
  legacyEcosystem: {
    image: "/uploads/cms/pages/shared/campus.webp",
  },
};

export const ADMISSIONS_DEFAULT = {
  hero: {
    badge: "Admissions Open • GUTS Scholarship Test",
    title: "ADMISSIONS",
    subtitle:
      "GU offers courses that follow international standards of education. Our admission processes ensure that you qualify for your dream course. If you are an achiever, talented and driven, GUTS-the entrance test at GU will give wings to your dreams.",
    heroImage: "/uploads/cms/pages/shared/new-building-3-1-full.webp",
    heroImageAlt: "Campus view of educational institution in Panipat",
    ctaLabel: "Apply Online Now",
    ctaHref: "https://admissions.geetauniversity.edu.in/",
    secondaryCtaLabel: "Explore Programs",
    secondaryCtaHref: "/programs-after-12th",
  },
  gutsGateway: {
    eyebrow: "Geeta University Test of Scholars",
    heading: "GUTS IS THE GATEWAY TO FUTURE",
    subheading: "GUTS is Geeta University Test of Scholars",
    paragraphs: [
      "At Geeta University we believe that nothing should come between a student and his passion and students should get more chances to access the education they want! Geeta university already stands committed to various scholarships on Merit, Sports excellence, Social responsibility eligibility etc and now wants to extend its support to every deserving student with GUTS*.",
      "Your guts* score can get you up to 100% off fees. Students admitted on merit can also apply through GUTS and score higher scholarships.",
      "Your dream course and your future is just a click away!",
      "Click on the link below to find out more about the courses, admission process and scholarship opportunities to carve your path to the future.",
    ],
    ctaLabel: "Explore Programs",
    ctaHref: "/programs-after-12th",
    quickPaths: [
      {
        title: "Programs After 12th",
        description: "Undergraduate degree & integrated programs across 11 schools.",
        href: "/programs-after-12th",
      },
      {
        title: "Post Graduate Programs",
        description: "MBA, M.Tech, MCA, M.Com, M.Pharm & Master’s specializations.",
        href: "/post-graduate-programs",
      },
      {
        title: "Doctoral Programs (Ph.D.)",
        description: "Research-intensive Ph.D. disciplines across engineering, management, law & sciences.",
        href: "/phd",
      },
      {
        title: "Fee Structure & Scholarships",
        description: "Merit, GUTS, Sports & Social Responsibility scholarships up to 100%.",
        href: "/fee-and-scholarship",
      },
    ],
  },
  legacyEcosystem: {
    image: "/uploads/cms/pages/shared/campus.webp",
  },
};

export const ISR_DEFAULT = {
  hero: {
    badge: "Community Engagement & Sustainability",
    title: "Institutional Social Responsibility",
    subtitle:
      "Geeta University takes pride in its social responsibility programs that aim to contribute positively to society through sustainable and impactful initiatives.",
    heroImage: "/uploads/cms/pages/shared/f-block-1-full.webp",
    heroImageAlt: "Campus view of educational institution in Panipat",
  },
  intro: {
    quote:
      "To become the flag bearers of significant societal changes, educated youth must grow up in an environment where institutional social responsibility is at the heart of individual and organizational development. Keeping that same tone of faith, Institutional Social Responsibility (ISR) is a top priority at Geeta University. The University believes that key changes occur as a result of community involvement and societal transformation. This is why the administration has worked hard to provide a platform for students and faculty members to participate in various social outreach projects. Geeta University, Panipat has collaborated with numerous renowned public and private sector institutions and organizations to organize a large number of ISR projects aimed at the inclusive development of underprivileged sections of society. Here’s a quick rundown of the Geeta University’s major ISR initiatives",
  },
  initiatives: {
    items: [
      {
        title: "Environment Safety",
        image:
          "/uploads/cms/pages/institutional-social-responsibility/safeguard-enviroment.webp",
        imageAlt: "Environment Safety initiative at Geeta University",
        paragraphs: [
          "The environment is an important aspect of our lives. If we don’t take care of it, the planet will eventually become uninhabitable. The first step to protecting the environment is creating awareness. We cannot protect the environment by recycling a few things or planting some trees. It is equally important to change our lifestyles and habits for the betterment of future generations.",
        ],
        bullets: [
          "Geeta University is committed to preserving its green belt (located inside the campus).",
          "We regularly plant new trees (On 1 km strech on either side of the university) while ensuring that the old ones are properly cared for and nurtured.",
        ],
      },
      {
        title: "Go With Green",
        image:
          "/uploads/cms/pages/institutional-social-responsibility/gwithgreen.webp",
        imageAlt: "Project Go With Green at Geeta University",
        paragraphs: [
          "Project “Go with Green” is Geeta University’s initiative to heal the planet. As a part pf the project, the students of the University contribute towards evironmental protection in their own small way, thus enhancing the planet’s life. It's goal is to increase the amount of green cover. The project benefits the environment while posing no financial burden on the government.",
        ],
        bullets: [],
      },
      {
        title: "Blood Donation Camps",
        image:
          "/uploads/cms/pages/institutional-social-responsibility/blood-camp.webp",
        imageAlt: "Voluntary Blood Donation Camp at Geeta University",
        paragraphs: [
          "Following the motto ‘Donate Blood, Donate Life’, we took some time off from regular academic schedule, for a noble cause and organized a voluntary blood donation camp. The camp was organized in the University campus itself and received an excellent response from the students and the staff. This serves as a motivating factor for the donors; encouraging them to actively participate in blood donation camps in the future and contribute towards society.",
        ],
        bullets: [],
      },
      {
        title: "Social Inclusion",
        image:
          "/uploads/cms/pages/institutional-social-responsibility/social-1024x576.webp",
        imageAlt: "Social Inclusion program at Geeta University",
        paragraphs: [
          "We are engaging, involving, and inspiring people on our campus, in communities, and around the world to improve our understanding of social inclusion and how we can foster inclusive and effective solutions.",
        ],
        bullets: [],
      },
      {
        title: "Awareness and Training Camps on Health and Hygiene",
        image:
          "/uploads/cms/pages/institutional-social-responsibility/hygiene.webp",
        imageAlt: "Awareness and Training Camps on Health and Hygiene",
        paragraphs: [
          "It is important for everyone to be aware of the dangers of poor hygiene and how impacts the society. Awareness camps are a great way to educate people on the importance of cleanliness.",
          "The first thing to note about awareness camps is that they are not just limited to one topic. The reason why most such camps focus on health and hygiene is that it is a major problem that needs to be addressed without any delay. It is important for everyone to be aware of the dangers of poor hygiene and how it can spread. Awareness camps are a great way to educate people on the importance of cleanliness.",
          "The camps are also an opportunity to learn about various health-related topics like HIV/AIDS, Tuberculosis, Malaria, etc.",
        ],
        bullets: [],
      },
      {
        title: "Pollution Free Inclusion",
        image:
          "/uploads/cms/pages/institutional-social-responsibility/pollution.webp",
        imageAlt: "Pollution Free Campus initiative",
        paragraphs: [
          "Pollution is a major concern for all countries in the world. The pollution free campus project is a campaign to make campuses more environment friendly by promoting sustainable practices such as carpooling, recycling, and composting. The project helps students to learn about sustainability and give them hands-on experience with environmental issues. One way this can be done is by having students participate in activities that promote sustainability on campus such as setting up recycling bins and planting trees. A campus can be made pollution-free by using solar panels, recycling, and wind power.",
        ],
        bullets: [],
      },
      {
        title: "Public Engagements",
        image:
          "/uploads/cms/pages/institutional-social-responsibility/public-1024x682.webp",
        imageAlt: "Public Engagements at Geeta University",
        paragraphs: [
          "This is a dynamic program that aims to empower underprivileged children of society to unlock their full potential. Processes under this program include interactive session, games, group discussions, creative assignments, and stress elimination techniques like breathing and pranayama.",
        ],
        bullets: [],
      },
    ],
  },
  legacyEcosystem: {
    image: "/uploads/cms/pages/shared/campus.webp",
  },
};

export const LEADERSHIP_DEFAULT = {
  hero: {
    badge: "Guiding Excellence in Education",
    title: "Leadership",
    subtitle:
      "Meet the visionary leaders of Geeta University who inspire and lead our institution towards achieving academic and research excellence.",
    heroImage: "/uploads/cms/pages/shared/f-block-1-full.webp",
    heroImageAlt: "Campus view of educational institution in Panipat",
  },
  chancellorMessage: {
    heading: "Chancellor's Message",
    speakerName: "Sh. S. P. Bansal",
    speakerRole: "Chancellor, Geeta University",
    body: "Geeta University has sprung from the Geeta Group of Institutions, a massive hub of education that has existed since 1985. Geeta University stands as a beacon of learning, driven by a passion for excellence in education, research, and community engagement. Our commitment to fostering an environment of intellectual curiosity, diversity, and inclusivity is at the core of everything we do. As Chancellor, I am dedicated to upholding the traditions and values that make Geeta University a hub of transformative education. Our faculty, recognized for their expertise and commitment to teaching, ensure that our students receive a world-class education that prepares them for the challenges and opportunities of the future. At Geeta University, we believe in the idea of powering education to empower minds, inspire innovation, and contribute to the betterment of society. Our vibrant campus provides a platform for students to explore their passions, engage in research, and develop the skills needed to become leaders in their chosen fields.",
    quote:
      "“I invite you to explore the wealth of opportunities that Geeta University has to offer and join us in our pursuit of knowledge, discovery, and positive change. Together, let us continue to make a lasting impact on the world.”",
  },
  legacyEcosystem: {
    image: "/uploads/cms/pages/shared/campus.webp",
  },
};

export const MAP_DEFAULT = {
  hero: {
    badge: "Panipat • Haryana • Delhi NCR",
    title: "Geeta University Campus Location",
    subtitle: "Naultha, Panipat – Rohtak Highway (NH-71A) Panipat – 132145 (Haryana)",
    heroImage: "/uploads/cms/pages/shared/new-building-3-1-full.webp",
    heroImageAlt: "Campus view of educational institution in Panipat",
    ctaLabel: "How to Reach Us",
    ctaHref: "/how-to-reach-us",
    secondaryCtaLabel: "Contact University",
    secondaryCtaHref: "/contact-us",
  },
  map: {
    title: "Geeta University Campus Location",
    subtitle: "Naultha, Panipat – Rohtak Highway (NH-71A) Panipat – 132145 (Haryana)",
    mapEmbedUrl:
      "https://www.google.com/maps/embed?pb=!1m14!1m8!1m3!1d3479.195822273379!2d76.893264!3d29.305931!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x390dc3b5533b6d9f%3A0x1b563db61bcc0195!2sGEETA%20UNIVERSITY%2C%20NAULTHA%2C%20PANIPAT!5e0!3m2!1sen!2sin!4v1738119248160!5m2!1sen!2sin",
  },
  campusDetails: {
    address: "Naultha, Panipat – Rohtak Highway (NH-71A) Panipat – 132145 (Haryana)",
    directionsUrl:
      "https://www.google.com/maps/search/?api=1&query=GEETA+UNIVERSITY+NAULTHA+PANIPAT",
  },
  legacyEcosystem: {
    image: "/uploads/cms/pages/shared/campus.webp",
  },
};

export const CONFERENCES_DEFAULT = {
  hero: {
    badge: "Research & Global Academic Exchange",
    title: "Conferences",
    subtitle:
      "Stay updated on national and international conferences hosted by Geeta University.",
    heroImage: "/uploads/cms/pages/shared/f-block-1-full.webp",
    heroImageAlt: "Campus view of educational institution in Panipat",
  },
  featuredConference: {
    badge: "Flagship International Conference",
    title: "International Conference 2023",
    subtitle:
      "International Conference on Computational Science and Management (ICCSM-2023) • 7th–8th April 2023",
    image:
      "/uploads/cms/pages/national-and-international-conferences/inter_confe-1.webp",
    imageAlt: "International Conference 2023 at Geeta University",
    paragraphs: [
      "Geeta University is organizing an International Conference on Computational Science and Management (ICCSM-2023) from 7th-8th April 2023. This maiden international conference stands first in the series of international conglomeration of renowned professional entities from the academia, industry, policy makers, and scholars all around the world. This aims at fostering exchange of ideas, innovative thinking and business ideas besides addressing the emerging concerns from the technological world.",
      "The conference aims to provide a special opportunity to a galaxy of academicians and professionals to discuss, debate and dialogue on various issues-old, arcane and emerging in the field of Computational Science and Management.",
      "Geeta University students will have access to various national and international conferences of the academic interest and they will be prepared to shine at these conferences too with assistance from the faculty and the management.",
    ],
  },
  conferenceOverview: {
    heading: "Conferences",
    description:
      "The major objective of the conference is to provide opportunities for academicians, research scholars, scientists, technocrats and professionals from across the globe to share their research through the conference podium. Moreover, it provide opportunities for academicians, research scholars, scientists, technocrats and professionals to receive informal in-depth feedback through discussions and to enable them to establish contact with professionals in other countries and institutions. Even in an increasingly networked world of internet and satellite conferences, there is no substitute for personal interaction what Edward R. Murrow calls “the last three feet of communication”. It is individuals, not data streams, who must ultimately build the connections that in turn create lasting international research partnerships. The conference will make efforts to harness the expertise of current Engineers and researchers. To facilitate discussion on business and economic environment that will expedite the nation’s growth and stability.To bridge the gap between academic wisdom and practical knowledge. To develop a series of focused research topics that will benefit the academic world. Changing Government Policies and Impact Challenges for Business Leaders in dealing with Uncertainty Financial inclusion: Challenges and Opportunities Leveraging Diversity at Work Research Paper Presentation.",
    hostCityNote:
      "According to the legend, Panipat was one of the five cities (prasthas) founded by the Pandava brothers during the times of the Mahabharata; its historic name being anduprastha. Panipat was the scene of three pivotal battles in the Indian history. Panipat is situated on Shershah Suri Marg (now known as G.T. road), 90 KM north of Delhi. The newly constructed flyover across NH-44 completed in year 2008 is one of the longest layovers in India.",
    themes: [
      "Changing Government Policies and Impact",
      "Challenges for Business Leaders in Dealing with Uncertainty",
      "Financial Inclusion: Challenges and Opportunities",
      "Leveraging Diversity at Work",
      "Research Paper Presentation",
    ],
  },
  conferenceSeries: {
    heading: "Past Conferences",
    items: [
      {
        title: "International Conference 2021",
        image:
          "/uploads/cms/pages/national-and-international-conferences/international-conference-2021.webp",
        secondaryImage:
          "/uploads/cms/pages/national-and-international-conferences/img9-cropd.webp",
        alt: "International Conference 2021 at Geeta University",
        caption: "Global research collaboration, paper presentations & panel discussions.",
      },
      {
        title: "National Conference on futuristic technology 2020",
        image:
          "/uploads/cms/pages/national-and-international-conferences/ncft2020.webp",
        alt: "National Conference on Futuristic Technology 2020",
        caption: "NCFT-2020 bringing together engineers, scholars & industry leaders.",
      },
    ],
  },
  legacyEcosystem: {
    image: "/uploads/cms/pages/shared/campus.webp",
  },
};

export const SKILL_CENTRE_DEFAULT = {
  hero: {
    badge: "Industry Centres of Excellence",
    title: "Skills Centre",
    subtitle:
      "Enhance your skills with Geeta University's Skill Centre programs and workshops in partnership with global technology leaders.",
    heroImage: "/uploads/cms/pages/skill-centre/skill-centre.webp",
    heroImageAlt: "Geeta University Skill Centre",
    ctaLabel: "Explore Geeta Technical Hub",
    ctaHref: "/edge/gth",
  },
  centres: {
    heading: "Global Industry Skill Centres",
    items: [
      {
        name: "G-SKILLS",
        logo: "/uploads/cms/pages/skill-centre/skill-centre.webp",
        bannerImage: "/uploads/cms/pages/skill-centre/skill-centre.webp",
        description:
          "G-SKILLS is a platform where you solve real-world problems, build software, learn to collaborate, and give your coding skills a level up. Hundreds of students participating.",
      },
      {
        name: "GitHub Copilot",
        logo: "/uploads/cms/pages/skill-centre/github_logo-300x123.webp",
        bannerImage:
          "/uploads/cms/pages/skill-centre/github-skill-centre-banner.webp",
        description:
          "GitHub Copilot is your AI pair programmer that empowers you to complete tasks 55% faster by turning natural language prompts into coding suggestions.",
      },
      {
        name: "HubSpot",
        logo: "/uploads/cms/pages/skill-centre/hub1-300x87.webp",
        bannerImage:
          "/uploads/cms/pages/skill-centre/hubspot-skill-centre-banner.webp",
        description:
          "HubSpot is a CRM platform with all the software, integrations, and resources you need to connect marketing, sales, content management, and customer service.",
      },
      {
        name: "Amazon Web Services (AWS)",
        logo: "/uploads/cms/pages/skill-centre/aws-300x180.webp",
        bannerImage:
          "/uploads/cms/pages/skill-centre/aws-skill-centre-banner.webp",
        description:
          "Amazon Web Services, Inc. is a subsidiary of Amazon providing on-demand cloud computing platforms and APIs on a metered pay-as-you-go basis.",
      },
      {
        name: "Red Hat",
        logo: "/uploads/cms/pages/skill-centre/red-hat-logo-300x169.webp",
        bannerImage:
          "/uploads/cms/pages/skill-centre/redhat-skill-centre-banner.webp",
        description:
          "Red Hat, Inc. is an American IBM subsidiary software company that provides open-source software products to enterprises.",
      },
      {
        name: "Cisco",
        logo: "/uploads/cms/pages/skill-centre/cisco-logo-png-1-300x159.webp",
        bannerImage:
          "/uploads/cms/pages/skill-centre/cisco-skill-centre-banner.webp",
        description:
          "Cisco is an American multinational technology conglomerate corporation headquartered in San Jose, California. Integral to the growth of Silicon Valley, Cisco develops, manufactures, and sells networking hardware, software, telecommunications equipment and other high-technology services and products.",
      },
      {
        name: "CompTIA",
        logo: "/uploads/cms/pages/skill-centre/comptia-e1648891105697-300x84.webp",
        bannerImage:
          "/uploads/cms/pages/skill-centre/comptia-skill-centre-banner.webp",
        description:
          "The Computing Technology Industry Association is an American non-profit trade association, issuing professional certifications for the information technology industry. It is considered one of the IT industry’s top trade associations.",
      },
      {
        name: "Google Cloud Platform",
        logo: "/uploads/cms/pages/skill-centre/google-cloud-logo-300x169.webp",
        bannerImage:
          "/uploads/cms/pages/skill-centre/google-cloud-skill-centre-banner.webp",
        description:
          "Google Cloud Platform, offered by Google, is a suite of cloud computing services that runs on the same infrastructure that Google uses internally for its end-user products, such as Google Search, Gmail, Google Drive, and YouTube.",
      },
      {
        name: "Microsoft Azure",
        logo: "/uploads/cms/pages/skill-centre/micro-azure-300x87.webp",
        bannerImage:
          "/uploads/cms/pages/skill-centre/microsoft-azure-skill-centre-banner.webp",
        description:
          "Microsoft Azure, often referred to as Azure, is a cloud computing service operated by Microsoft for application management via Microsoft-managed data centers.",
      },
      {
        name: "EC-Council",
        logo: "/uploads/cms/pages/skill-centre/ec-council-logo-2-300x84.webp",
        bannerImage:
          "/uploads/cms/pages/skill-centre/ec-council-skill-centre-banner.webp",
        description:
          "The International Council of Electronic Commerce Consultants is an American organization that offers cybersecurity certification, education, training, and services in various cybersecurity skills. EC-Council is headquartered in Albuquerque, New Mexico, and has certified over 237,000 professionals from 145 countries.",
      },
      {
        name: "VMware",
        logo: "/uploads/cms/pages/skill-centre/vmware-300x150.webp",
        bannerImage:
          "/uploads/cms/pages/skill-centre/vmware-skill-centre-banner.webp",
        description:
          "VMware, Inc. is an American cloud computing and virtualization technology company with headquarters in California. VMware was the first commercially successful company to virtualize the x86 architecture.",
      },
      {
        name: "Oracle Cloud",
        logo: "/uploads/cms/pages/skill-centre/oracle_logo-300x93.webp",
        bannerImage:
          "/uploads/cms/pages/skill-centre/oracle-skill-centre-banner.webp",
        description:
          "Oracle Cloud is a cloud computing service offered by Oracle Corporation providing servers, storage, network, applications and services through a global network of Oracle Corporation managed data centers. The company allows these services to be provisioned on demand over the Internet.",
      },
    ],
  },
  legacyEcosystem: {
    image: "/uploads/cms/pages/shared/campus.webp",
  },
};

export const TECHNICAL_EVENTS_DEFAULT = {
  hero: {
    badge: "Geeta Technical Hub • Workshops & Hackathons",
    title: "TECHNICAL EVENTS",
    subtitle:
      "From coding competitions to robotic workshops to making mechanical waste workable, Technical events shall keep the practical application close to the theory at Geeta University.",
    heroImage: "/uploads/cms/pages/technical-events/event-full.webp",
    heroImageAlt: "Technical Events at Geeta University",
    ctaLabel: "Geeta Technical Hub",
    ctaHref: "https://www.facebook.com/gtechnicalhub",
  },
  events: {
    heading: "Workshops, Seminars & Competitions",
    items: [
      {
        title: "National Science Day",
        image: "/uploads/cms/pages/technical-events/event.webp",
        paragraphs: [
          "The School of Sciences at Geeta University celebrated National Science Day in honor of the great Sir C. V. Raman and his groundbreaking discovery of the Raman effect.",
          "The celebration featured an exciting project/model-making competition and an expert lecture on the latest developments in the field of science.",
        ],
      },
      {
        title: "HR Talk",
        image: "/uploads/cms/pages/technical-events/expert-1.webp",
        paragraphs: [
          "As a part of the ongoing Bootcamp Geeta Technical Hub has successfully organized an HR Talk for students wherein Mr. @Amit Kataria, Chief Human Resources Officer, Hanu Inc. (Hanu Softwares) shared their suggestions & experience with the students. He also educated students on how they can achieve their goals and how they can get a good salary package.",
        ],
      },
      {
        title: "Important Skills Needed For Entrepreneurial Success.",
        image: "/uploads/cms/pages/technical-events/himesh-1.webp",
        paragraphs: [
          'Geeta University organized an event focused on "Entrepreneurial Skills". Dr. Himesh Sharma from Skill lab Chandigarh was the speaker and discussed the important skills needed for entrepreneurial success. Students gained insights on how mastering these skills can help them perform well in their jobs and drive their businesses towards success.',
        ],
      },
      {
        title: "Career in Cloud Computing",
        image: "/uploads/cms/pages/technical-events/cloud-min-2048x1365.webp",
        paragraphs: [
          "Cloud computing is the on-demand availability of computer system resources, especially data storage and computing power, without direct active management by the user. The term is generally used to describe data centers available to many users over the Internet. This program was arranged to gain knowledge and practical experience of Cloud Computing from the Innovative, Knowledgeable, and Professional Resource Person. The session was aimed to understand the changes in new technology and provide the ability to pursue new challenging business models or to achieve a significant competitive advantage of using Cloud Computing in the software industry.",
        ],
      },
      {
        title: "Campus to Corporate",
        image: "/uploads/cms/pages/technical-events/student-rszd.webp",
        paragraphs: [
          "Campus to Corporate – A Life-Changing Transformation, The whole session is how students make a transition from college life to corporate climate and to help them deal with a range of new challenges in an accountable, professional and incredible manner.",
        ],
      },
      {
        title: "Problem Solving Skills",
        image: "/uploads/cms/pages/technical-events/problem.webp",
        paragraphs: [
          "One of the most important skills that an engineer brings to the table is the ability to think critically and to solve a problem. Problem-solving is a complex skill that requires supporting skills, such as critical and creative thinking, self-directed learning, team working, communication, and many others, that must be developed too.",
        ],
      },
      {
        title: "Artificial Intelligence",
        image: "/uploads/cms/pages/technical-events/ai-workshop-banner.webp",
        paragraphs: [
          "Artificial Intelligence will lead a revolution in personalized medicine – from diagnosing brain tumors to deciding which cancer treatment is best for a person. Artificial Intelligence will revolutionize our lives by closing the gap between what humans are capable of and what is actually possible. AI penetrates into all areas to take on the basic tasks of people, interacting perfectly with our daily life. This digital revolution will make the business world more competitive. The efficiency and other economic benefits of code-based AI will continue to disrupt every aspect of human work.",
        ],
      },
      {
        title: "JAVA + Android",
        image: "/uploads/cms/pages/technical-events/problem-solve-actual.webp",
        paragraphs: [
          "Android App Development Workshop mainly focuses on how to use Android OS for building your own Android Application. The workshop will start from the basics like designing layouts and building complex layouts. Once the basics of Android are done we will begin with building Apps.",
        ],
      },
      {
        title: "Etabs",
        image:
          "/uploads/cms/pages/technical-events/etabs-structural-workshop.webp",
        paragraphs: [
          "Students from the Engineering department have enrolled themselves in Etabs Value added course under Mr. Ajay Singh Thakur, Students have learned to model Grids, Frame Structures for both RCC and Steel Structures, In-depth knowledge of property modifiers was given in reference to IS 1893 and 13920:2016 Codes. Load Assigning and Analysis was successfully performed by students.",
        ],
      },
      {
        title: "Advance Excel",
        image: "/uploads/cms/pages/technical-events/adv_excl.webp",
        paragraphs: [
          "The department of Engineering has organized a 5-days workshop on ” Advanced Excel “, from 17th Jan 2022 to 21st Jan 2022. The workshop was conducted with the intention to bridge the gap between computer knowledge and its application using excel. We have also invited faculty from other departments also & the resource person provided a hands-on task to the participants. After the successful completion of the workshop, certificates were provided to the participants on behalf of their performance.",
        ],
      },
      {
        title: "Research Methodology",
        image:
          "/uploads/cms/pages/technical-events/g-care-research-methodology.webp",
        paragraphs: [
          "Geeta- Center for Academic Research Excellence (G-Care) organized a seminar on Introduction to Research Methodology. G-Care is the R&D cell of Geeta University. The seminar was inaugurated by Chairman, S.P. Bansal, and he inspired the faculty member to do research and take G-Care to new heights. This was followed by an expert lecture by Dr. Ashwini Kumar. He elaborated on the importance of research and then explained the various steps involved in research",
        ],
      },
    ],
  },
  legacyEcosystem: {
    image: "/uploads/cms/pages/shared/campus.webp",
  },
};

export const VISION_AND_MISSION_DEFAULT = {
  hero: {
    badge: "Guiding Philosophy • Geeta University",
    title: "Vision and Mission",
    subtitle:
      "Explore the core vision and mission of Geeta University, aimed at creating a dynamic and innovative academic environment for future leaders.",
    heroImage:
      "/uploads/cms/pages/vision-and-mission/compass-rose-over-a-hazy-campus-sunrise-full.webp",
    heroImageAlt: "Campus view of educational institution in Panipat",
  },
  visionMission: {
    visionHeading: "Vision",
    visionText:
      "To reach the pinnacle of academic excellence and nurture the dreams and visions of students aspiring to evolve into well-rounded technocrats, professionals, scientists, leaders, and entrepreneurs, dedicated to nation-building.",
    missionHeading: "Mission",
    missionItems: [
      "To inspire academic excellence, through a student-centered and outcome-based teaching-learning process.",
      "To develop the right knowledge, skills, behavior, and attitude among students.",
      "To promote interdisciplinary research.",
      "To establish a strong industry-academia connection.",
      "To nurture entrepreneurship and support the innovative ideas of students.",
    ],
  },
  legacyEcosystem: {
    image: "/uploads/cms/pages/shared/campus.webp",
  },
};

export const MIGRATED_PAGES_DATA: MigratedPageRecord[] = [
  {
    slug: "about-geeta-university",
    pageTitle: "About Geeta University",
    template: "institutional",
    seo: {
      title: "About Geeta University | Excellence in Education",
      description:
        "Discover the history, vision, and values behind Geeta University. Learn about our commitment to academic excellence and holistic development.",
      keywords: ["About", "About Geeta University", "Geeta Group of Institutions"],
      canonical: "https://geetauniversity.edu.in/about-geeta-university",
      ogImage: "/uploads/cms/pages/shared/new-building-3-1-full.webp",
    },
    sections: [
      {
        sectionKey: "hero",
        title: "Hero Banner",
        sortOrder: 1,
        body: ABOUT_GEETA_UNIVERSITY_DEFAULT.hero,
      },
      {
        sectionKey: "aboutStory",
        title: "About Geeta University",
        sortOrder: 2,
        body: ABOUT_GEETA_UNIVERSITY_DEFAULT.aboutStory,
      },
      {
        sectionKey: "identity",
        title: "Our Identity",
        sortOrder: 3,
        body: ABOUT_GEETA_UNIVERSITY_DEFAULT.identity,
      },
      {
        sectionKey: "coreValues",
        title: "Core Values Of Geeta University",
        sortOrder: 4,
        body: ABOUT_GEETA_UNIVERSITY_DEFAULT.coreValues,
      },
      {
        sectionKey: "legacy_ecosystem",
        title: "Legacy & Ecosystem",
        sortOrder: 5,
        body: ABOUT_GEETA_UNIVERSITY_DEFAULT.legacyEcosystem,
      },
    ],
  },
  {
    slug: "admissions",
    pageTitle: "Admissions",
    template: "institutional",
    seo: {
      title:
        "Admissions - Best Private University in Haryana Delhi NCR - Geeta University",
      description:
        "Apply for admissions at Geeta University, Panipat. Discover courses, GUTS scholarships up to 100%, and our holistic admission process.",
      keywords: [
        "Admissions",
        "Geeta University Admissions",
        "GUTS",
        "Geeta University Test of Scholars",
      ],
      canonical: "https://geetauniversity.edu.in/admissions",
      ogImage: "/uploads/cms/pages/shared/new-building-3-1-full.webp",
    },
    sections: [
      {
        sectionKey: "hero",
        title: "Admissions Hero",
        sortOrder: 1,
        body: ADMISSIONS_DEFAULT.hero,
      },
      {
        sectionKey: "gutsGateway",
        title: "GUTS Gateway & Quick Links",
        sortOrder: 2,
        body: ADMISSIONS_DEFAULT.gutsGateway,
      },
      {
        sectionKey: "legacy_ecosystem",
        title: "Legacy & Ecosystem",
        sortOrder: 3,
        body: ADMISSIONS_DEFAULT.legacyEcosystem,
      },
    ],
  },
  {
    slug: "institutional-social-responsibility",
    pageTitle: "Institutional Social Responsibility",
    template: "institutional",
    seo: {
      title:
        "Institutional Social Responsibility at Geeta University | Impactful Initiatives",
      description:
        "Geeta University takes pride in its social responsibility programs that aim to contribute positively to society through sustainable and impactful initiatives.",
      keywords: [
        "Institutional Social Responsibility",
        "ISR",
        "Geeta University",
        "Environment Safety",
        "Go With Green",
      ],
      canonical:
        "https://geetauniversity.edu.in/institutional-social-responsibility",
      ogImage: "/uploads/cms/pages/shared/f-block-1-full.webp",
    },
    sections: [
      {
        sectionKey: "hero",
        title: "ISR Hero Banner",
        sortOrder: 1,
        body: ISR_DEFAULT.hero,
      },
      {
        sectionKey: "intro",
        title: "ISR Philosophy",
        sortOrder: 2,
        body: ISR_DEFAULT.intro,
      },
      {
        sectionKey: "initiatives",
        title: "ISR Initiatives",
        sortOrder: 3,
        body: ISR_DEFAULT.initiatives,
      },
      {
        sectionKey: "legacy_ecosystem",
        title: "Legacy & Ecosystem",
        sortOrder: 4,
        body: ISR_DEFAULT.legacyEcosystem,
      },
    ],
  },
  {
    slug: "leadership",
    pageTitle: "Leadership",
    template: "institutional",
    seo: {
      title: "Leadership at Geeta University | Guiding Excellence in Education",
      description:
        "Meet the visionary leaders of Geeta University who inspire and lead our institution towards achieving academic and research excellence.",
      keywords: ["Leadership", "Geeta University Leadership", "Chancellor"],
      canonical: "https://geetauniversity.edu.in/leadership",
      ogImage: "/uploads/cms/pages/shared/f-block-1-full.webp",
    },
    sections: [
      {
        sectionKey: "hero",
        title: "Leadership Hero",
        sortOrder: 1,
        body: LEADERSHIP_DEFAULT.hero,
      },
      {
        sectionKey: "chancellorMessage",
        title: "Chancellor's Message",
        sortOrder: 2,
        body: LEADERSHIP_DEFAULT.chancellorMessage,
      },
      {
        sectionKey: "legacy_ecosystem",
        title: "Legacy & Ecosystem",
        sortOrder: 3,
        body: LEADERSHIP_DEFAULT.legacyEcosystem,
      },
    ],
  },
  {
    slug: "map",
    pageTitle: "Geeta University Campus Location",
    template: "institutional",
    seo: {
      title:
        "MAP - Best Private University in Haryana Delhi NCR - Geeta University",
      description:
        "Information about the Geeta University building, academic and campus life and surrounding suburbs and attractions to give you an overview..",
      keywords: [
        "Map",
        "how to reach to geeta university",
        "map of geeta university",
        "geeta university",
      ],
      canonical: "https://geetauniversity.edu.in/map",
      ogImage: "/uploads/cms/pages/shared/new-building-3-1-full.webp",
    },
    sections: [
      {
        sectionKey: "hero",
        title: "Campus Location Hero",
        sortOrder: 1,
        body: MAP_DEFAULT.hero,
      },
      {
        sectionKey: "map",
        title: "Google Maps Embed",
        sortOrder: 2,
        body: MAP_DEFAULT.map,
      },
      {
        sectionKey: "campusDetails",
        title: "Campus Address & Directions",
        sortOrder: 3,
        body: MAP_DEFAULT.campusDetails,
      },
      {
        sectionKey: "legacy_ecosystem",
        title: "Legacy & Ecosystem",
        sortOrder: 4,
        body: MAP_DEFAULT.legacyEcosystem,
      },
    ],
  },
  {
    slug: "national-and-international-conferences",
    pageTitle: "National & International Conferences",
    template: "institutional",
    seo: {
      title: "National & International Conferences - Geeta University",
      description:
        "Stay updated on national and international conferences hosted by Geeta University.",
      keywords: [
        "international conferences",
        "national conference",
        "GU",
        "Geeta University",
      ],
      canonical:
        "https://geetauniversity.edu.in/national-and-international-conferences",
      ogImage: "/uploads/cms/pages/shared/f-block-1-full.webp",
    },
    sections: [
      {
        sectionKey: "hero",
        title: "Conferences Hero",
        sortOrder: 1,
        body: CONFERENCES_DEFAULT.hero,
      },
      {
        sectionKey: "featuredConference",
        title: "International Conference 2023",
        sortOrder: 2,
        body: CONFERENCES_DEFAULT.featuredConference,
      },
      {
        sectionKey: "conferenceOverview",
        title: "Conference Objectives & Themes",
        sortOrder: 3,
        body: CONFERENCES_DEFAULT.conferenceOverview,
      },
      {
        sectionKey: "conferenceSeries",
        title: "Conference Archives",
        sortOrder: 4,
        body: CONFERENCES_DEFAULT.conferenceSeries,
      },
      {
        sectionKey: "legacy_ecosystem",
        title: "Legacy & Ecosystem",
        sortOrder: 5,
        body: CONFERENCES_DEFAULT.legacyEcosystem,
      },
    ],
  },
  {
    slug: "skill-centre",
    pageTitle: "Skill Centre",
    template: "institutional",
    seo: {
      title: "Skill Centre - Geeta University",
      description:
        "Enhance your skills with Geeta University's Skill Centre programs and workshops.",
      keywords: [
        "Skill centre",
        "skills centers",
        "center of excellence",
        "github",
        "hubspot",
        "aws",
        "Microsoft",
        "cisco",
        "redhat",
      ],
      canonical: "https://geetauniversity.edu.in/skill-centre",
      ogImage: "/uploads/cms/pages/skill-centre/skill-centre.webp",
    },
    sections: [
      {
        sectionKey: "hero",
        title: "Skill Centre Hero",
        sortOrder: 1,
        body: SKILL_CENTRE_DEFAULT.hero,
      },
      {
        sectionKey: "centres",
        title: "Global Skill Centres",
        sortOrder: 2,
        body: SKILL_CENTRE_DEFAULT.centres,
      },
      {
        sectionKey: "legacy_ecosystem",
        title: "Legacy & Ecosystem",
        sortOrder: 3,
        body: SKILL_CENTRE_DEFAULT.legacyEcosystem,
      },
    ],
  },
  {
    slug: "technical-events",
    pageTitle: "Technical Events",
    template: "institutional",
    seo: {
      title: "Technical Events at Geeta University | Innovate, Compete & Learn",
      description:
        "Stay updated on the latest technical events at Geeta University. Participate in workshops, hackathons, and competitions to enhance your skills.",
      keywords: [
        "TECHNICAL EVENTS",
        "technical events at geeta university",
        "tech events at geeta university",
        "tech fests",
      ],
      canonical: "https://geetauniversity.edu.in/technical-events",
      ogImage: "/uploads/cms/pages/technical-events/event-full.webp",
    },
    sections: [
      {
        sectionKey: "hero",
        title: "Technical Events Hero",
        sortOrder: 1,
        body: TECHNICAL_EVENTS_DEFAULT.hero,
      },
      {
        sectionKey: "events",
        title: "Technical Events & Workshops",
        sortOrder: 2,
        body: TECHNICAL_EVENTS_DEFAULT.events,
      },
      {
        sectionKey: "legacy_ecosystem",
        title: "Legacy & Ecosystem",
        sortOrder: 3,
        body: TECHNICAL_EVENTS_DEFAULT.legacyEcosystem,
      },
    ],
  },
  {
    slug: "vision-and-mission",
    pageTitle: "Vision and Mission",
    template: "institutional",
    seo: {
      title: "Vision & Mission of Geeta University | Shaping Future Leaders",
      description:
        "Explore the core vision and mission of Geeta University, aimed at creating a dynamic and innovative academic environment for future leaders.",
      keywords: [
        "Vision and Mission",
        "vision and mission of geeta university",
        "geeta university vision",
        "geeta university mission",
      ],
      canonical: "https://geetauniversity.edu.in/vision-and-mission",
      ogImage:
        "/uploads/cms/pages/vision-and-mission/compass-rose-over-a-hazy-campus-sunrise-full.webp",
    },
    sections: [
      {
        sectionKey: "hero",
        title: "Vision & Mission Hero",
        sortOrder: 1,
        body: VISION_AND_MISSION_DEFAULT.hero,
      },
      {
        sectionKey: "visionMission",
        title: "Vision and Mission Statements",
        sortOrder: 2,
        body: VISION_AND_MISSION_DEFAULT.visionMission,
      },
      {
        sectionKey: "legacy_ecosystem",
        title: "Legacy & Ecosystem",
        sortOrder: 3,
        body: VISION_AND_MISSION_DEFAULT.legacyEcosystem,
      },
    ],
  },
  SUSTAIN_AI_PAGE_RECORD,
];
