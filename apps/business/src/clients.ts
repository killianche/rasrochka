import { getClient, listClients, listContracts, unwrap } from "@rasrochka/api-client";
import { queryOptions } from "@tanstack/react-query";
import type { Me } from "./queries";

function scope(me: Me) {
  return ["business", me.org?.id, "clients", me.user.id] as const;
}

export function clientDirectoryQuery(me: Me, q: string, offset: number) {
  return queryOptions({
    queryKey: [...scope(me), "directory", q, offset],
    queryFn: ({ signal }) =>
      unwrap(listClients({ query: { offset, ...(q ? { q } : {}) }, signal, throwOnError: false })),
    gcTime: 0,
  });
}

export function clientDetailsQuery(me: Me, id: string) {
  return queryOptions({
    queryKey: [...scope(me), "card", id],
    queryFn: ({ signal }) =>
      unwrap(getClient({ path: { personId: id }, signal, throwOnError: false })),
    gcTime: 0,
  });
}

export function clientInstallmentsQuery(me: Me, id: string, offset: number) {
  return queryOptions({
    queryKey: [...scope(me), "installments", id, offset],
    queryFn: ({ signal }) =>
      unwrap(listContracts({ query: { personId: id, offset }, signal, throwOnError: false })),
    gcTime: 0,
  });
}

export function customerName(person: {
  lastName: string;
  firstName: string;
  middleName: string | null;
}) {
  return [person.lastName, person.firstName, person.middleName].filter(Boolean).join(" ");
}
