// Нет прав — объясняем, чей это раздел и куда идти, а не пустая страница (08 §5).
import { webPath } from "@rasrochka/rules";
import { t } from "@rasrochka/texts";
import { Link } from "@tanstack/react-router";
import { homePath, rolesText, SECTIONS, type Section, sectionRoles } from "@/access/sections";
import { StateCard } from "@/components/states/state-card";
import { buttonVariants } from "@/components/ui/button";
import { Lock, Store } from "@/components/ui/icons";
import { useMe } from "@/features/shell/me-context";

/**
 * reason — когда раздел открыт, а нельзя одно действие в нём (например,
 * добавить товар наблюдателю): говорим про действие, а не про весь раздел.
 */
export function NoAccess({ section, reason }: { section?: Section; reason?: string }) {
  const me = useMe();
  const home = homePath(me);
  const homeSection = SECTIONS.find((s) => s.path === home);

  // Нет ни одного магазина и это не админ платформы — главный путь: зарегистрировать свой.
  const canRegister = section === undefined && me.orgs.length === 0 && me.platformRole === null;

  let text: string;
  if (canRegister) {
    // Приглашать сотрудников по номеру магазин ещё не может (раздел «Сотрудники» — скоро).
    text = t.shell.noAccess.registerText;
  } else if (section === undefined) {
    text = t.shell.noAccess.noOrgText;
  } else if (section.area === "admin") {
    text = t.shell.noAccess.adminOnly(section.title);
  } else if (me.activeOrg === null) {
    text = t.shell.noAccess.orgNotChosen(section.title);
  } else {
    const who = rolesText(sectionRoles(section));
    const what = reason ?? t.shell.noAccess.onlyFor(section.title, who);
    text = what;
  }

  return (
    <StateCard
      icon={canRegister ? Store : Lock}
      art={canRegister ? "store" : "lock"}
      title={canRegister ? t.shell.noAccess.noOrgTitle : t.shell.noAccess.title}
      titleLevel={1}
      action={
        canRegister ? (
          <Link to={webPath("register")} className={buttonVariants({ variant: "primary" })}>
            {t.shell.noAccess.register}
          </Link>
        ) : homeSection && homeSection.id !== section?.id ? (
          <Link to={homeSection.path} className={buttonVariants({ variant: "primary" })}>
            {t.shell.noAccess.goTo(homeSection.title)}
          </Link>
        ) : null
      }
    >
      <p>{text}</p>
    </StateCard>
  );
}
