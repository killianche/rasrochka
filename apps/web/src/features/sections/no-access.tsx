// Нет прав — объясняем, чей это раздел и куда идти, а не пустая страница (08 §5).
import { Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { homePath, SECTIONS, type Section } from "@/access/sections";
import { StateCard } from "@/components/states/state-card";
import { buttonVariants } from "@/components/ui/button";
import { useMe } from "@/features/shell/me-context";

export function NoAccess({ section }: { section?: Section }) {
  const me = useMe();
  const home = homePath(me);
  const homeSection = SECTIONS.find((s) => s.path === home);

  let text: string;
  if (section === undefined) {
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
      icon={Lock}
      title="Нет доступа"
      titleLevel={1}
      action={
        homeSection && homeSection.id !== section?.id ? (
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
