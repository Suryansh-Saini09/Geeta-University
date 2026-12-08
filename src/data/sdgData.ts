export interface SdgGoal {
  number: number;
  name: string;
  slug: string;
  color: string;
  image: string;
  description: string;
}

export interface SdgReportItem {
  title: string;
  year: string;
  url: string;
}

export interface SdgIntroItem {
  intro: string;
  commitment: string;
}

export interface SdgNarrative {
  overview: string;
  research: string;
  survey: string;
  staff: string;
  students: string;
  courses: string;
  initiatives: string;
  activities: string;
  impact: string;
  policy: string;
}

export interface SdgTopicReport {
  title: string;
  url: string;
}

export interface SdgTopicActivity {
  title: string;
  description?: string;
  images?: string[];
}

export interface SdgTopic {
  title: string;
  icon: string;
  description: string;
  highlight_title: string;
  highlight: string;
  reports?: SdgTopicReport[];
  subsections?: string[];
  image?: string;
  image_heading?: string;
  image_alt?: string;
  activities?: SdgTopicActivity[];
}

export const SDG_UPLOAD_BASE = "/uploads/all";

export function getSdgImageUrl(relativeImagePath: string): string {
  return `${SDG_UPLOAD_BASE}/${relativeImagePath}?v=20261123`;
}

export const SDG_GOALS: SdgGoal[] = [
  {
    number: 1,
    name: "No Poverty",
    slug: "no-poverty",
    color: "#E5243B",
    image: "3121/goal_01_no_poverty.png",
    description:
      "Explore Geeta University initiatives and activities related to ending poverty and promoting inclusive opportunities.",
  },
  {
    number: 2,
    name: "Zero Hunger",
    slug: "zero-hunger",
    color: "#DDA63A",
    image: "3122/goal_02_zero_hunger.png",
    description:
      "Explore initiatives related to food security, nutrition, and sustainable agriculture.",
  },
  {
    number: 3,
    name: "Good Health and Well-Being",
    slug: "good-health-and-well-being",
    color: "#4C9F38",
    image: "3123/goal_03_good_health_wellbeing.png",
    description:
      "Explore activities that support health, wellness, and well-being.",
  },
  {
    number: 4,
    name: "Quality Education",
    slug: "quality-education",
    color: "#C5192D",
    image: "3124/goal_04_quality_education.png",
    description:
      "Explore efforts to promote inclusive, equitable, and quality education.",
  },
  {
    number: 5,
    name: "Gender Equality",
    slug: "gender-equality",
    color: "#FF3A21",
    image: "3125/goal_05_gender_equality.png",
    description:
      "Explore initiatives supporting gender equality and equal opportunities.",
  },
  {
    number: 6,
    name: "Clean Water and Sanitation",
    slug: "clean-water-and-sanitation",
    color: "#26BDE2",
    image: "3126/goal_06_clean_water_sanitation.png",
    description:
      "Explore water conservation, sanitation, and responsible water-use initiatives.",
  },
  {
    number: 7,
    name: "Affordable and Clean Energy",
    slug: "affordable-clean-energy",
    color: "#FCC30B",
    image: "3127/goal_07_affordable_clean_energy.png",
    description:
      "Explore clean-energy awareness and energy-efficiency initiatives.",
  },
  {
    number: 8,
    name: "Decent Work and Economic Growth",
    slug: "decent-work-and-economic-growth",
    color: "#A21942",
    image: "3128/goal_08_decent_work_economic_growth.png",
    description:
      "Explore initiatives related to employability, entrepreneurship, and economic opportunity.",
  },
  {
    number: 9,
    name: "Industry, Innovation and Infrastructure",
    slug: "industry-innovation-and-infrastructure",
    color: "#FD6925",
    image: "3129/goal_09_industry_innovation_infrastructure.png",
    description:
      "Explore innovation, research, and technology-related initiatives.",
  },
  {
    number: 10,
    name: "Reduced Inequalities",
    slug: "reduced-inequalities",
    color: "#DD1367",
    image: "3130/goal_10_reduced_inequalities.png",
    description:
      "Explore initiatives supporting inclusion, accessibility, and equal opportunities.",
  },
  {
    number: 11,
    name: "Sustainable Cities and Communities",
    slug: "sustainable-cities-and-communities",
    color: "#FD9D24",
    image: "3131/goal_11_sustainable_cities_communities.png",
    description:
      "Explore activities related to sustainable communities and campus development.",
  },
  {
    number: 12,
    name: "Responsible Consumption and Production",
    slug: "responsible-consumption-and-production",
    color: "#BF8B2E",
    image: "3132/goal_12_responsible_consumption_production.png",
    description:
      "Explore responsible resource use, waste reduction, and sustainability initiatives.",
  },
  {
    number: 13,
    name: "Climate Action",
    slug: "climate-action",
    color: "#3F7E44",
    image: "3133/goal_13_climate_action.png",
    description:
      "Explore climate awareness and environmental sustainability initiatives.",
  },
  {
    number: 14,
    name: "Life Below Water",
    slug: "life-below-water",
    color: "#0A97D9",
    image: "3134/goal_14_life_below_water.png",
    description:
      "Explore awareness and activities related to aquatic ecosystems and marine conservation.",
  },
  {
    number: 15,
    name: "Life on Land",
    slug: "life-on-land",
    color: "#56C02B",
    image: "3135/goal_15_life_on_land.png",
    description:
      "Explore biodiversity, green spaces, and terrestrial ecosystem conservation.",
  },
  {
    number: 16,
    name: "Peace, Justice and Strong Institutions",
    slug: "peace-justice-and-strong-institutions",
    color: "#00689D",
    image: "3136/goal_16_peace_justice_strong_institutions.png",
    description:
      "Explore initiatives related to justice, inclusion, transparency, and strong institutions.",
  },
  {
    number: 17,
    name: "Partnerships for the Goals",
    slug: "partnerships-for-the-goals",
    color: "#19486A",
    image: "3137/goal_17_partnerships_for_the_goals.png",
    description:
      "Explore collaborations and partnerships that support sustainable development.",
  },
];

export const SDG_REPORT_CATALOG: Record<number, SdgReportItem[]> = {
  1: [
    {
      title: "SDG 1 Activity Report - No Poverty",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3041/SDG1_Activity_Report-Geeta-University.pdf",
    },
  ],
  2: [
    {
      title: "SDG 2 Activity Report - Zero Hunger",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3027/SDG2_Activity_Report_Geeta_University.pdf",
    },
  ],
  3: [
    {
      title: "SDG 3 Activity Report - Good Health and Well-Being",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3028/SDG3_Activity_Report_Geeta_University.pdf",
    },
  ],
  4: [
    {
      title: "SDG 4 Activity Report - Quality Education",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3033/SDG4_Activity_Report_Geeta_University.pdf",
    },
  ],
  5: [
    {
      title: "SDG 5 Activity Report - Gender Equality",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3030/SDG5_Activity_Report_Geeta_University.pdf",
    },
  ],
  6: [
    {
      title: "SDG 6 Activity Report - Clean Water and Sanitation",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3034/SDG6_Activity_Report_Geeta_University.pdf",
    },
  ],
  7: [
    {
      title: "SDG 7 Activity Report - Affordable and Clean Energy",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3035/SDG7_Activity_Report-Geeta-University.pdf",
    },
  ],
  8: [
    {
      title: "SDG 8 Activity Report - Decent Work and Economic Growth",
      year: "Official Activity Report",
      url: "/uploads/all/3057/SDG8_Activity_Report_Geeta_University-final.pdf",
    },
  ],
  9: [
    {
      title: "SDG 9 Activity Report - Industry, Innovation and Infrastructure",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3036/SDG9_Activity_Report_Geeta_University.pdf",
    },
  ],
  10: [
    {
      title: "SDG 10 Activity Report - Reduced Inequalities",
      year: "Official Activity Report",
      url: "/uploads/all/3058/SDG10_Activity_Report_Geeta_University-final.pdf",
    },
  ],
  11: [
    {
      title: "SDG 11 Activity Report - Sustainable Cities and Communities",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3037/SDG11_Activity_Report-Geeta-University.pdf",
    },
  ],
  12: [
    {
      title: "SDG 12 Activity Report - Responsible Consumption and Production",
      year: "Official Activity Report",
      url: "/uploads/all/3059/SDG12_Activity_Report_Geeta_University-final.pdf",
    },
  ],
  13: [
    {
      title: "SDG 13 Activity Report - Climate Action",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3038/SDG13_Activity_Report-Geeta-University.pdf",
    },
  ],
  14: [
    {
      title: "SDG 14 Activity Report - Life Below Water",
      year: "Official Activity Report",
      url: "/uploads/all/3060/SDG14_Activity_Report_Geeta_University-final.pdf",
    },
  ],
  15: [
    {
      title: "SDG 15 Activity Report - Life on Land",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3039/SDG15_Activity_Report-_Geeta-University.pdf",
    },
  ],
  16: [
    {
      title: "SDG 16 Activity Report - Peace, Justice & Strong Institutions",
      year: "January 2024 - June 2026",
      url: "/uploads/all/3040/SDG16_Activity_Report-_Geeta-University.pdf",
    },
  ],
  17: [
    {
      title: "SDG 17 Activity Report - Partnerships for the Goals",
      year: "Official Activity Report",
      url: "/uploads/all/3061/SDG17_Activity_Report_Geeta_University-final.pdf",
    },
  ],
};

export const SDG_INTRO: Record<number, SdgIntroItem> = {
  1: {
    intro:
      "Geeta University’s SDG 1 Activity Report covers January 2024 to June 2026 and records community-support activities relevant to No Poverty. The report lists donation drives, a rural survey, free eye and dental check-up camps, a medical check-up camp, a vocational-skills orientation, a food-processing workshop, and an NSS special camp. It also notes that a dedicated poverty-reduction programme was not recorded in the reviewed activity workbook, so the documented activities should not be presented as proof of a formal poverty-alleviation scheme.",
    commitment:
      "The report provides an activity record related to community support and access to services. Further verified information about needs-based financial assistance or formal poverty-reduction programmes can be added when supporting university documentation is available.",
  },
  4: {
    intro:
      "Geeta University’s SDG 4 Activity Report covers January 2024 to June 2026 and records 450 activity rows across expert sessions and workshops, faculty development and governance, educational and field visits, school outreach, academic recognition, conferences and competitions, industry engagement, wellness, community service, and student life. Examples highlighted in the report include faculty development programmes, industrial visits, school outreach, student recognition, and research and entrepreneurship activities.",
    commitment:
      "The report documents a broad range of teaching, learning, faculty-development, outreach, and student-development activities. Specific learning outcomes or long-term impact should be added when supported by verified assessment data.",
  },
  5: {
    intro:
      "Geeta University’s SDG 5 Activity Report covers January 2024 to June 2026 and records 10 activities related to gender observances, safety and empowerment, and women’s sport. The report includes International Women’s Day programmes, a self-defence workshop, a POSH awareness and legal-rights session, a financial-wellness session, and women’s inter-university volleyball and cricket tournaments.",
    commitment:
      "The supplied report documents gender-awareness, safety, empowerment, and women’s sports activities. Additional verified information on participation, policy implementation, and outcomes can be included when available.",
  },
  6: {
    intro:
      "Geeta University’s SDG 6 Activity Report covers January 2024 to June 2026 and records one activity directly mapped to Clean Water and Sanitation: World Water Day, observed on 22 March 2024. The report also identifies a grooming and hygiene drive and a personal hygiene and menstrual-health counselling session under other SDG records; these are related activities rather than additional activities directly mapped to SDG 6 in this report.",
    commitment:
      "The supplied report provides limited direct evidence for SDG 6. Verified information on drinking-water access, water conservation, wastewater management, sanitation facilities, or water-quality monitoring would strengthen this section.",
  },
  7: {
    intro:
      "Geeta University’s SDG 7 Activity Report covers January 2024 to June 2026. It explicitly states that no dedicated solar, renewable-energy, energy-saving, or electricity-awareness activities were recorded in the reviewed workbook. The report lists environment and sustainability activities as proposed or related evidence, including World Environment Day programmes, plantation drives, an NSS environmental session, and the National Sustainability Conclave and Awards. A third-party mention of solar facilities is marked as unverified by the report.",
    commitment:
      "The report does not establish direct clean-energy initiatives or outcomes. Any claims about renewable-energy installations, energy efficiency, or campus energy use should be added only after confirmation through official university records.",
  },
  9: {
    intro:
      "Geeta University’s SDG 9 Activity Report covers January 2024 to June 2026 and records 24 activities across hackathons and innovation challenges, expert talks and AI workshops, science and technology events, conferences and outreach, and industry engagement. Examples include the Smart India Hackathon internal round, NexHack, HackForge 2.0, AI-focused sessions, National Science Day programmes, Sustain AI 2026, FinTech Conclave 2026, and engagement with industry representatives.",
    commitment:
      "The report documents student innovation, technology learning, research events, and industry engagement. Verified startup outcomes, patents, research outputs, or infrastructure-impact measures can be added when supporting evidence is available.",
  },
  11: {
    intro:
      "Geeta University’s SDG 11 Activity Report covers January 2024 to June 2026 and records 24 activities. These include national and cultural celebrations, heritage and tourism awareness, cultural festivals, cleanliness drives, and green-campus campaigns. The report highlights events such as World Heritage Day, World Tourism Day, the Global Youth Festival, Sangrila, YUGANTAR 2.0, recurring cleanliness drives, and the World Environment Day 2026 campaign.",
    commitment:
      "The supplied report documents campus cleanliness, cultural participation, and heritage-awareness activities. Further verified evidence on accessibility, sustainable transport, waste management, resilience, or community-level outcomes can be added when available.",
  },
  13: {
    intro:
      "Geeta University’s SDG 13 Activity Report covers January 2024 to June 2026 and records 14 activities mapped to Climate Action. The report highlights plantation drives, environment-day observances, an NSS environmental-protection session, and a cleanliness and green-campus campaign. It also identifies some sessions and outreach entries whose SDG mapping should be checked before they are described as direct climate-action outcomes.",
    commitment:
      "The supplied report documents environmental awareness and campus-greening activities. Additional verified climate-related research, emissions data, or measurable outcomes can be added when supporting records are available.",
  },
  15: {
    intro:
      "Geeta University’s SDG 15 Activity Report covers January 2024 to June 2026 and records eight activities mapped to Life on Land. The report includes plantation drives, a Miyawaki forest establishment, an Earth Day plantation drive, an environment-health-day plantation drive, a nursery educational visit, an apiculture workshop, and environment-focused NSS activities. The report flags one awareness entry for SDG-mapping review.",
    commitment:
      "The supplied report documents tree-planting, forest-creation, and environmental-awareness activities. Biodiversity measurements, survival rates for planted trees, or other longer-term outcomes should be added only when verified evidence is available.",
  },
  16: {
    intro:
      "Geeta University’s SDG 16 Activity Report covers January 2024 to June 2026 and records nine activities under peace, civic awareness, constitutional values, safety, and prevention campaigns. Examples include National Voters Day, voter-awareness activities, World Peace Day, Constitution Day, an expert session on peaceful living, fire-safety awareness, road-safety awareness, and an anti-drug campaign.",
    commitment:
      "The supplied report documents civic-awareness, peace-education, safety, and prevention activities. Related legal-literacy sessions, youth-parliament activities, and human-rights awareness are also listed as related activities in the report.",
  },
};

export function getSdgIntro(goal: SdgGoal): SdgIntroItem {
  return (
    SDG_INTRO[goal.number] ?? {
      intro:
        goal.description ||
        `Explore Geeta University activities related to ${goal.name}.`,
      commitment: `The page brings together the themes, academic connections and documented activity records relevant to ${goal.name}. University-specific claims should be supported by current reports, approved policies or other verifiable records.`,
    }
  );
}

export const SDG_NARRATIVES: Record<number, SdgNarrative> = {
  1: {
    overview:
      "No Poverty focuses on ending poverty in all its forms and strengthening access to opportunities, essential services and social protection. In a university context, the goal connects education with inclusion, employability, community support and awareness of the economic barriers that can limit participation in society.",
    research:
      "Research connected with No Poverty can examine livelihood security, financial inclusion, access to education, rural development, social protection, employment and the causes of economic vulnerability. Relevant work may use field surveys, policy analysis, data studies, case research or community-based projects. Project entries should identify the research question, team, period, method and documented output.",
    survey:
      "A literacy survey for No Poverty can explore awareness of poverty, inequality, access to public services, financial literacy and the role of education in improving opportunity. Questions may assess understanding of structural causes as well as knowledge of local support systems. Report the survey design, participant group, valid response count and analysis method before presenting findings.",
    staff:
      "Faculty can contribute through teaching, research and community-oriented knowledge sharing on poverty, livelihoods, economics, social policy and inclusive development. Professional staff may support access to student services, outreach coordination and the effective delivery of institutional support processes. Describe only documented roles, programmes or contributions.",
    students:
      "Students can engage with poverty-related issues through volunteering, financial-literacy activities, community surveys, social innovation and projects addressing access to education or essential services. Service-learning can help students understand local needs while applying disciplinary knowledge. Record the partner community, student role, activity date and evidence of completion.",
    courses:
      "Relevant curriculum connections may appear in economics, commerce, management, social sciences, law, education, public policy and development studies. Course mapping should point to specific syllabus units and learning outcomes covering poverty, livelihoods, inequality, financial inclusion or social protection. Include only approved courses with clear documentary alignment.",
    initiatives:
      "Institutional work related to No Poverty may include documented community support, access and inclusion measures, skill development, career readiness and partnerships with organisations working on livelihoods. Explain the purpose, target group, delivery model and responsible unit for each initiative. Distinguish a one-time activity from an ongoing programme.",
    activities:
      "Relevant events may include financial-literacy sessions, career guidance, vocational orientation, community surveys, donation or support drives and discussions on inclusive development. Each record should include its date, organiser, audience and activity summary. Participation or beneficiary figures should be taken from event records rather than estimated.",
    impact:
      "Potential indicators include access to support services, participation in skill-building, completion of training, financial-literacy learning and referrals to relevant services. Report a baseline and measurement period where available. An event or donation count is an output, not proof that poverty has been reduced.",
    policy:
      "Relevant policy evidence may include approved scholarship and financial-assistance rules, equal-opportunity provisions, student support procedures and community-engagement guidelines. Publish the official title, approval date, scope and responsible office. Do not imply that a particular assistance scheme exists unless its current policy or record is available.",
  },
  2: {
    overview:
      "Zero Hunger seeks to end hunger, improve nutrition and promote sustainable agriculture. For a university, the goal can be explored through food security, access to nutritious and affordable meals, responsible food consumption, food-waste prevention, agricultural learning and engagement with food systems.",
    research:
      "Research aligned with Zero Hunger may cover nutrition, food security, sustainable farming, soil health, crop resilience, food processing, supply chains, post-harvest management and food-waste reduction. Interdisciplinary work can connect agriculture, biotechnology, health, business and technology. Record the research team, objective, method, period and verifiable output.",
    survey:
      "A Zero Hunger literacy survey can examine knowledge of balanced nutrition, food security, sustainable agriculture, food labelling, food waste and responsible consumption. It may also explore awareness of student access to affordable and nutritious meals. State the participant group, survey period, questionnaire method, response count and analysis before publishing results.",
    staff:
      "Faculty contributions may include teaching and research in agriculture, nutrition, food science, biotechnology, health and sustainable resource management. Operational staff may contribute through food-service coordination, hygiene practices, procurement and waste-handling procedures. Document the actual role and supporting record rather than assuming participation.",
    students:
      "Students can explore food security through nutrition awareness, agricultural projects, food-waste audits, community engagement, innovation challenges and volunteering. Student projects may investigate meal affordability, food preservation, sustainable growing methods or responsible consumption. Identify the project, team, activity and evidence of completion.",
    courses:
      "Relevant curriculum links may include agriculture, horticulture, food technology, nutrition, biotechnology, microbiology, environmental science and business supply-chain subjects. Map each course to specific syllabus topics such as crop production, nutrition, food safety, sustainable agriculture or food systems. Use approved curriculum documents as evidence.",
    initiatives:
      "University initiatives may be described under food access, campus dining, nutrition awareness, responsible procurement, food-waste measurement and agricultural outreach where records exist. Explain how a programme operates, who it serves and how it is monitored. Keep Campus Food Waste, Student Hunger and National Hunger as distinct themes, and do not treat them as verified programmes without evidence.",
    activities:
      "Relevant activities may include nutrition sessions, food-safety workshops, agricultural demonstrations, farmer interactions, food-waste awareness, kitchen-garden learning and community food-support activities. Event descriptions should state the date, organiser, audience and documented activity. Any quantity of food collected, served or diverted from waste requires a reliable record.",
    impact:
      "Useful measures may include food-waste quantities, participation in nutrition education, access and affordability feedback, agricultural training outcomes and documented community engagement. Explain the measurement method and reporting period. Do not infer improved nutrition or reduced hunger from awareness events alone.",
    policy:
      "Relevant documents may include food safety and hygiene procedures, campus dining guidelines, procurement standards, waste segregation rules, nutrition-related guidance and approved agricultural or outreach policies. List only current documents with an identifiable issuing authority and approval status.",
  },
  3: {
    overview:
      "Good Health and Well-Being promotes healthy lives and well-being for people of all ages. The university context includes health education, preventive care, physical activity, mental well-being, safe environments and access to appropriate health information and services.",
    research:
      "Research may address public health, disease prevention, nutrition, physical activity, mental health, healthcare access, health technologies and community health needs. Work can involve clinical or non-clinical research, surveys, literature reviews and interdisciplinary projects. Include ethical approval details where applicable and identify the published or documented output.",
    survey:
      "A health-literacy survey can explore awareness of preventive healthcare, healthy lifestyles, mental well-being, nutrition, physical activity and access to support. Questions should be age-appropriate, voluntary and designed to protect privacy. Publish only aggregated findings with the survey method, response count and limitations clearly stated.",
    staff:
      "Faculty may contribute through health-related teaching, research, first-aid or wellness education and community awareness. Staff roles may include coordinating campus services, safety procedures, sports facilities and student support. Describe available services and documented participation accurately, without implying clinical provision where none is established.",
    students:
      "Students can contribute through health clubs, sports, wellness campaigns, peer education, community health outreach and academic projects. Activities may encourage preventive habits and reduce stigma around seeking support. Do not publish personal health information; report participation only in aggregate and with appropriate consent.",
    courses:
      "Relevant academic links may include pharmacy, health sciences, nursing or allied health where offered, psychology, sports science, nutrition, biotechnology and public health topics. Map courses using specific learning outcomes and approved syllabus content, not programme names alone. Identify whether the connection is theoretical, practical or research-based.",
    initiatives:
      "Documented initiatives may relate to health awareness, preventive screening, counselling, physical activity, sports access, first aid, hygiene and health-service partnerships. Each entry should explain the service or activity, its intended users, delivery arrangements and dates. Separate regular services from occasional awareness events.",
    activities:
      "Relevant activities include health camps, expert sessions, wellness workshops, sports events, mental-health awareness and preventive-health campaigns. Include event dates, organisers, facilitators and supporting records. Medical services and screening outcomes should be described only to the extent supported by authorised records.",
    impact:
      "Possible indicators include participation in wellness activities, health-literacy assessment, use of support services, sports participation and documented screening or referral activity. Protect confidentiality and use aggregated data. Attendance at a health event does not by itself demonstrate improved health outcomes.",
    policy:
      "Relevant documents may include health and safety procedures, counselling protocols, anti-tobacco rules, sports safety guidance, emergency response procedures and referral information. List the current approved version and contact point for each policy or service.",
  },
  4: {
    overview:
      "Quality Education aims to ensure inclusive and equitable quality education and promote lifelong learning opportunities for all. It connects the university's academic mission with accessible learning, effective teaching, student support, research skills, digital learning and opportunities for continuous development.",
    research:
      "Research may explore teaching methods, learning outcomes, educational technology, inclusive pedagogy, assessment, teacher development, digital access and lifelong learning. Evidence can include funded projects, classroom studies, publications and documented educational innovation. Describe the research question, methodology, team and output.",
    survey:
      "A sustainability and learning-literacy survey can assess awareness of quality education, inclusion, lifelong learning, digital learning and the role of education in sustainable development. Questions may distinguish familiarity with SDG 4 from actual learning experiences. Publish the instrument, participant group, response count and analysis method with any findings.",
    staff:
      "Faculty contribute through curriculum design, mentoring, assessment, research supervision, professional development and inclusive teaching practices. Non-teaching staff support learning through libraries, laboratories, digital systems, admissions, accessibility and student services. Use verifiable training, service and participation records.",
    students:
      "Students contribute through peer learning, academic societies, tutoring, competitions, research, feedback and community education. Their work may include digital-learning resources, school outreach and projects that improve access to knowledge. Record the activity, intended learners, student roles and available outputs.",
    courses:
      "Curriculum mapping can identify how programmes develop disciplinary knowledge, critical thinking, digital skills, research methods, ethics and sustainability literacy. Undergraduate and postgraduate courses should be linked through approved syllabi and learning outcomes. Note practical learning, internships and project work where documented.",
    initiatives:
      "Relevant initiatives may include faculty development, learning-resource access, digital education, academic mentoring, school outreach, inclusive learning support and lifelong-learning opportunities. Describe eligibility, delivery format, frequency and responsible unit. Distinguish an established service from a proposed activity.",
    activities:
      "Events may include conferences, workshops, expert lectures, faculty development programmes, educational visits, academic competitions and school engagement. Provide the date, theme, organiser, speaker and audience. Where available, link to proceedings, presentations or event reports.",
    impact:
      "Useful indicators include course completion, student progression, learning assessment, faculty development participation, access to learning resources and outreach reach. Explain the cohort, period and calculation method. Avoid presenting activity volume as evidence of improved learning without assessment.",
    policy:
      "Relevant policy evidence may include academic regulations, assessment rules, accessibility and inclusion procedures, research integrity guidance, faculty development frameworks and student grievance processes. Use approved and current documents, with their effective dates and issuing authorities.",
  },
  5: {
    overview:
      "Gender Equality seeks to end discrimination and violence, ensure equal participation and expand opportunities for women and girls. In higher education, the goal relates to safety, representation, equitable access, leadership, respectful environments and awareness of rights and responsibilities.",
    research:
      "Research may examine gender representation, workplace equality, access to education, safety, health, leadership, economic participation and social barriers. Studies should use appropriate methods and protect participant privacy. List research outputs with authors, dates, publication details and clear relevance to the goal.",
    survey:
      "A gender-equality literacy survey can assess awareness of equal rights, respectful conduct, prevention of harassment, reporting channels, representation and institutional support. Participation should be voluntary and responses handled confidentially. Report only aggregated findings with clear methodology and safeguards.",
    staff:
      "Faculty and staff can support gender equality through inclusive teaching, fair recruitment and development practices, awareness sessions, mentoring and implementation of approved safety procedures. Record training, committee roles and activities only where official documentation exists. Avoid disclosing sensitive case information.",
    students:
      "Students can engage through gender-awareness activities, leadership opportunities, peer education, sports participation, legal-literacy sessions and campaigns against discrimination and harassment. Student-led work should promote dignity and inclusion. Use approved photographs and aggregate participation data.",
    courses:
      "Relevant curriculum themes may appear in law, sociology, psychology, management, education, public health and social sciences. Course mapping can identify content on rights, gender studies, workplace equality, safety, inclusion and social policy. Cite the approved course and specific syllabus unit.",
    initiatives:
      "Institutional initiatives may include gender-sensitisation programmes, safety awareness, grievance mechanisms, leadership development, equal-opportunity measures and support services. Explain the mechanism, scope, responsible office and access route. Do not claim a policy or service is operational unless current documentation confirms it.",
    activities:
      "Relevant activities may include International Women's Day programmes, self-defence workshops, legal-rights sessions, financial-wellness sessions, awareness seminars and women's sports events. Include dates and event records, and describe the actual focus rather than using broad labels alone.",
    impact:
      "Potential indicators include participation by gender, representation in leadership, access to support, training completion and feedback on safety or inclusion. Use consistent definitions and protect confidentiality. A campaign's occurrence should not be described as proof that discrimination has been eliminated.",
    policy:
      "Relevant documents may include the POSH policy, equal-opportunity policy, anti-discrimination rules, grievance procedures, safety protocols and relevant student or employee conduct codes. Display the current approved versions, reporting contacts and effective dates.",
  },
  6: {
    overview:
      "Clean Water and Sanitation focuses on water availability, sustainable water management, sanitation and hygiene. A campus perspective can include safe drinking water, sanitation access, water-use efficiency, wastewater treatment, water-quality monitoring and awareness of responsible water practices.",
    research:
      "Research may cover water quality, treatment technologies, groundwater, rainwater harvesting, wastewater reuse, sanitation, hydrology and water-efficient systems. Projects should specify the site, sampling or modelling method, period and findings. Technical claims require test results or project documentation.",
    survey:
      "A water and sanitation literacy survey can examine awareness of safe water, hygiene, conservation, sanitation access and wastewater impacts. It may assess everyday practices and understanding of local water challenges. Publish the survey method and aggregated results only after validation.",
    staff:
      "Faculty may contribute through water-related teaching, laboratory research, environmental monitoring and public awareness. Operational staff may support plumbing maintenance, water supply, sanitation facilities, cleaning schedules and reporting of leaks. Describe actual systems and responsibilities supported by records.",
    students:
      "Students can participate through water-conservation campaigns, hygiene education, water audits, research projects and community outreach. Projects may investigate water use or communicate practical conservation measures. Report locations, methods and outcomes only where documented.",
    courses:
      "Relevant topics may appear in environmental science, civil engineering, agriculture, chemistry, biotechnology, public health and related programmes. Map approved course units covering water treatment, hydrology, sanitation, environmental monitoring and resource management.",
    initiatives:
      "Documented initiatives may relate to drinking-water access, sanitation facilities, rainwater harvesting, wastewater treatment, reuse, leak reduction and hygiene awareness. Describe the infrastructure or programme, its operational status and the evidence available. Do not claim water safety or savings without testing or measurement records.",
    activities:
      "Activities may include World Water Day observances, hygiene sessions, water audits, demonstrations, laboratory visits and community awareness programmes. Provide dates, organisers and supporting material. Distinguish awareness activity from technical intervention.",
    impact:
      "Useful measures include water consumption, treated or reused wastewater volumes, water-quality test results, leak repairs, sanitation access and participation in hygiene education. State units, monitoring frequency and source. Do not infer water conservation from awareness campaigns alone.",
    policy:
      "Relevant documents may include water-use procedures, sanitation and hygiene standards, wastewater management plans, laboratory safety guidance and environmental operating procedures. List only approved documents and indicate the facilities or activities they cover.",
  },
  7: {
    overview:
      "Affordable and Clean Energy promotes access to reliable, sustainable and modern energy. For a university, the goal can be considered through energy access, renewable-energy use, efficient buildings, responsible electricity consumption, energy education and transparent monitoring of energy performance.",
    research:
      "Research may explore solar technologies, renewable energy systems, energy storage, smart grids, efficient appliances, building performance and energy policy. Include prototypes, publications and projects only when documented. Technical claims should identify the system, capacity, operating period and source of measurements.",
    survey:
      "An energy-literacy survey can examine knowledge of renewable energy, energy efficiency, electricity use, conservation behaviours and climate connections. It may assess awareness of campus energy practices without assuming that respondents know actual campus consumption. Publish validated, aggregated findings with the survey method.",
    staff:
      "Faculty may contribute through energy research, teaching, technical projects and awareness programmes. Facilities and administrative staff may support energy monitoring, equipment maintenance, efficient procurement and building operations. Describe only verified responsibilities and operating practices.",
    students:
      "Students can participate through energy audits, renewable-energy projects, innovation challenges, awareness campaigns and research on efficient technologies. Practical projects should identify the problem, design, testing method and outcome. Avoid presenting a prototype as an operational campus installation.",
    courses:
      "Relevant curriculum themes may appear in electrical and mechanical engineering, physics, computer science, environmental science and management. Map courses to approved syllabus topics such as renewable technologies, power systems, energy efficiency, storage and sustainable design.",
    initiatives:
      "Potential initiatives include renewable-energy installations, energy audits, efficient lighting, equipment management, building controls and energy-awareness programmes. Each entry should identify whether it is proposed, installed, operational or completed, and provide capacity or performance data only when verified.",
    activities:
      "Relevant events may include energy-conservation workshops, renewable-energy demonstrations, expert talks, student projects and observances such as energy-awareness days. Include dates and organisers, and link to reports or presentations where available.",
    impact:
      "Useful indicators include electricity consumption, renewable-energy generation, energy intensity, equipment efficiency and measured savings over a defined period. Provide units, baseline, monitoring boundary and source. Do not infer installed solar capacity or energy savings from third-party mentions or general sustainability activities.",
    policy:
      "Relevant documentation may include energy-conservation guidelines, procurement standards, building-operation procedures, renewable-energy plans and equipment-use rules. Include current approved documents and distinguish policy commitments from measured performance.",
  },
  8: {
    overview:
      "Decent Work and Economic Growth promotes productive employment, fair working conditions, entrepreneurship and sustainable economic development. In a university setting, it connects education with employability, workplace rights, skills development, innovation, career preparation and responsible employment practices.",
    research:
      "Research may address labour markets, entrepreneurship, productivity, workplace safety, decent work, inclusive growth, skills gaps and small-business development. Studies can draw on surveys, industry data, case studies and policy analysis. Include only identifiable projects and publications with their authors, dates and outputs.",
    survey:
      "A literacy survey can assess understanding of decent work, employee rights, workplace safety, entrepreneurship, financial capability and sustainable economic growth. Student questions may explore career readiness and knowledge of professional expectations. Report methodology and aggregated results without implying employment outcomes from awareness alone.",
    staff:
      "Faculty can contribute through industry-linked teaching, entrepreneurship mentoring, career preparation and research on work and economic development. Professional staff support recruitment, employee welfare, training, placement coordination and workplace administration. Use current HR policies and verified participation records.",
    students:
      "Students can develop employability through internships, apprenticeships, practical projects, entrepreneurship, competitions and career-development activities. Record the placement or programme type, duration, host organisation where permitted and learning objectives. Distinguish internship participation from confirmed employment.",
    courses:
      "Relevant curriculum connections may include management, commerce, economics, entrepreneurship, law, engineering and vocational or professional programmes. Map courses to specific topics such as labour rights, business creation, workplace safety, financial literacy and sustainable enterprise.",
    initiatives:
      "Relevant initiatives may include career services, industry interaction, internships, entrepreneurship support, skill development, employee welfare and fair-workplace procedures. Explain eligibility, process, responsible office and evidence. Employment and placement statistics should use a stated cohort and verified definitions.",
    activities:
      "Events may include placement preparation, industry talks, skill workshops, entrepreneurship sessions, job fairs, professional development and workplace-rights awareness. Include dates, organisers and supporting event records. Report offers, placements or participant numbers only from verified records.",
    impact:
      "Potential measures include internship completion, skill assessment, graduate employment, employer feedback, employee training and workplace safety indicators. Define the cohort, time window and data source. A placement opportunity or training session is not the same as a job outcome.",
    policy:
      "Relevant documents may include recruitment rules, employee conduct and welfare policies, workplace safety procedures, anti-harassment policies, internship guidelines and entrepreneurship support frameworks. Link to current approved versions and identify the responsible office.",
  },
  9: {
    overview:
      "Industry, Innovation and Infrastructure focuses on resilient infrastructure, inclusive and sustainable industrialisation, research and innovation. The university connection includes engineering and technology education, applied research, entrepreneurship, industry collaboration, digital infrastructure and practical problem-solving.",
    research:
      "Research may cover advanced materials, digital systems, artificial intelligence, manufacturing, resilient infrastructure, clean technologies, applied science and technology transfer. Include project descriptions, investigators, funding or partner details where public, and outputs such as prototypes, publications or patents when verified.",
    survey:
      "An innovation-literacy survey can assess awareness of research, entrepreneurship, technology development, digital infrastructure and industry-academia collaboration. Questions may explore how students identify problems, develop solutions and understand responsible innovation. Publish the survey design, participant group and validated findings.",
    staff:
      "Faculty contribute through research supervision, laboratories, technical development, industry engagement and interdisciplinary collaboration. Technical and administrative staff support laboratories, computing facilities, research administration, intellectual property processes and innovation events. Identify the actual contribution and evidence.",
    students:
      "Students can participate through hackathons, design challenges, prototypes, research projects, incubation activities, technical clubs and industry problem statements. Describe the challenge, team, solution, development stage and any public demonstration. Do not claim commercial deployment or startup creation without supporting evidence.",
    courses:
      "Relevant courses may span engineering, computer science, information technology, sciences, design, management and entrepreneurship. Map syllabus content to infrastructure, innovation methods, emerging technologies, research skills and sustainable industrial practices. Cite approved course documents and learning outcomes.",
    initiatives:
      "Initiatives may include innovation challenges, research centres, incubation support, laboratories, industry projects, technology transfer and entrepreneurship programmes. State the facility or programme's status and scope, and distinguish planned infrastructure from operational facilities.",
    activities:
      "Activities may include hackathons, innovation competitions, AI and technology workshops, science events, conferences, expert sessions and industry interactions. Include the event date, theme, organisers, participating groups and verifiable outputs such as projects or proceedings.",
    impact:
      "Potential indicators include research outputs, patents filed or granted, prototypes developed, industry-funded projects, student innovations and documented technology transfers. Define each metric and its reporting period. Participation in a hackathon alone does not establish a patent, startup or commercial outcome.",
    policy:
      "Relevant documents may include research and innovation policies, intellectual property rules, laboratory safety procedures, incubation guidelines, data protection standards and industry collaboration procedures. List current approved documents and their scope.",
  },
  10: {
    overview:
      "Reduced Inequalities aims to reduce inequality within and among countries by promoting inclusion, equal opportunity and social, economic and political participation. In higher education, this includes access, affordability, accessibility, non-discrimination, student support and an environment where diverse learners can participate.",
    research:
      "Research may examine social mobility, disability inclusion, access to education, regional disparities, digital divides, discrimination, migration and inclusive public policy. Projects should explain the population and methods studied while protecting personal data. Cite publications and documented research outputs.",
    survey:
      "An inclusion-literacy survey can explore awareness of discrimination, accessibility, equal opportunity, social barriers and inclusive practices. Questions should be respectful, voluntary and privacy-preserving. Present only aggregated, validated findings and explain the participant group and limitations.",
    staff:
      "Faculty can contribute through inclusive teaching, accessible learning materials, mentoring and research on inequality. Staff can support accessible facilities, student services, fair procedures and appropriate accommodations. Document training and responsibilities without disclosing sensitive personal cases.",
    students:
      "Students can support inclusion through peer mentoring, accessibility projects, awareness activities, volunteering and student representation. Activities should be designed with the people affected, not merely about them. Record the project purpose, participants and evidence while respecting consent and privacy.",
    courses:
      "Relevant topics may appear in sociology, law, psychology, education, public policy, management, health and technology. Curriculum mapping can identify content on human rights, social justice, disability studies, inclusive design and inequality. Use approved syllabi and specific learning outcomes.",
    initiatives:
      "Relevant initiatives may include scholarships, accessible learning support, grievance channels, equal-opportunity measures, mentoring and community inclusion programmes. Explain the eligibility, access process, responsible office and current status. Do not disclose individual beneficiary details.",
    activities:
      "Activities may include inclusion workshops, accessibility awareness, legal-literacy sessions, community engagement, diversity events and discussions on social equity. Include the date, organiser and intended audience. Avoid claiming that a single event resolved a structural inequality.",
    impact:
      "Potential indicators include accessibility improvements, participation across groups, retention, support-service use and feedback on inclusion. Use appropriate definitions, protect identities and explain data limitations. Avoid publishing sensitive demographic data without a lawful basis and safeguards.",
    policy:
      "Relevant documents may include equal-opportunity rules, accessibility standards, anti-discrimination procedures, scholarship regulations, grievance mechanisms and reasonable-accommodation guidance. List approved documents and accessible contact routes.",
  },
  11: {
    overview:
      "Sustainable Cities and Communities seeks to make settlements inclusive, safe, resilient and sustainable. Universities connect with this goal through campus planning, heritage awareness, transport, public spaces, cleanliness, disaster preparedness, community partnerships and responsible use of local resources.",
    research:
      "Research may address urban planning, sustainable buildings, mobility, waste systems, heritage conservation, disaster resilience, public spaces and community development. Projects can combine engineering, architecture, social sciences, environment and policy. Identify the study location, method, team and documented output.",
    survey:
      "A sustainable-communities literacy survey can assess awareness of inclusive public spaces, heritage, transport, disaster readiness, cleanliness and sustainable urban development. Questions may connect global concepts to local community experience. Publish the method and aggregated findings, noting the limits of a campus-based sample.",
    staff:
      "Faculty can contribute through research, teaching, heritage and community engagement, urban studies and environmental planning. Operational staff support campus accessibility, maintenance, safety, transport and public-space management. Describe the documented activity or responsibility and its scope.",
    students:
      "Students can participate through heritage documentation, cleanliness drives, community surveys, design projects, public-awareness events and local volunteering. Projects should identify the community issue and the student's role. Use evidence such as reports, maps, photographs or project outputs.",
    courses:
      "Relevant curriculum links may include architecture, civil engineering, geography, environmental science, planning, design, social sciences and disaster management. Map specific units on sustainable settlements, transport, heritage, infrastructure, resilience and public spaces.",
    initiatives:
      "Initiatives may relate to green-campus planning, accessibility, cleanliness, heritage awareness, safe mobility, waste management and community partnerships. Describe the location, responsible unit, implementation status and evidence. Avoid presenting a general campus improvement as a city-wide impact.",
    activities:
      "Activities may include heritage days, tourism awareness, cultural festivals, cleanliness drives, environmental campaigns and disaster-preparedness sessions. Record dates, organisers and supporting material. Explain the connection to sustainable communities rather than relying on an event title alone.",
    impact:
      "Possible indicators include accessibility improvements, waste diversion, participation in community activities, safety training, heritage engagement and campus resource use. Provide the measurement boundary and period. Separate campus-level outputs from outcomes for the wider community.",
    policy:
      "Relevant documentation may include campus master plans, accessibility procedures, transport and parking rules, waste management plans, emergency response procedures and heritage or community engagement guidelines. Include approved versions and scope.",
  },
  12: {
    overview:
      "Responsible Consumption and Production promotes efficient use of resources, reduced waste and more sustainable patterns of production and consumption. A university can examine purchasing, food services, paper and plastic use, waste segregation, reuse, repair, recycling and awareness of product life cycles.",
    research:
      "Research may explore circular economy, sustainable materials, life-cycle assessment, waste treatment, resource efficiency, responsible supply chains and consumer behaviour. Projects should identify the material or system studied, method, boundary and findings. Link to verified reports or publications.",
    survey:
      "A responsible-consumption literacy survey can examine knowledge of waste segregation, reuse, recycling, food waste, sustainable purchasing and product life cycles. It may also ask about everyday consumption choices. Publish the survey period, participant group, response count and analysis method with any results.",
    staff:
      "Faculty can contribute through research and teaching on circular economy, materials, procurement and waste. Operational staff influence purchasing, inventory, catering, printing, maintenance, cleaning and waste handling. Describe actual procedures and responsibilities supported by institutional records.",
    students:
      "Students can engage through waste audits, repair and reuse projects, sustainable design, awareness campaigns, responsible purchasing and food-waste studies. Student projects should state what was measured or produced and how the work was evaluated. Avoid estimating waste reduction without weighing or tracking records.",
    courses:
      "Relevant curriculum links may appear in environmental science, engineering, design, agriculture, business, supply-chain management and hospitality-related subjects. Map specific syllabus units to resource efficiency, circular design, waste management, sustainable procurement and consumer behaviour.",
    initiatives:
      "Relevant initiatives may include waste segregation, recycling, reuse, paper reduction, responsible procurement, food-waste monitoring and sustainable campus operations. Explain the material stream, process, responsible unit and implementation status. Distinguish a collection drive from a measured reduction in waste.",
    activities:
      "Activities may include recycling workshops, clean-up drives, e-waste awareness, sustainable-consumption campaigns, food-waste sessions and circular-economy discussions. Record dates, organisers and outputs. Quantities collected or diverted should be supported by weighing records or authorised vendor receipts.",
    impact:
      "Useful measures include total waste generated, waste by category, reuse and recycling quantities, paper consumption, food waste and procurement criteria. Define the campus boundary, units, baseline and reporting period. Do not report a percentage reduction without comparable measurements.",
    policy:
      "Relevant documents may include procurement standards, waste segregation procedures, e-waste handling rules, paper-use guidance, food-service procedures and environmental management policies. Publish approved documents and identify the responsible office.",
  },
  13: {
    overview:
      "Climate Action calls for urgent measures to address climate change and its impacts. University engagement can include climate education, emissions awareness, energy and transport choices, adaptation planning, environmental research and activities that build understanding of climate risks.",
    research:
      "Research may examine climate trends, emissions, adaptation, resilience, renewable energy, land use, water stress, agriculture and climate communication. Include the data source, geographic scope, method, period and research output. Distinguish climate research from general environmental activity.",
    survey:
      "A climate-literacy survey can assess understanding of climate science, causes and impacts, mitigation, adaptation and personal or institutional responses. Questions should distinguish awareness from behaviour and knowledge. Publish the instrument, participant group, response count and analysis limitations.",
    staff:
      "Faculty can contribute through climate-related research, curriculum, public lectures and interdisciplinary projects. Staff involved in facilities and administration may support energy, transport, waste and resilience planning. Identify actual roles and the records that substantiate them.",
    students:
      "Students can engage through climate clubs, research, awareness campaigns, energy or waste audits, plantation activities and adaptation projects. Describe the issue addressed and the student's contribution. Tree-planting or awareness activities should not be converted into carbon claims without survival and carbon-accounting evidence.",
    courses:
      "Relevant curriculum links may include environmental science, engineering, agriculture, geography, economics, public policy and data science. Map approved course units to climate science, mitigation, adaptation, resilience, energy systems and climate policy.",
    initiatives:
      "Relevant initiatives may include climate education, emissions measurement, energy efficiency, renewable energy, water conservation, green transport and campus resilience planning. State whether an initiative is proposed, ongoing or completed. Emissions and savings claims require a defined inventory and calculation method.",
    activities:
      "Activities may include World Environment Day programmes, climate seminars, plantation drives, environmental workshops, NSS sessions and sustainability campaigns. Include event dates and evidence. Explain the climate connection and avoid classifying every environmental event as a direct climate outcome.",
    impact:
      "Potential indicators include greenhouse-gas emissions, energy use, renewable generation, transport patterns, climate-risk assessments and adaptation measures. Provide boundaries, units, baseline year and calculation method. A plantation count alone cannot establish carbon sequestration or climate resilience.",
    policy:
      "Relevant documents may include climate or environment policies, energy plans, transport procedures, disaster preparedness plans, waste policies and campus resilience guidance. List current approved documents and distinguish formal commitments from measured progress.",
  },
  14: {
    overview:
      "Life Below Water focuses on conserving and sustainably using oceans, seas and marine resources. Although a university campus may be inland, the goal remains relevant through water pollution prevention, aquatic ecosystem research, responsible consumption, awareness of freshwater-to-marine connections and collaboration with specialist organisations.",
    research:
      "Research may examine aquatic ecology, freshwater quality, pollution pathways, biodiversity, plastics, fisheries, hydrology and conservation technologies. Inland studies can be relevant when they investigate rivers, lakes or pollution pathways that affect downstream ecosystems. Identify the ecosystem, method and evidence for each project.",
    survey:
      "An aquatic-literacy survey can assess awareness of water pollution, plastic leakage, aquatic biodiversity, sustainable fisheries and the connection between inland waste and marine ecosystems. Explain why the topic is relevant to the participant group. Publish only validated, aggregated findings.",
    staff:
      "Faculty may contribute through environmental research, laboratory analysis, teaching and conservation partnerships. Operational staff can support responsible disposal of chemicals, plastics and other waste that could enter water systems. Describe actual procedures and documented roles.",
    students:
      "Students can participate through aquatic biodiversity projects, water-quality learning, plastic-reduction campaigns, river or lake awareness and research on pollution prevention. Activities should be connected to a named ecosystem or clearly defined issue. Record the partner, location, date and evidence.",
    courses:
      "Relevant curriculum themes may appear in environmental science, biology, chemistry, biotechnology, agriculture, geography and civil engineering. Map courses to aquatic ecology, water chemistry, pollution, biodiversity and conservation using approved syllabus content.",
    initiatives:
      "Relevant initiatives may include water-pollution awareness, plastic reduction, aquatic ecosystem research, responsible chemical disposal and partnerships with conservation organisations. For an inland institution, explain the freshwater or waste pathway linking the work to aquatic ecosystems. Do not imply direct marine conservation activity without evidence.",
    activities:
      "Activities may include World Water Day or World Oceans Day learning sessions, plastic-pollution workshops, aquatic biodiversity talks and water-quality demonstrations. Include the date, organiser, speaker and supporting material. Clearly label awareness activities as such.",
    impact:
      "Possible indicators include water-quality parameters, plastic waste collected, pollution-prevention measures, aquatic species observations and documented conservation outputs. State the sampling site, method, units and period. Do not claim improved marine health from a campus awareness event.",
    policy:
      "Relevant documents may include laboratory chemical-disposal rules, plastic-use guidance, waste management procedures, water-quality protocols and environmental research ethics guidance. List approved documents and explain their connection to preventing aquatic pollution.",
  },
  15: {
    overview:
      "Life on Land seeks to protect terrestrial ecosystems, manage forests sustainably, combat land degradation and halt biodiversity loss. University engagement can include biodiversity education, tree and habitat conservation, native planting, ecological research, soil protection and responsible management of green spaces.",
    research:
      "Research may cover biodiversity, forestry, ecology, soil health, land restoration, pollinators, invasive species, agriculture and habitat management. Projects should identify the site, species or ecosystem, research method and monitoring period. Link to verified publications, surveys or field reports.",
    survey:
      "A land-and-biodiversity literacy survey can assess awareness of ecosystems, native species, habitat loss, soil health, forests and conservation practices. Questions may explore understanding of local biodiversity and responsible interaction with nature. Publish methodology and aggregated results.",
    staff:
      "Faculty can contribute through ecological research, field teaching, biodiversity monitoring and environmental education. Grounds and facilities staff may support tree care, nursery management, landscaping and green-space maintenance. Describe species, locations and activities only when documented.",
    students:
      "Students can participate through plantation activities, biodiversity surveys, nursery visits, apiculture learning, nature clubs, habitat awareness and field projects. Record species or site information where verified, along with dates and student roles. Tree counts should be distinguished from survival rates.",
    courses:
      "Relevant curriculum connections may include agriculture, forestry where offered, biology, environmental science, horticulture, biotechnology, geography and soil science. Map approved syllabus topics to ecosystems, biodiversity, conservation, land restoration and sustainable agriculture.",
    initiatives:
      "Relevant initiatives may include native planting, nursery development, biodiversity documentation, habitat restoration, soil conservation and pollinator awareness. State the site, species, implementation date and maintenance plan. Avoid claiming ecological restoration without evidence of follow-up and survival.",
    activities:
      "Activities may include plantation drives, Earth Day programmes, nursery visits, apiculture workshops, biodiversity walks and environmental-awareness sessions. Include dates, organisers and supporting reports. Where planting is reported, identify the species and whether survival monitoring is available.",
    impact:
      "Useful indicators include tree survival, native species recorded, habitat area managed, pollinator observations, soil indicators and restoration progress. State the monitoring method and period. A planting event is an output; biodiversity improvement requires ecological evidence.",
    policy:
      "Relevant documents may include biodiversity plans, green-campus guidelines, tree-management procedures, landscaping standards, pesticide-use rules and environmental research protocols. List approved documents and identify the sites or operations they govern.",
  },
  16: {
    overview:
      "Peace, Justice and Strong Institutions promotes peaceful and inclusive societies, access to justice and accountable institutions. A university can contribute through civic education, legal literacy, ethical governance, safety awareness, transparency, student participation and respect for rights and responsibilities.",
    research:
      "Research may examine constitutional values, access to justice, human rights, governance, public administration, conflict resolution, cyber safety and institutional accountability. Include the research question, method, authors and output. Protect confidential information and avoid presenting legal commentary as official institutional policy.",
    survey:
      "A civic-literacy survey can assess awareness of constitutional values, legal rights, justice systems, safety, responsible citizenship and institutional processes. Questions should be neutral and should not collect unnecessary sensitive information. Publish methodology and aggregated results only after review.",
    staff:
      "Faculty can contribute through legal education, ethics, civic engagement, research and awareness sessions. Staff support transparent procedures, grievance handling, safety, records management and institutional compliance. Describe approved roles and processes without revealing confidential cases.",
    students:
      "Students can participate through legal-aid awareness, voter education, debates, youth-parliament activities, road and fire safety sessions, anti-drug awareness and community service. Explain the educational purpose and actual activity. Avoid implying legal representation or formal enforcement powers where these were not provided.",
    courses:
      "Relevant curriculum links may include law, political science, public administration, sociology, psychology, cyber security and ethics. Map approved courses to constitutional principles, legal systems, human rights, governance, peacebuilding and responsible digital citizenship.",
    initiatives:
      "Relevant initiatives may include grievance mechanisms, legal-literacy outreach, voter awareness, safety programmes, ethics education and student representation. Describe the mechanism, access route, responsible office and official documentation. Distinguish awareness activities from formal justice or enforcement services.",
    activities:
      "Activities may include Constitution Day, National Voters Day, peace education, road and fire safety, anti-drug campaigns, legal-awareness sessions and expert talks. Include dates, organisers and supporting evidence. State the topic and intended audience accurately.",
    impact:
      "Potential indicators include participation in civic education, legal-literacy reach, safety training, use of grievance channels and documented improvements in institutional procedures. Use clear definitions and protect privacy. Event attendance does not by itself demonstrate stronger justice or institutional trust.",
    policy:
      "Relevant documents may include governance statutes, grievance procedures, anti-harassment rules, ethics codes, safety protocols, whistleblowing or reporting procedures and student representation rules. Publish only approved current documents with the appropriate contact information.",
  },
  17: {
    overview:
      "Partnerships for the Goals recognises that sustainable development depends on cooperation, shared knowledge, resources and coordinated action. Universities can contribute through academic networks, public and private partnerships, community collaboration, international engagement, joint research and knowledge exchange.",
    research:
      "Research may examine partnership models, development finance, technology transfer, international cooperation, data sharing and cross-sector solutions. Collaborative outputs should identify participating institutions, roles, project period, funding or support where public, and resulting publications or deliverables.",
    survey:
      "A partnership-literacy survey can assess awareness of collaboration, stakeholder engagement, global citizenship, knowledge sharing and the role of partnerships in achieving the SDGs. Questions may explore student and staff experience with collaborative projects. Publish the method, participant group and validated results.",
    staff:
      "Faculty can contribute through joint research, academic networks, visiting lectures, co-authored publications and collaborative teaching. Administrative staff may support agreements, mobility, events and partnership coordination. Distinguish a formal agreement from informal contact or one-time participation.",
    students:
      "Students can engage through exchange opportunities, joint competitions, collaborative projects, community partnerships, conferences and international learning activities. Record the partner, programme, student role and period. Do not describe an event sponsor or guest speaker as a strategic partner unless the relationship supports that description.",
    courses:
      "Relevant curriculum themes may include international relations, development studies, management, public policy, communication, technology and interdisciplinary sustainability education. Courses can develop collaboration, project management, global citizenship and cross-cultural skills. Map approved syllabus content and learning outcomes.",
    initiatives:
      "Relevant initiatives may include memoranda of understanding, joint research, industry partnerships, government engagement, community programmes, academic networks and shared training. For each relationship, state its purpose, status, duration and documented activities. A signed agreement should not be presented as an active collaboration unless implementation is evidenced.",
    activities:
      "Activities may include partnership meetings, joint conferences, expert exchanges, collaborative workshops, industry interactions and community programmes. Record the participating organisations, date, purpose and output. Include links to official announcements or event reports where available.",
    impact:
      "Potential indicators include active collaborations, joint publications, co-developed programmes, shared training, mobility participation and completed collaborative outputs. Define what counts as active and report the period. Count implemented activity separately from agreements signed.",
    policy:
      "Relevant documents may include partnership approval procedures, international collaboration guidelines, research collaboration rules, intellectual property arrangements, data-sharing requirements and conflict-of-interest procedures. List current approved documents and the office responsible for agreements.",
  },
};

export const SDG_2_GALLERY_IMAGES: string[] = [
  "/uploads/all/3100/1.jpeg",
  "/uploads/all/3101/2.jpeg",
  "/uploads/all/3102/3.jpeg",
  "/uploads/all/3103/4.jpeg",
  "/uploads/all/3104/5.jpeg",
];

export const NEXHACK_GALLERY_IMAGES: Array<{ url: string; alt: string }> = [
  {
    url: "/uploads/all/3052/RED03470.JPG",
    alt: "NexHack 1.0 hackathon at Geeta University",
  },
  {
    url: "/uploads/all/3050/RED03336.JPG",
    alt: "Participants at NexHack 1.0",
  },
  {
    url: "/uploads/all/3051/RED03436.JPG",
    alt: "NexHack 1.0 event activities",
  },
];

export const SDG_TOPICS: Record<string, Record<string, SdgTopic>> = {
  "zero-hunger": {
    "campus-food-waste": {
      title: "Campus Food Waste",
      icon: "♻",
      description:
        "Responsible food consumption and effective food waste management are important components of a sustainable campus environment. This section focuses on understanding food waste generated through university food services and dining facilities.",
      highlight_title: "Food Waste Monitoring and Management",
      highlight:
        "Explore food waste measurement, campus dining practices, food resource management and opportunities to promote responsible consumption.",
      reports: [
        {
          title: "Geeta University Campus Food Waste",
          url: "https://geetauniversity.edu.in/uploads/all/3078/Geeta_University_Campus_Food_Waste.docx",
        },
        {
          title: "SOP for Food Waste Management in University Mess",
          url: "/uploads/all/3117/SOP_Food_Waste_Mess_GU_Format.pdf",
        },
      ],
    },
    "student-hunger": {
      title: "Student Hunger",
      icon: "♧",
      description:
        "Access to sufficient, nutritious and affordable food is essential for student well-being and academic success.",
      highlight_title: "Food Security and Student Well-Being",
      highlight:
        "Explore student food security, hunger prevention, sustainable food choices and access to healthy meals.",
      subsections: [
        "student-food-security",
        "hunger-prevention-support",
        "sustainable-campus-food",
        "healthy-affordable-food",
        "staff-food-security",
      ],
    },
    "student-food-security": {
      title: "Student Food Security",
      icon: "🍽️",
      description:
        "University initiatives and provisions supporting students’ access to sufficient and nutritious food.",
      highlight_title: "Student Food Security",
      highlight:
        "Campus food security and student access to essential food resources.",
    },
    "hunger-prevention-support": {
      title: "Hunger Prevention & Support",
      icon: "🤝",
      description:
        "Support systems and interventions addressing food insecurity among students.",
      highlight_title: "Student Support Initiatives",
      highlight:
        "Food assistance, food banks, pantries and other student support measures.",
    },
    "sustainable-campus-food": {
      title: "Sustainable Campus Food",
      icon: "🌱",
      description:
        "Sustainable food options and responsible food practices across campus dining facilities.",
      highlight_title: "Sustainable Food Choices",
      highlight:
        "Vegetarian, vegan and other sustainable food options across campus food outlets.",
    },
    "healthy-affordable-food": {
      title: "Healthy & Affordable Food",
      icon: "🥗",
      description:
        "Access to nutritious, healthy and affordable food choices across the university campus.",
      highlight_title: "Healthy Campus Dining",
      highlight:
        "Healthy and affordable food options available through campus food facilities.",
    },
    "staff-food-security": {
      title: "Staff Food Security",
      icon: "👥",
      description:
        "Institutional support and interventions addressing food security among university staff.",
      highlight_title: "Staff Support Initiatives",
      highlight:
        "Food assistance and support measures for university employees.",
    },
    "national-hunger": {
      title: "National Hunger",
      icon: "🌾",
      description:
        "Addressing national hunger requires collaboration between universities, farmers, food producers and communities. Knowledge sharing, sustainable agriculture and local food systems contribute to food security.",
      highlight_title: "Supporting Sustainable Agriculture and Food Security",
      highlight:
        "Explore agricultural knowledge sharing, farmer engagement, access to university resources and sustainable procurement practices.",
      reports: [
        {
          title: "Hands-on Workshop Event Performa",
          url: "/uploads/all/3080/Hands-on-workshop-event-perfoma.pdf",
        },
      ],
      subsections: [
        "agricultural-knowledge-sharing",
        "farmer-knowledge-exchange",
        "access-to-university-facilities",
        "local-sustainable-procurement",
      ],
    },
    "agricultural-knowledge-sharing": {
      title: "Agricultural Knowledge & Technology",
      icon: "🌱",
      description:
        "Access to knowledge, skills and technology relating to food security and sustainable agriculture for local farmers and food producers.",
      highlight_title: "Agricultural Knowledge and Technology",
      highlight:
        "Explore knowledge-sharing and technology-related support for local farmers and food producers.",
    },
    "farmer-knowledge-exchange": {
      title: "Farmer Events & Knowledge Exchange",
      icon: "🤝",
      description:
        "Educational events and engagement opportunities connecting local farmers and food producers with universities to exchange agricultural knowledge.",
      highlight_title: "Farmer Engagement and Knowledge Transfer",
      highlight:
        "Explore events, workshops and knowledge-exchange activities involving local farmers and food producers.",
    },
    "access-to-university-facilities": {
      title: "Access to University Facilities",
      icon: "🔬",
      description:
        "Access to university facilities, including laboratories, technology and plant resources, to support local farmers and food producers in improving sustainable farming practices.",
      highlight_title: "University Resources for Sustainable Agriculture",
      highlight:
        "Explore access to institutional facilities, technical resources and agricultural knowledge.",
    },
    "local-sustainable-procurement": {
      title: "Local & Sustainable Procurement",
      icon: "🌾",
      description:
        "Institutional purchasing practices that prioritise products from local producers and sustainable sources.",
      highlight_title: "Supporting Local Food Producers",
      highlight:
        "Explore local sourcing, sustainable procurement and institutional support for responsible food supply chains.",
    },
  },
  "good-health-and-well-being": {
    "health-collaborations": {
      title: "Collaborations & Health Services",
      icon: "✚",
      description:
        "Geeta University supports health and well-being through collaborations with local, national and international healthcare institutions, hospitals, research organisations and health agencies.",
      highlight_title: "Healthcare Partnerships and Institutional Collaborations",
      highlight:
        "Explore healthcare partnerships, community health initiatives, outreach programmes, student and staff well-being support and institutional health services.",
      subsections: [
        "health-institutional-partnerships",
        "community-health-outreach",
        "community-sports-facilities",
        "sexual-reproductive-health",
        "student-mental-health",
        "smoke-free-campus",
        "staff-mental-health",
      ],
    },
    "health-institutional-partnerships": {
      title: "Healthcare Partnerships",
      icon: "🤝",
      description:
        "Geeta University recognises collaboration with hospitals, healthcare institutions, research organisations and health agencies as an important part of promoting good health and well-being. These partnerships connect academic learning with healthcare practices, professional expertise and research developments. The university has documented collaborations through Memoranda of Understanding (MoUs) with organisations including Park Hospital; the University of Patanjali and Patanjali Research Foundation; Trueworth Worldwide Health Care Pvt. Ltd.; OSD Formulations Pvt. Ltd.; AryaKul College of Pharmacy & Research; the Indian Association for Parenteral and Enteral Nutrition; and Vita International Health Agency. Such collaborations provide opportunities for knowledge exchange, professional interaction and academic engagement across the healthcare sector.",
      highlight_title: "Institutional Healthcare Collaborations",
      highlight:
        "Geeta University maintains documented healthcare collaborations with hospitals, pharmacy institutions, research organisations and specialised health agencies. These partnerships support healthcare education, research engagement, professional interaction and knowledge sharing.",
      reports: [
        {
          title: "Collaborations with Health Institutions Policy & SOP",
          url: "/uploads/all/3083/Collaborations_with_Health_Institutions_Policy_SOP_Format.pdf",
        },
      ],
    },
    "community-health-outreach": {
      title: "Community Health Outreach",
      icon: "❤️",
      description:
        "Community health outreach plays an important role in improving health awareness and promoting well-being beyond the university campus. Geeta University recognises the importance of sharing health-related knowledge with local communities through awareness, education and engagement. Community health initiatives can address areas such as nutrition, personal hygiene, preventive healthcare, family planning, physical activity, healthy ageing and general lifestyle awareness. These activities help individuals understand health-related concerns, adopt informed practices and recognise the importance of preventive care. Educational institutions can contribute to healthier communities by connecting academic knowledge with local needs and encouraging responsible health awareness.",
      highlight_title: "Community Health Engagement",
      highlight:
        "Community health outreach focuses on nutrition, hygiene, preventive healthcare, family health, physical activity and healthy lifestyles. The institutional framework highlights the importance of health education and community well-being.",
      reports: [
        {
          title: "Health Outreach and Community Health Services Policy & SOP",
          url: "/uploads/all/3085/Health_Outreach_and_Community_Health_Services_Policy_SOP_Format.pdf",
        },
      ],
    },
    "community-sports-facilities": {
      title: "Community Sports Facilities",
      icon: "⚽",
      description:
        "Access to sports and recreational facilities encourages physical activity, fitness and healthier lifestyles. Geeta University recognises the importance of sports infrastructure in promoting physical well-being and community participation. Access to recreational facilities can create opportunities for children, young adults and other community members to participate in exercise, sports and organised physical activities. Beyond physical fitness, sports also encourage teamwork, cooperation, social interaction and a sense of community. A structured approach to sharing institutional sports facilities helps establish clear arrangements for access and responsible use of university resources. The university’s documented policy provides a framework for access to and sharing of sports facilities.",
      highlight_title: "Sports and Physical Well-Being",
      highlight:
        "University sports and recreational facilities can support physical activity, exercise, social interaction and healthier lifestyles. The institutional policy documents the framework for access to and sharing of sports infrastructure.",
      reports: [
        {
          title: "Access to and Sharing of Sports Facilities Policy & SOP",
          url: "/uploads/all/3082/Access_to_and_Sharing_of_Sports_Facilities_Policy_SOP_Format.pdf",
        },
      ],
    },
    "sexual-reproductive-health": {
      title: "Sexual & Reproductive Health",
      icon: "🌸",
      description:
        "Sexual and reproductive health is an important component of individual health, personal well-being and informed decision-making. Geeta University recognises the importance of providing access to reliable health information and appropriate educational resources in this area. Awareness can help individuals understand reproductive health, personal hygiene, preventive healthcare and responsible health practices. Educational initiatives should be approached with sensitivity, respect for individual privacy and consideration of different health needs. Access to appropriate information and services also encourages informed decisions and helps reduce misconceptions. The university’s Free Sexual and Reproductive Health Services Policy and Standard Operating Procedure provide the institutional framework for this area.",
      highlight_title: "Sexual and Reproductive Health Education",
      highlight:
        "This focus area highlights awareness, preventive healthcare, personal well-being and access to relevant sexual and reproductive health information and services. Privacy, sensitivity and informed decision-making remain important considerations.",
      reports: [
        {
          title: "Free Sexual and Reproductive Health Services Policy & SOP",
          url: "/uploads/all/3084/Free_Sexual_and_Reproductive_Health_Services_Policy_SOP_Format.pdf",
        },
      ],
    },
    "student-mental-health": {
      title: "Student Mental Health Support",
      icon: "🧠",
      description:
        "Mental health is an essential part of student well-being and personal development. University life involves academic responsibilities, social adjustment, career decisions and personal challenges that may influence emotional and psychological health. Geeta University recognises the importance of mental health awareness and a supportive campus environment. Promoting awareness helps students understand common emotional challenges, recognise stress and develop a healthy balance between academic and personal responsibilities. A supportive environment should encourage empathy, respectful communication and access to appropriate guidance. The university’s Student Mental Health and Well-being Policy and Standard Operating Procedure provide a documented framework for promoting student mental health and well-being.",
      highlight_title: "Student Mental Well-Being",
      highlight:
        "Student mental health support focuses on awareness, emotional well-being, stress management and access to appropriate guidance. The institutional policy and SOP provide the documented framework for supporting students’ psychological well-being.",
      reports: [
        {
          title: "Student Mental Health & Well-being Policy & SOP",
          url: "/uploads/all/3089/Student_Mental_Health_Well-being_Policy_SOP_Format.pdf",
        },
      ],
    },
    "smoke-free-campus": {
      title: "Smoke-Free Campus",
      icon: "🚭",
      description:
        "Maintaining a smoke-free campus contributes to a healthier environment for students, employees, visitors and other members of the university community. Exposure to tobacco smoke can affect both individuals who smoke and those around them. Geeta University recognises the importance of reducing such exposure through institutional awareness and responsible campus practices. A smoke-free environment encourages respect for shared spaces and highlights the importance of protecting the health of others. Awareness of tobacco-related health risks also supports preventive health practices and informed personal choices. The university’s Smoke-Free Campus Policy and Standard Operating Procedure provide the documented framework for maintaining a healthier campus environment.",
      highlight_title: "Smoke-Free Campus Environment",
      highlight:
        "A smoke-free campus promotes health awareness, reduces exposure to tobacco smoke and supports healthier shared spaces. The university’s policy and SOP document its institutional approach to maintaining a smoke-free environment.",
      reports: [
        {
          title: "Smoke-Free Campus Policy & SOP",
          url: "/uploads/all/3087/Smoke-Free_Campus_Policy_SOP_Format.pdf",
        },
      ],
    },
    "staff-mental-health": {
      title: "Staff Mental Health Support",
      icon: "👥",
      description:
        "Employee mental health and well-being are important aspects of a healthy and supportive workplace. At Geeta University, faculty members, administrative personnel and other employees contribute to the academic and operational functioning of the institution. Workplace well-being can be influenced by professional responsibilities, workload, communication, workplace relationships and work-life balance. Recognising these factors helps promote a considerate and supportive institutional environment. Mental health awareness, respectful communication and sensitivity towards individual circumstances can help reduce stigma and encourage a better understanding of employee well-being. The university’s Staff Mental Health and Well-being Policy and Standard Operating Procedure provide the institutional reference for this area.",
      highlight_title: "Employee Mental Well-Being",
      highlight:
        "Staff mental health support highlights workplace well-being, mental health awareness, respectful communication and a supportive institutional environment. The university’s Staff Mental Health and Well-being Policy and SOP provide the documented framework for employee well-being.",
      reports: [
        {
          title: "Staff Mental Health & Well-being Policy & SOP",
          url: "/uploads/all/3088/Staff_Mental_Health_Well-being_Policy_SOP_Format.pdf",
        },
      ],
    },
  },
  "quality-education": {
    "teaching-qualifications": {
      title: "Teaching Qualifications",
      icon: "🎓",
      description:
        "Qualified educators contribute to the quality of teaching and learning.",
      highlight_title: "Teacher Education and Qualification",
      highlight:
        "Explore academic pathways, teaching qualifications and professional development opportunities.",
    },
    "lifelong-learning": {
      title: "Lifelong Learning Measures",
      icon: "📚",
      description:
        "Lifelong learning enables individuals to continuously develop knowledge and skills throughout their lives.",
      highlight_title: "Accessible and Continuous Learning",
      highlight:
        "Explore online educational resources, open learning opportunities, public educational events, school outreach programmes and institutional commitments supporting inclusive education.",
      subsections: [
        "public-events-educational-outreach",
        "educational-access-policies-commitments",
      ],
    },
    "first-generation-students": {
      title: "First-Generation Students",
      icon: "🎓",
      description:
        "Supporting first-generation learners helps promote educational access, inclusion and equal opportunities.",
      highlight_title: "Inclusive Education and Student Support",
      highlight:
        "Explore academic mentoring, guidance programmes and learning support.",
    },
    "public-events-educational-outreach": {
      title: "Public Events & Educational Outreach",
      icon: "📢",
      description:
        "Geeta University promotes access to education through public lectures, educational events, school outreach programmes and community learning initiatives.",
      highlight_title: "Extending Education Beyond the Campus",
      highlight:
        "Explore public lectures, open educational events, school engagement programmes and community outreach activities.",
      subsections: ["nexhack", "vyakhyan"],
    },
    nexhack: {
      title: "NexHack",
      icon: "💻",
      description:
        "NexHack is a national-level hackathon organised by Geeta Technical Hub and the School of Computer Science and Engineering, powered by CodeForge Society.",
      highlight_title: "NexHack 1.0: Hack the Next Dimension",
      highlight:
        "Inspired by Minecraft, NexHack 1.0 was a national-level 24-hour hackathon held in 2025. It brought together 160+ teams from 23+ states for coding, prototyping and creative problem-solving.",
    },
    vyakhyan: {
      title: "Vyakhyan",
      icon: "🎤",
      description:
        "Explore Geeta University's Vyakhyan educational events and academic outreach initiatives.",
      highlight_title: "Vyakhyan",
      highlight:
        "Discover educational sessions, lectures and knowledge-sharing activities.",
    },
    "educational-access-policies-commitments": {
      title: "Educational Access Policies & Commitments",
      icon: "📜",
      description:
        "Geeta University supports equitable access to educational opportunities through institutional policies, academic guidelines and student-support measures.",
      highlight_title: "Commitment to Inclusive Education",
      highlight:
        "Explore approved policies, equal-access provisions, lifelong learning opportunities and institutional commitments supporting inclusive education and continuous skill development.",
      reports: [
        {
          title: "Lifelong Learning Policy",
          url: "/uploads/all/3081/2026_Lifelong_Learning_Policy.pdf",
        },
      ],
    },
  },
  "decent-work-and-economic-growth": {
    "employment-practices": {
      title: "Employment Practices",
      icon: "💼",
      description:
        "Fair employment practices, workplace equality, employee welfare and labour rights contribute to an inclusive and supportive working environment.",
      highlight_title: "Fair Employment and Workplace Practices",
      highlight:
        "Explore institutional employment policies, workplace equality, employee representation and labour rights.",
      subsections: [
        "living-wage-compensation",
        "trade-union-recognition",
        "workplace-equality",
        "forced-labour-prevention",
        "outsourced-worker-equivalent-rights",
        "pay-scale-equity",
        "gender-pay-equity-measurement",
        "employee-rights-appeal-process",
        "labour-rights-recognition",
      ],
    },
    "living-wage-compensation": {
      title: "Living Wage & Fair Compensation",
      icon: "💰",
      description:
        "Employee compensation and institutional practices relating to living wages and fair remuneration.",
      highlight_title: "Fair Compensation",
      highlight:
        "Explore employee wage practices and institutional compensation commitments.",
      reports: [
        {
          title: "Policy on Living Wage",
          url: "/uploads/all/3112/Policy_on_Living_Wage_GU_Format.pdf",
        },
      ],
    },
    "trade-union-recognition": {
      title: "Trade Union Recognition",
      icon: "🤝",
      description:
        "Recognition of employee unions and representation across academic, non-academic and international staff.",
      highlight_title: "Employee Representation",
      highlight:
        "Explore institutional recognition of employee unions and collective representation.",
    },
    "workplace-equality": {
      title: "Workplace Equality & Non-Discrimination",
      icon: "⚖️",
      description:
        "Workplace policies supporting equal opportunities and protection against discrimination.",
      highlight_title: "Equality at Work",
      highlight:
        "Explore institutional policies addressing workplace discrimination and equal treatment.",
      reports: [
        {
          title: "Policy on Equal Opportunity",
          url: "/uploads/all/3110/Policy_on_Equal_Opportunity_GU_Format.pdf",
        },
      ],
    },
    "forced-labour-prevention": {
      title: "Forced Labour & Human Trafficking Prevention",
      icon: "🛡️",
      description:
        "Institutional commitments and policies addressing forced labour, modern slavery, human trafficking and child labour.",
      highlight_title: "Protection of Labour Rights",
      highlight:
        "Explore policies and institutional commitments supporting ethical employment practices.",
      reports: [
        {
          title: "Policy Against Forced Labour",
          url: "/uploads/all/3109/Policy_Against_Forced_Labour_GU_Format.pdf",
        },
      ],
    },
    "pay-scale-equity": {
      title: "Pay Scale Equity",
      icon: "📊",
      description:
        "Fair and equitable pay structures and institutional commitments to measuring and addressing gender pay gaps.",
      highlight_title: "Equitable Compensation",
      highlight:
        "Explore pay scale policies, salary fairness and gender pay equity commitments.",
      reports: [
        {
          title: "Policy on Pay Equity",
          url: "/uploads/all/3114/Policy_Pay_Equity_GU_Format.pdf",
        },
      ],
    },
    "outsourced-worker-equivalent-rights": {
      title: "Equivalent Rights for Outsourced Workers",
      icon: "🤝",
      description:
        "This area concerns employment protections and working conditions for workers engaged through outsourced service providers, including fair treatment, workplace safety and protection from discrimination.",
      highlight_title: "Fair Treatment of Outsourced Workers",
      highlight:
        "Relevant evidence may include outsourcing agreements, contract conditions, vendor requirements and monitoring records demonstrating how worker rights are protected.",
      reports: [
        {
          title: "Policy on Outsourced Contract Workers",
          url: "/uploads/all/3113/Policy_Outsourced_Contract_Workers_GU_Format.pdf",
        },
      ],
    },
    "gender-pay-equity-measurement": {
      title: "Measurement of Gender Pay Equity",
      icon: "⚖️",
      description:
        "This area focuses on whether the university measures and reviews pay differences across genders, including comparisons across equivalent roles and documented follow-up where differences are identified.",
      highlight_title: "Monitoring Pay Equity",
      highlight:
        "Relevant evidence may include a documented pay-equity review process, anonymised analysis, review records and follow-up actions. No specific measurement outcome is assumed.",
      reports: [
        {
          title: "Gender Pay Gap Measurement and Monitoring Procedure",
          url: "/uploads/all/3108/Gender_Pay_Gap_Measurement_and_Monitoring_Procedure_GU-(2).pdf",
        },
      ],
    },
    "employee-rights-appeal-process": {
      title: "Employee Rights and Pay Appeal Process",
      icon: "📋",
      description:
        "This area concerns the process available to employees who wish to raise concerns or appeal decisions relating to workplace rights, employment conditions or pay.",
      highlight_title: "Employee Grievance and Appeal Mechanism",
      highlight:
        "Relevant evidence may include an employee grievance policy, appeal procedure, reporting channels, review timelines and confidential case-handling procedures.",
      reports: [
        {
          title: "Employee Grievance and Pay Appeal Procedure",
          url: "/uploads/all/3107/Employee_Grievance_and_Pay_Appeal_Procedure_GU.pdf",
        },
      ],
    },
    "labour-rights-recognition": {
      title: "Recognition of Labour Rights",
      icon: "✊",
      description:
        "This area addresses recognition of employees’ freedom of association and collective bargaining rights, including protections for women and international staff.",
      highlight_title: "Freedom of Association and Collective Bargaining",
      highlight:
        "Relevant evidence may include employment policies, staff-handbook provisions and documented procedures explaining how freedom of association and collective representation are recognised.",
      reports: [
        {
          title: "Policy on Freedom of Association",
          url: "/uploads/all/3111/Policy_on_Freedom_of_Association_GU_Format.pdf",
        },
      ],
    },
    "employee-expenditure": {
      title: "Expenditure per Employee",
      icon: "₹",
      description:
        "Institutional expenditure and workforce information reflecting investment in human resources and organisational development.",
      highlight_title: "Institutional Workforce Investment",
      highlight:
        "Explore employee numbers, academic staff strength and university expenditure.",
    },
    "student-work-placements": {
      title: "Proportion of Students Taking Work Placements",
      icon: "💻",
      description:
        "Student participation in work placements and professional experience opportunities.",
      highlight_title: "Student Work Placement Statistics",
      highlight:
        "Explore student participation in professional work placements.",
    },
    "secure-employment-contracts": {
      title: "Proportion of Employees on Secure Contracts",
      icon: "📑",
      description:
        "Employee access to secure and longer-term employment contracts.",
      highlight_title: "Secure Employment",
      highlight:
        "Explore institutional practices relating to secure employment.",
    },
  },
  "industry-innovation-and-infrastructure": {
    "university-spin-offs": {
      title: "University Spin-offs",
      icon: "🚀",
      description:
        "University spin-offs help translate academic research and innovation into practical products, services and businesses. Entrepreneurship and technology transfer strengthen the connection between research and industry.",
      highlight_title: "Research Commercialisation and Entrepreneurship",
      highlight:
        "Explore university-supported ventures, research commercialisation, entrepreneurship initiatives and innovation-driven enterprises.",
    },
    "industry-research-income": {
      title: "Research Income from Industry & Commerce",
      icon: "🔬",
      description:
        "Industry collaboration supports applied research, innovation and the development of solutions to real-world challenges. Research partnerships can connect academic expertise with commercial and industrial requirements.",
      highlight_title: "Industry-Academia Research Collaboration",
      highlight:
        "Explore industry-funded research, collaborative projects, research partnerships and academic engagement with commercial organisations.",
    },
  },
  "peace-justice-and-strong-institutions": {
    "university-governance": {
      title: "University Governance Measures",
      icon: "⚖️",
      description:
        "Transparent, inclusive and accountable university governance supports institutional integrity, participation and responsible decision-making.",
      highlight_title: "Transparent and Inclusive Governance",
      highlight:
        "Explore student and faculty representation, ethical principles, anti-corruption commitments and academic freedom.",
      subsections: [
        "governance-student-faculty-representation",
        "governance-ethical-principles",
        "academic-freedom-policy",
      ],
    },
    "governance-student-faculty-representation": {
      title: "Student & Faculty Representation",
      icon: "👥",
      description:
        "Representation of undergraduate students, postgraduate students and faculty members in the university’s highest governing body.",
      highlight_title: "Inclusive University Governance",
      highlight:
        "Explore student and faculty representation in institutional decision-making and governance structures.",
    },
    "governance-ethical-principles": {
      title: "Ethical Principles & Anti-Corruption",
      icon: "⚖️",
      description:
        "Institutional principles and commitments addressing organised crime, corruption and bribery.",
      highlight_title: "Integrity and Accountability",
      highlight:
        "Explore institutional principles, policies and commitments promoting transparency, ethical conduct, anti-corruption measures and accountability.",
      reports: [
        {
          title: "University Policy on Anti-Corruption and Anti-Bribery",
          url: "/uploads/all/3090/University_Policy_on_Anti-Corruption_and_Anti-Bribery.pdf",
        },
      ],
    },
    "academic-freedom-policy": {
      title: "Academic Freedom",
      icon: "📚",
      description:
        "Academic freedom supporting independent research, freedom to choose research areas and freedom to communicate research findings.",
      highlight_title: "Freedom in Research and Teaching",
      highlight:
        "Explore research and teaching freedom for senior and junior academics.",
    },
    "working-with-government": {
      title: "Working with Government",
      icon: "🏛️",
      description:
        "Universities can contribute to public development through government engagement, educational outreach, policy-focused research and constructive dialogue.",
      highlight_title: "Government and Institutional Engagement",
      highlight:
        "Explore government outreach, capacity-building initiatives, collaborative policy research and platforms for political dialogue.",
      subsections: [
        "government-outreach-capacity-building",
        "government-policy-research",
        "political-dialogue-platform",
      ],
    },
    "government-outreach-capacity-building": {
      title: "Government Outreach & Capacity Building",
      icon: "🎓",
      description:
        "Outreach, general education, upskilling and capacity-building initiatives for policymakers and government representatives.",
      highlight_title: "Knowledge Sharing with Government",
      highlight:
        "Explore educational outreach, evidence-based policy engagement, knowledge sharing and capacity-building initiatives involving policymakers and government representatives.",
      reports: [
        {
          title: "Policymaker and Lawmaker Outreach Policy",
          url: "/uploads/all/3086/Policymaker_and_Lawmaker_Outreach_Policy_SOP_Format.pdf",
        },
      ],
    },
    "government-policy-research": {
      title: "Policy-Focused Research",
      icon: "🔬",
      description:
        "Research initiatives undertaken in collaboration with government departments to support policy development and public administration.",
      highlight_title: "Government Research Collaboration",
      highlight:
        "Explore policy-focused research and collaborative research initiatives with government departments.",
    },
    "political-dialogue-platform": {
      title: "Political Dialogue & Safe Spaces",
      icon: "🤝",
      description:
        "Neutral platforms and safe spaces that enable political stakeholders to come together for open discussions and constructive dialogue.",
      highlight_title: "Promoting Open Dialogue",
      highlight:
        "Explore platforms and initiatives encouraging constructive discussions among political stakeholders.",
    },
    "law-civil-enforcement-graduates": {
      title: "Law & Civil Enforcement Graduates",
      icon: "⚖️",
      description:
        "Education in law and related disciplines prepares graduates for careers in legal practice, public administration and civil enforcement.",
      highlight_title: "Legal Education and Professional Development",
      highlight:
        "Explore law-related academic programmes, graduate pathways and opportunities in legal practice and civil enforcement.",
    },
  },
  "partnerships-for-the-goals": {
    "relationships-to-support-goals": {
      title: "Relationships to Support the Goals",
      icon: "🤝",
      description:
        "Strong partnerships are essential for achieving the Sustainable Development Goals. Universities contribute to this global effort by building relationships with government bodies, international institutions, industries, non-governmental organisations and civil society. These collaborations encourage policy engagement, cross-sectoral dialogue, international research, knowledge exchange, SDG data collection and community participation.",
      highlight_title: "Building Partnerships for Sustainable Development",
      highlight:
        "Explore government and policy engagement, cross-sectoral conferences, international collaborations, research partnerships, knowledge-sharing initiatives and NGO collaborations that support progress towards the Sustainable Development Goals.",
      subsections: [
        "government-policy-engagement",
        "cross-sectoral-dialogue",
        "international-sdg-data",
        "international-research-partnerships",
        "ngo-collaboration-volunteering",
      ],
    },
    "government-policy-engagement": {
      title: "Government & Policy Engagement",
      icon: "🏛",
      description:
        "Universities can contribute to sustainable development by engaging with government bodies, regional authorities and policymakers. Such engagement supports the identification of development challenges, policy discussions, implementation strategies and the monitoring of initiatives aligned with the Sustainable Development Goals.",
      highlight_title: "Government Collaboration and Policy Development",
      highlight:
        "Explore university engagement with government organisations, regional authorities and policymakers in supporting sustainable development policies, strategies and initiatives.",
      reports: [
        {
          title: "Event Report: 2nd Police Summit, July 2025",
          url: "/uploads/all/3076/Event-Report-2nd-Police-Summit-July-2025.docx",
        },
      ],
    },
    "cross-sectoral-dialogue": {
      title: "Cross-Sectoral Dialogue",
      icon: "🤝",
      description:
        "Achieving the Sustainable Development Goals requires collaboration between universities, government institutions, industries, non-governmental organisations and civil society. Cross-sectoral dialogue creates opportunities to exchange knowledge, discuss shared challenges and develop collaborative approaches to sustainable development.",
      highlight_title: "Dialogue Across Sectors",
      highlight:
        "Explore conferences, seminars, conclaves and collaborative events that bring together academic institutions, government representatives, industries, NGOs and other stakeholders.",
      reports: [
        {
          title: "3rd International Conference",
          url: "/uploads/all/3074/3rd-International-Conference.pdf",
        },
        {
          title: "3rd International Conference, 25th–26th April 2025",
          url: "/uploads/all/3075/3rd-International-Conference-25th,26th-April-2025.pdf",
        },
      ],
    },
    "international-sdg-data": {
      title: "International Collaboration on SDG Data",
      icon: "🌐",
      description:
        "International cooperation in collecting, analysing and measuring sustainability data helps institutions understand progress towards the Sustainable Development Goals. Universities can contribute through research collaborations, knowledge-sharing networks, data collection initiatives and participation in international sustainability assessment frameworks.",
      highlight_title: "Global Data Collaboration",
      highlight:
        "Explore international collaborations, sustainability assessments, research networks and initiatives supporting the collection and measurement of SDG-related data.",
    },
    "international-research-partnerships": {
      title: "International Research & Best Practices",
      icon: "🔬",
      description:
        "In 2025, Geeta University collaborated internationally through Memoranda of Understanding (MoUs) with Mendel University (Czech Republic), Murdoch University (Australia), Universiti Malaysia Terengganu (Malaysia) and the University of São Paulo (Brazil). These partnerships cover joint research and academic exchange in areas including sustainability, agriculture and applied sciences, and support the collection and sharing of research data relevant to the Sustainable Development Goals.",
      highlight_title:
        "International Research Partnerships and Knowledge Exchange",
      highlight:
        "These international partnerships provide opportunities for collaborative research, academic exchange, sharing of research expertise and the exchange of knowledge and data related to sustainable development. Documented joint projects, research publications and SDG-related data activities can further demonstrate the outcomes of these collaborations.",
    },
    "ngo-collaboration-volunteering": {
      title: "NGO Collaboration & Student Volunteering",
      icon: "❤️",
      description:
        "Partnerships with non-governmental organisations and community groups provide opportunities for universities and students to contribute to social and environmental development. Student volunteering, awareness campaigns, community outreach and collaborative programmes can help address local challenges while promoting civic responsibility and active participation in sustainable development.",
      highlight_title: "Community Partnerships and Volunteering",
      highlight:
        "Explore collaborations with NGOs, student volunteering programmes, community outreach activities, awareness campaigns and initiatives supporting the Sustainable Development Goals.",
    },
    "education-for-the-sdgs": {
      title: "Education for the SDGs",
      icon: "🎓",
      description:
        "Education and awareness about the Sustainable Development Goals help students and university communities understand the importance of global partnerships and collaborative action.",
      highlight_title: "Promoting Education and Awareness of the SDGs",
      highlight:
        "Explore institutional commitments, academic courses, educational outreach and student awareness relating to the Sustainable Development Goals.",
      subsections: [
        "sdg-institutional-commitment",
        "sdg-dedicated-courses",
        "sdg-educational-outreach",
        "sdg-student-awareness",
      ],
    },
    "sdg-institutional-commitment": {
      title: "Institutional Commitment to the SDGs",
      icon: "🏛",
      description:
        "Does your university demonstrate an institutional commitment to building partnerships that support the Sustainable Development Goals across academic and administrative activities?",
      highlight_title: "University Commitment",
      highlight:
        "Document institutional commitments, strategies and initiatives supporting partnerships for sustainable development.",
    },
    "sdg-dedicated-courses": {
      title: "Dedicated Courses on the SDGs",
      icon: "📚",
      description:
        "Geeta University promotes awareness and understanding of the Sustainable Development Goals through curriculum-related learning opportunities. Academic courses can help students understand sustainability, global challenges, responsible development and the importance of partnerships.",
      highlight_title: "Academic Learning Opportunities",
      highlight:
        "The university curriculum incorporates learning related to sustainable development and the Sustainable Development Goals.",
      reports: [
        {
          title: "Dedicated Courses on the SDGs (MB3301)",
          url: "/uploads/all/3115/MB3301.pdf",
        },
      ],
    },
    "sdg-educational-outreach": {
      title: "Educational Outreach and Collaboration",
      icon: "🤝",
      description:
        "Does your university organise educational outreach activities and collaborative programmes with government bodies, industries, NGOs and the wider community to promote the SDGs?",
      highlight_title: "Community and Institutional Outreach",
      highlight:
        "Document educational outreach programmes, collaborative activities and engagement with external stakeholders.",
    },
    "sdg-student-awareness": {
      title: "Student Awareness of the SDGs",
      icon: "🌍",
      description:
        "Does your university measure student awareness and understanding of partnerships and their role in achieving the Sustainable Development Goals?",
      highlight_title: "Measuring Student Awareness",
      highlight:
        "Document student awareness surveys, assessment methods and verified findings.",
    },
  },
};

export function getSdgGoalBySlug(slug: string): SdgGoal | undefined {
  return SDG_GOALS.find((g) => g.slug === slug);
}

export function getSdgTopicsForGoal(goalSlug: string): Record<string, SdgTopic> {
  return SDG_TOPICS[goalSlug] ?? {};
}

export function getAdditionalSdgSectionsForGoal(
  goalSlug: string
): Array<[string, SdgTopic]> {
  const allTopics = getSdgTopicsForGoal(goalSlug);
  const childSlugs = new Set<string>();

  for (const topic of Object.values(allTopics)) {
    for (const childSlug of topic.subsections ?? []) {
      childSlugs.add(childSlug);
    }
  }

  return Object.entries(allTopics).filter(([slug]) => !childSlugs.has(slug));
}

export function getParentTopicSlug(
  goalSlug: string,
  topicSlug: string
): string | null {
  const allTopics = getSdgTopicsForGoal(goalSlug);
  for (const [slug, item] of Object.entries(allTopics)) {
    if (item.subsections?.includes(topicSlug)) {
      return slug;
    }
  }
  return null;
}

export function getAllSdgTopicParams(): Array<{ goal: string; topic: string }> {
  const params: Array<{ goal: string; topic: string }> = [];
  for (const [goal, topics] of Object.entries(SDG_TOPICS)) {
    for (const topic of Object.keys(topics)) {
      params.push({ goal, topic });
    }
  }
  return params;
}
