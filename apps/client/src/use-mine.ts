// Данные покупателя — только после подтверждения личности (D-079). По номеру
// никого нет — рассрочек нет: экран сразу «пусто», без запроса, который
// сервер закрыл бы до подтверждения.
import { useQuery } from "@tanstack/react-query";
import { identityQuery } from "./api/queries";

export function useNobody(): boolean {
  const identity = useQuery(identityQuery());
  return identity.data !== undefined && !identity.data.found;
}
