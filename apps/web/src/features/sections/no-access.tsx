// Нет прав — объясняем, чей это раздел и куда идти, а не пустая страница (08 §5).
import { Link } from "@tanstack/react-router";
import { Lock, Store } from "lucide-react";
import { homePath, rolesText, SECTIONS, type Section } from "@/access/sections";
import { StateCard } from "@/components/states/state-card";
import { buttonVariants } from "@/components/ui/button";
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
    text = `Зарегистрируйте свой магазин. Если вы сотрудник магазина — приглашение сотрудников по номеру скоро появится.`;
  } else if (section === undefined) {
    text = `Ваш номер не привязан ни к одному магазину. Приглашение сотрудников по номеру скоро появится.`;
  } else if (section.area === "admin") {
    text = `Раздел «${section.title}» — для администраторов платформы.`;
  } else if (me.activeOrg === null) {
    text = `Раздел «${section.title}» — для сотрудников магазина, а магазин не выбран.`;
  } else {
    const who = rolesText(section.roles ?? []);
    const what = reason ?? `Раздел «${section.title}» доступен только ${who} магазина.`;
    text = what;
  }

  return (
    <StateCard
      icon={canRegister ? Store : Lock}
      title={canRegister ? "Магазина пока нет" : "Нет доступа"}
      titleLevel={1}
      action={
        canRegister ? (
          <Link to="/register" className={buttonVariants({ variant: "primary" })}>
            Зарегистрировать магазин
          </Link>
        ) : homeSection && homeSection.id !== section?.id ? (
          <Link to={homeSection.path} className={buttonVariants({ variant: "primary" })}>
            Перейти к «{homeSection.title}»
          </Link>
        ) : null
      }
    >
      <p>{text}</p>
    </StateCard>
  );
}
