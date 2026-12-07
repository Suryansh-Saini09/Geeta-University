import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";

import CoursePage from "@/components/programs/course/CoursePage";
import {
  getCourseBySlug,
  getAllCourseParams,
} from "@/lib/programs/courseRepository";
import { normalizeCourseSlug } from "@/lib/programs/courseStatic";
import { getProgramBySlug } from "@/lib/programs/programRepository";
import { getProgramPublicUrl, isPhdSlug } from "@/lib/programs/programUrls";
import { getLocale } from "@/lib/i18n/getLocale";
import { resolveParityTitle } from "@/lib/seo/parityTitles";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{
    slug: string;
    courseSlug: string;
  }>;
}

export async function generateStaticParams() {
  const paramsList = getAllCourseParams();
  return paramsList
    .filter(({ courseSlug }) => !isPhdSlug(courseSlug))
    .map(({ schoolSlug, courseSlug }) => ({
      slug: schoolSlug,
      courseSlug,
    }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug, courseSlug } = await params;
  const normalizedCourse = normalizeCourseSlug(courseSlug);
  if (isPhdSlug(normalizedCourse) || isPhdSlug(courseSlug)) {
    return {};
  }
  const locale = await getLocale();

  const course = await getCourseBySlug(slug, courseSlug);

  if (!course) {
    return {};
  }

  const canonical = `https://geetauniversity.edu.in/programs/${slug}/${courseSlug}`;
  const title = await resolveParityTitle(
    `/programs/${slug}/${courseSlug}`,
    course.seo.title
  );

  return {
    title,
    description: course.seo.description,
    keywords: course.seo.keywords,
    alternates: {
      canonical,
    },
    openGraph: {
      title: title.absolute,
      description: course.seo.description,
      images: course.seo.ogImage ? [{ url: course.seo.ogImage }] : undefined,
    },
  };
}

export default async function CourseRoute({ params }: PageProps) {
  const { slug, courseSlug } = await params;
  const normalizedCourse = normalizeCourseSlug(courseSlug);
  if (isPhdSlug(normalizedCourse) || isPhdSlug(courseSlug)) {
    const phdPath = getProgramPublicUrl({
      slug: normalizedCourse || courseSlug,
      schoolSlug: slug,
    });
    if (!phdPath) {
      notFound();
    }
    permanentRedirect(phdPath);
  }

  const locale = await getLocale();

  const course = await getCourseBySlug(slug, courseSlug);

  if (!course) {
    notFound();
  }

  const school = await getProgramBySlug(slug, locale);

  return <CoursePage course={course} school={school} />;
}
