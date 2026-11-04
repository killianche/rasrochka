// Неизвестный адрес.
import { t } from "@rasrochka/texts";
import { Link } from "@tanstack/react-router";
import { MapPinOff } from "lucide-react";
import { StateCard } from "@/components/states/state-card";
import { buttonVariants } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-lg text-ink">
      <StateCard
        icon={MapPinOff}
        title={t.shell.notFound.title}
        titleLevel={1}
        className="w-full max-w-form"
        action={
          <Link to="/" className={buttonVariants({ variant: "primary" })}>
            {t.shell.notFound.home}
          </Link>
        }
      >
        <p>{t.shell.notFound.text}</p>
      </StateCard>
    </div>
  );
}
