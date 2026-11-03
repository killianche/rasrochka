// Раздел-заглушка фазы 0: заголовок и честное пустое состояние. Данных у
// разделов пока нет — API отдаёт только вход и профиль; появятся маршруты —
// здесь будет запрос с теми же состояниями (скелетон, ошибка, пусто).
import { canAccess, type SectionId, sectionById } from "@/access/sections";
import { Page } from "@/components/page";
import { EmptyState } from "@/components/states/empty-state";
import { useMe } from "@/features/shell/me-context";
import { NoAccess } from "./no-access";

const dayFormat = new Intl.DateTimeFormat("ru-RU", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** «понедельник, 2 ноября» — под заголовком «Сегодня». */
function todayLabel(): string {
  return dayFormat.format(new Date());
}

export function SectionPage({ id }: { id: SectionId }) {
  const me = useMe();
  const section = sectionById(id);
  if (!canAccess(me, id)) return <NoAccess section={section} />;
  return (
    <Page title={section.title} {...(id === "today" ? { subtitle: todayLabel() } : {})}>
      <EmptyState icon={section.icon} title={section.empty.title} text={section.empty.text} />
    </Page>
  );
}
