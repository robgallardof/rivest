import { useTranslation } from "react-i18next";

export default function EditorSkeleton() {
  const { t } = useTranslation();
  return <div className="editor-skeleton" role="status" aria-label={t("editorLoading")}>
    <span /><span /><span /><span />
  </div>;
}
