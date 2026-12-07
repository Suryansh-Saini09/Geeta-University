import type { CoursePageData } from "../types";
import { commerceFaqs, commerceSchool } from "@/data/programs/schools/commerce";

export const mbaDigitalMarketing: CoursePageData = {
  id: "mba-digital-marketing",
  schoolSlug: "school-of-commerce-and-business-management",
  slug: "mba-digital-marketing",
  seo: {
    title: "MBA – Digital Marketing",
    description: "MBA – Digital Marketing",
    keywords: ["MBA – Digital Marketing"],
    canonical:
      "https://geetauniversity.edu.in/programs/school-of-commerce-and-business-management/mba-digital-marketing",
    ogImage: "/uploads/all/2219/mba.webp",
  },
  hero: {
    title: "MBA in Digital Marketing",
    description:
      "MBA in Digital Marketing is a vibrant management course that will enable the student to be skilled in online branding, performance marketing, and customer engagement.",
    image: "/uploads/all/2219/mba.webp",
  },
  quickInfo: {
    program: "MBA in Digital Marketing",
    duration: "2 Years (4 Semesters)",
    eligibility:
      "Bachelor's degree in any field with at least 50 percent in a recognized university.",
  },
  overview: {
    title: "MBA in Digital Marketing",
    paragraphs: [
      "MBA in Digital Marketing is a vibrant management course that will enable the student to be skilled in online branding, performance marketing, and customer engagement. To MBA students who are proposing to pursue an MBA in digital marketing in Delhi or other areas, the program provides the optimal combination of theory and practice. It enables the learners to learn how digital platforms are changing the marketing strategies and how it is propelling business.",
    ],
  },
  takeawaysTitle: "Important Takeaways",
  takeaways: [
    "2-year postgraduate program divided into 4 semesters",
    "Concentrate on digital-first marketing tools and strategies.",
    "Learn SEO, social media, paid ads, and content marketing",
    "Live campaign and projects curriculum that is industry-focused.",
    "Exposure to real-time analytics and performance tracking",
    "Strong digital marketing placement support to prepare students for high-demand roles",
  ],
  subjectsTitle: "Course Details",
  subjects: [
    "Fundamentals of Digital Marketing",
    "Search Engine Optimization (SEO)",
    "Social Media Marketing & Strategy",
    "Performance Marketing (Google Ads, Meta Ads)",
    "Content Marketing & Copywriting",
    "Web Analytics & Data Tracking",
    "Email & Automation Marketing",
    "E-commerce & Online Branding",
    "Influencer & Affiliate Marketing",
    "Industry-Based Live Campaign Projects",
  ],
  learningOutcomesTitle: "Learning Outcomes",
  learningOutcomes: [
    "Develop and execute digital marketing strategies",
    "Analyze campaign performance using analytics tools",
    "Optimize online presence through SEO and paid ads",
    "Create engaging content for multiple digital platforms",
    "Drive business growth through data-driven marketing",
  ],
  admission: {
    eligibility:
      "Bachelor's degree in any field with at least 50 percent in a recognized university.",
    whyChooseHeading: "Salient Features of MBA@GU",
    whyChooseParagraphs: [
      "Industry Integrated Curriculum: Our MBA program, designed with industry experts, keeps pace with global trends to ensure classroom learning is instantly applicable in the corporate world.",
      "Multiple Specializations: Choose from high-demand domains and customize your learning journey. Build the career path that matches your passion and goals.",
      "Experiential Learning Edge: Benefit from case studies, live projects, business simulations, summer internships, and capstone projects that sharpen analytical and problem-solving skills.",
      "Career-Defining Placements: Experience impressive placement support that connects MBA talent with the best recruiters for faster career growth.",
      "Global Exposure: International study tours and industry endorsed certifications provide MBA students with a global perspective and intercultural competence.",
      "Holistic Development Programs: With the X-EDGE Program, DYOD, Geeta Finishing School & Geeta Technical Hub — gain leadership, soft skills, and digital expertise.",
      "Vibrant Campus Life: Clubs, fests, ideathons, conclaves, and incubation support foster creativity, networking, and entrepreneurship in a dynamic learning environment.",
      "Values with Vision: Our MBA graduates are prepared not just for professional success but also for ethical and socially responsible leadership.",
      "MBA@GU Powered by Purpose — Sustainability & Entrepreneurship: Profit with Purpose through Sustainable Business Practices (green technologies, ethical supply chains, circular economy models), Entrepreneurial Mindset, and Hands-on Learning.",
      "Entrepreneurial Ecosystem @ Geeta University: Idea Lab, Incubation Centre, IEDC Cell, and IIC Activities empowering every MBA student to transform ideas into impactful ventures.",
    ],
  },
  career: {
    title: "Career Opportunities After Completing an MBA in Digital Marketing",
    intro:
      "Graduates from leading digital marketing colleges in Delhi and other regions often find diverse opportunities across industries.",
    rolesTitle: "Career Pathways",
    roles: [
      "Digital Marketing Manager – Leads online marketing campaigns to enhance brand visibility, engagement, and business growth.",
      "SEO Specialist – Optimizes website content and structure to improve search engine rankings and organic traffic.",
      "Performance Marketing Expert – Manages data-driven paid campaigns to maximize leads, conversions, and return on investment.",
      "Social Media Manager – Creates and manages social media strategies to build brand presence and audience engagement.",
      "Content Strategist – Plans and develops impactful content to attract, inform, and convert target audiences.",
      "Brand Manager – Strengthens brand identity and market positioning through effective promotional strategies.",
      "E-commerce Manager – Oversees online store operations, sales performance, and customer shopping experience.",
      "Marketing Analyst – Analyzes market trends and campaign data to support informed marketing decisions.",
      "Growth Hacker – Uses innovative digital strategies to accelerate brand growth, user acquisition, and engagement.",
      "Entrepreneur / Digital Agency Owner – Builds and manages a successful digital business offering marketing and branding solutions.",
    ],
    privateRoles: [
      {
        title: "Digital Marketing Manager",
        description:
          "Leads online marketing campaigns to enhance brand visibility, engagement, and business growth.",
      },
      {
        title: "SEO Specialist",
        description:
          "Optimizes website content and structure to improve search engine rankings and organic traffic.",
      },
      {
        title: "Performance Marketing Expert",
        description:
          "Manages data-driven paid campaigns to maximize leads, conversions, and return on investment.",
      },
      {
        title: "Social Media Manager",
        description:
          "Creates and manages social media strategies to build brand presence and audience engagement.",
      },
      {
        title: "Content Strategist",
        description:
          "Plans and develops impactful content to attract, inform, and convert target audiences.",
      },
      {
        title: "Brand Manager",
        description:
          "Strengthens brand identity and market positioning through effective promotional strategies.",
      },
      {
        title: "E-commerce Manager",
        description:
          "Oversees online store operations, sales performance, and customer shopping experience.",
      },
      {
        title: "Marketing Analyst",
        description:
          "Analyzes market trends and campaign data to support informed marketing decisions.",
      },
      {
        title: "Growth Hacker",
        description:
          "Uses innovative digital strategies to accelerate brand growth, user acquisition, and engagement.",
      },
      {
        title: "Entrepreneur / Digital Agency Owner",
        description:
          "Builds and manages a successful digital business offering marketing and branding solutions.",
      },
    ],
    stats: [
      { value: "40 LPA", label: "HIGHEST PACKAGE" },
      { value: "550+", label: "RECRUITERS" },
      { value: "3500+", label: "JOB OFFERS" },
    ],
  },
  testimonials: (commerceSchool.testimonials || []).map((t) => ({
    name: t.name,
    role: t.role || "MBA Student",
    company: t.pkg,
    text: t.quote || "",
    image: t.image || "/programs/commerce/srishti-testimonial.webp",
  })),
  learningSpaces: {
    title: commerceSchool.learningSpaces?.title || "Highlights of Our Learning Spaces",
    spaces: (commerceSchool.learningSpaces?.spaces || []).map((s) => ({
      title: s.title || "Learning Space",
      image: s.image || "/programs/commerce/mangement-thumb.webp",
    })),
  },
  faculty: commerceSchool.mentorsSection?.faculty?.map((f) => ({
    name: f.name,
    designation: f.designation,
    qualification: f.role,
    image: f.image,
    description: f.description,
  })),
  faqs: commerceFaqs,
  cta: {
    title: "Ready to pursue MBA in Digital Marketing?",
    description:
      "Take the next step towards academic and professional excellence at Geeta University.",
    applyUrl: "https://admissions.geetauniversity.edu.in/",
    brochureUrl: "/uploads/all/1892/GU-Brochure-2026-27.pdf",
    helpline: "+91 92787 68000",
  },
};
