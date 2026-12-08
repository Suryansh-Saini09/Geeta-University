import type { EdgePageData } from "./types";

export const nepPage: EdgePageData = {
  slug: "nep",
  name: "New Education Policy (NEP 2020)",
  shortName: "NEP 2020",
  category: "GU Edge",

  seo: {
    title: "NEP 2020 Implementation at Geeta University | Flexible & Multidisciplinary",
    description:
      "Explore how Geeta University embodies the true spirit of National Education Policy 2020 through 10 core advantages, multi-entry/exit, and CBCS.",
    keywords: [
      "nep 2020 geeta university",
      "new education policy haryana",
      "multidisciplinary university delhi ncr",
      "choice based credit system gu",
      "skill enhancement nep 2020",
    ],
  },

  hero: {
    title: "GEETA UNIVERSITY: EMPOWERING STUDENTS THROUGH NEP 2020 VISION",
    description:
      "Geeta University shares a deep understanding of the transformative vision of NEP 2020. We became one of the first universities to adopt its principles in all aspects of our teaching and learning pedagogy. These include our robust academic structure, flexible curriculum, interdisciplinary teaching pedagogy, skill-based training, and global exposure. We prioritise holistic student development in our Choice-Based Credit System, multi-exit options, vocational integration, and emphasis on research and innovation.",
    image: "/edge/nep/1.jpg",
    videoUrl: "https://www.youtube.com/embed/9JTPnv7xVhg?si=w9BX6pmS5F-1NvhX",
    videoThumb: "https://img.youtube.com/vi/9JTPnv7xVhg/hqdefault.jpg",
  },

  features: [
    {
      id: "10-core-advantages",
      title: "Explore How These 10 Core Advantages Embody the True Spirit of NEP 2020",
      layoutStyle: "numbered",
      columns: 4,
      features: [
        {
          number: "01",
          title: "INDUSTRY COLLABORATED CURRICULUM",
          bullets: [
            'Courses in "New Age Technologies" offered through Industrial Partners',
            "Focus on Skill & Knowledge",
          ],
          image: "/edge/nep/2.jpg",
        },
        {
          number: "02",
          title: "GO GLOBAL WITH GU!",
          bullets: [
            "International Credit Transfer for twinning Program",
            "Semester Exchange Programme",
          ],
          image: "/edge/nep/3.jpg",
        },
        {
          number: "03",
          title: "FLEXIBLE CHOICE BASED CREDIT SYSTEM",
          bullets: [
            "PASSION Programs",
            "Chefs can learn taxation too!",
          ],
          image: "/edge/nep/4.jpg",
        },
        {
          number: "04",
          title: "DISTINGUISHED FACULTY",
          bullets: [
            "Industry Experts",
            "Faculty having achieved National or International Acclaim",
          ],
          image: "/edge/nep/5.png",
        },
        {
          number: "05",
          title: "EARN WHILE YOU LEARN",
          bullets: [
            "Learn by doing: Paid Industry Internships",
            "Field based Experiential Training",
          ],
          image: "/edge/nep/6.jpg",
        },
        {
          number: "06",
          title: "MSME SUPPORTED BUSINESS INCUBATION CENTRE",
          bullets: [
            "Create your own campus start-up",
            "Learn to grow your family business",
          ],
          image: "/edge/nep/7.jpg",
        },
        {
          number: "07",
          title: "SKILL ENHANCEMENT CERTIFICATIONS",
          bullets: [
            "Outcome oriented technical training",
            "ELQ (English, Logical & Quantitative) Soft Skill Training",
          ],
          image: "/edge/nep/8.jpg",
        },
        {
          number: "08",
          title: "INTERDISCIPLINARY RESEARCH LABS",
          bullets: [
            "Research programs with multi discipline supervisors",
            "Use research labs of other departments",
          ],
          image: "/edge/nep/9.jpg",
        },
        {
          number: "09",
          title: "DIGITALLY ENABLED CAMPUS",
          bullets: [
            "Student Services using technology into all aspect of Campus Life",
            "Technology enabled e-governance at all stages of student journey",
          ],
          image: "/edge/nep/10.jpg",
        },
        {
          number: "10",
          title: "OUTCOME-BASED EDUCATION",
          bullets: [
            "Rubrics based transparent assessment",
            "Regular knowledge & skill mapping with industry requirements",
          ],
          image: "/edge/nep/11.jpg",
        },
      ],
    },
  ],
};
