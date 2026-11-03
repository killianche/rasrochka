// Нет прав — объясняем, чей это раздел и куда идти, а не пустая страница (08 §5).
import { Link } from "@tanstack/react-router";
import { Lock, Store } from "lucide-react";
import { homePath, SECTIONS, type Section } from "@/access/sections";
import { StateCard } from "@/components/states/state-card";
import { buttonVariants } from "@/components/ui/button";
import { useMe } from "@/features/shell/me-context";

export function NoAccess({ section }: { section?: Section }) {
  const me = useMe();
  const home = homePath(me);
  const homeSection = SECTIONS.find((s) => s.path === home);

  // Нет ни одного магазина и это не админ платформы — главный путь: зарегистрировать свой.
  const canRegister = section === undefined && me.orgs.length === 0 && me.platformRole === null;

  let text: string;
  if (canRegister) {
    text = `Зарегистрируйте свой магазин. Если вы сотрудник — попросите владельца пригласить вас по номеру, затем войдите снова.`;
  } else if (section === undefined) {
    text = `Ваш номер не привязан ни к одному магазину. Попросите владельца пригласить вас по номеру, затем войдите снова.`;
  } else if (section.area === "admin") {
    text = `Раздел «${section.title}» — для администраторов платформы.`;
  } else if (me.activeOrg === null) {
    text = `Раздел «${section.title}» — для сотрудников магазина, а магазин не выбран.`;
  } else {
    text = `Раздел «${section.title}» доступен только владельцу магазина. Если он нужен вам для работы, попросите владельца сменить вашу роль.`;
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
