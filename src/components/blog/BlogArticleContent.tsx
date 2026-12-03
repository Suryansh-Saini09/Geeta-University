import styles from "./BlogArticleContent.module.css";

interface BlogArticleContentProps {
  sanitizedHtml: string;
}

export default function BlogArticleContent({
  sanitizedHtml,
}: BlogArticleContentProps) {
  if (!sanitizedHtml) {
    return null;
  }

  return (
    <div
      className={styles.prose}
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
}
