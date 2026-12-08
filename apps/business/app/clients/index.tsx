import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { businessHref } from "@rasrochka/rules";
import { formatDate, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, EmptyState, Icon, icons, SearchField, useTheme } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Keyboard, Pressable, StyleSheet, useColorScheme, View } from "react-native";
import {
  ClientAmount,
  ClientPage,
  ClientSection,
  ClientSurface,
  clientRadius,
} from "@/client-linear";
import { ClientPagination } from "@/client-pagination";
import { clientDirectoryQuery, customerName } from "@/clients";
import { BusinessGate, useCan, useMe } from "@/gate";

const labels = t.business.clients;

export default function ClientsRoute() {
  return (
    <BusinessGate>
      <ClientsAccess />
    </BusinessGate>
  );
}

function ClientsAccess() {
  const router = useRouter();
  if (!useCan("clients.view")) return <Redirect href={businessHref("more")} />;
  return (
    <ClientPage
      testID="biz-clients"
      title={t.screens.business.clients}
      onBack={() => (router.canGoBack() ? router.back() : router.replace(businessHref("more")))}
    >
      <ClientDirectory />
    </ClientPage>
  );
}

function ClientDirectory() {
  const me = useMe();
  const router = useRouter();
  const { colors } = useTheme();
  const scheme = useColorScheme();
  const [input, setInput] = useState("");
  const [focused, setFocused] = useState(false);
  const [search, setSearch] = useState({ q: "", offset: 0 });
  const q = input.trim();
  const waiting = q !== search.q;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSearch({ q, offset: 0 }), 250);
    return () => clearTimeout(timer);
  }, [q, waiting]);
  const query = useQuery({
    ...clientDirectoryQuery(me, search.q, search.offset),
    enabled: !waiting,
  });

  return (
    <>
      <SearchField
        value={input}
        onChangeText={setInput}
        maxLength={100}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={(event) => {
          setSearch({ q: event.nativeEvent.text.trim(), offset: 0 });
          Keyboard.dismiss();
        }}
        placeholder={t.clients.list.searchPlaceholder}
        aria-label={t.clients.list.searchLabel}
        keyboardAppearance={scheme === "dark" ? "dark" : "light"}
        style={[styles.search, { borderColor: focused ? colors.brandSoftInk : colors.hairline }]}
      />
      {waiting ? (
        <AppText tone="mute" variant="small" role="status">
          {t.common.loading}
        </AppText>
      ) : (
        <QueryView query={query}>
          {({ items, total, pageSize }) => (
            <>
              {items.length ? (
                <View style={styles.results}>
                  <ClientSection title={q ? labels.matches : labels.all} count={total} />
                  <ClientSurface>
                    {items.map((customer, index) => {
                      const name = customerName(customer);
                      const identifiers = [
                        customer.phone && labels.phoneEnding(customer.phone.slice(-4)),
                        customer.passportMasked &&
                          labels.passportEnding(customer.passportMasked.slice(-4)),
                      ].filter(Boolean);
                      const active = labels.activeCount(customer.debt.activeContracts);
                      const status = customer.mark.stop ? labels.stop : active;
                      const overdue = customer.debt.overdueKop > 0;
                      const upcoming = customer.debt.next;
                      const amount = overdue ? customer.debt.overdueKop : upcoming?.amountKop;
                      const payment = overdue
                        ? t.today.overduePill(customer.debt.overdueDays)
                        : upcoming && t.contracts.list.nextDue(formatDate(upcoming.date));
                      return (
                        <Pressable
                          key={customer.id}
                          role="button"
                          aria-label={[
                            name,
                            ...identifiers,
                            status,
                            payment,
                            amount === undefined ? null : formatRub(BigInt(amount)),
                          ]
                            .filter(Boolean)
                            .join(", ")}
                          onPress={() => {
                            Keyboard.dismiss();
                            router.push(businessHref("client", { id: customer.id }));
                          }}
                          style={({ pressed }) => [
                            styles.row,
                            index > 0 && { borderTopWidth: 1, borderTopColor: colors.hairline },
                            pressed && { backgroundColor: colors.surfacePressed },
                          ]}
                        >
                          <View style={styles.rowHeading}>
                            <AppText variant="bodyStrong" style={styles.name}>
                              {name}
                            </AppText>
                            <Icon icon={icons.ChevronRight} tone="mute" size={18} />
                          </View>
                          {identifiers.length ? (
                            <AppText variant="small" tone="mute">
                              {identifiers.join(" · ")}
                            </AppText>
                          ) : null}
                          <AppText variant="small" tone={customer.mark.stop ? "dangerInk" : "mute"}>
                            {status}
                          </AppText>
                          {payment && amount !== undefined ? (
                            <ClientAmount label={payment} amount={amount} overdue={overdue} />
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </ClientSurface>
                </View>
              ) : (
                <EmptyState
                  icon={icons.Search}
                  title={q || total > 0 ? t.common.nothingFound : labels.empty}
                  {...(q ? { message: t.clients.list.notFoundText } : {})}
                />
              )}
              <ClientPagination
                offset={search.offset}
                total={total}
                count={items.length}
                pageSize={pageSize}
                onPage={(offset) => setSearch({ q, offset })}
              />
            </>
          )}
        </QueryView>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  search: { borderWidth: 1, borderRadius: clientRadius, minHeight: 52 },
  results: { gap: space.md },
  row: { padding: space.md, gap: space.xs, minHeight: 48 },
  rowHeading: { flexDirection: "row", alignItems: "center", gap: space.sm },
  name: { flex: 1, minWidth: 0 },
});
