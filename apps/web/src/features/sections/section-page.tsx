// Раздел без своего экрана. Готовый (данных пока нет) — честное пустое
// состояние. Будущий этап плана («soon») — «скоро»: что появится и где
// работать уже сейчас, чтобы раздел не выглядел работающим, но пустым.
import { t } from "@rasrochka/texts";
import { Link } from "@tanstack/react-router";
import { canAccess, type SectionId, sectionById, visibleSections } from "@/access/sections";
import { Page } from "@/components/page";
import { EmptyState } from "@/components/states/empty-state";
import { StateCard } from "@/components/states/state-card";
import { buttonVariants } from "@/components/ui/button";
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
  const subtitle = id === "today" ? { subtitle: todayLabel() } : {};
  if (section.soon !== undefined) {
    const { cabinet, admin } = visibleSections(me);
    const ready = (section.area === "admin" ? admin : cabinet).filter((s) => s.soon === undefined);
    return (
      <Page title={section.title} {...subtitle}>
        <StateCard
          icon={section.icon}
          title={t.shell.soonSection.title}
          action={
            ready.length > 0 ? (
              <nav
                aria-label={t.shell.soonSection.readyNav}
                className="flex flex-wrap justify-center gap-sm"
              >
                {ready.slice(0, 3).map((s, index) => (
                  <Link
                    key={s.id}
                    to={s.path}
                    className={buttonVariants({ variant: index === 0 ? "primary" : "soft" })}
                  >
                    {s.title}
                  </Link>
                ))}
              </nav>
            ) : null
          }
        >
          <p>{section.soon}</p>
        </StateCard>
      </Page>
    );
  }
  return (
    <Page title={section.title} {...subtitle}>
      <EmptyState icon={section.icon} title={section.empty.title} text={section.empty.text} />
    </Page>
  );
}
