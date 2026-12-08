import type { GetClientResponse, ListContractsResponse } from "@rasrochka/api-client";
import { QueryView } from "@rasrochka/app-shell";
import { formatRub } from "@rasrochka/core";
import { businessHref, whatsappUrl } from "@rasrochka/rules";
import { formatDate, formatPhoneE164, t } from "@rasrochka/texts";
import { space } from "@rasrochka/tokens";
import { AppText, Icon, icons, useTheme } from "@rasrochka/ui-native";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import {
  ClientAmount,
  ClientPage,
  ClientSection,
  ClientSurface,
  ClientTitle,
} from "@/client-linear";
import { ClientPagination } from "@/client-pagination";
import { clientDetailsQuery, clientInstallmentsQuery, customerName } from "@/clients";
import { BusinessGate, useCan, useMe } from "@/gate";

const labels = t.business.clients;
const tabs = ["overview", "details"] as const;
type ClientTab = (typeof tabs)[number];
type Contract = ListContractsResponse["items"][number];

export default function ClientRoute() {
  return (
    <BusinessGate>
      <ClientAccess />
    </BusinessGate>
  );
}

function ClientAccess() {
  const router = useRouter();
  const canView = useCan("clients.view");
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!canView) return <Redirect href={businessHref("more")} />;
  if (!id) return <Redirect href={businessHref("clients")} />;
  return (
    <ClientPage
      testID="biz-client"
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace(businessHref("clients"));
      }}
    >
      <ClientScreen key={id} id={id} />
    </ClientPage>
  );
}

function ClientScreen({ id }: { id: string }) {
  const me = useMe();
  const query = useQuery(clientDetailsQuery(me, id));
  const canViewContracts = useCan("contracts.view");
  const [tab, setTab] = useState<ClientTab>("overview");
  return (
    <QueryView query={query}>
      {(customer) => (
        <>
          <ClientHeader customer={customer} />
          <ClientTabs active={tab} onChange={setTab} />
          {tab === "details" ? (
            <ClientFacts customer={customer} />
          ) : (
            <>
              <ClientSummary customer={customer} />
              {canViewContracts ? <ClientInstallments id={id} /> : null}
            </>
          )}
        </>
      )}
    </QueryView>
  );
}

function ClientHeader({ customer }: { customer: GetClientResponse }) {
  const { colors } = useTheme();
  const name = customerName(customer);
  const { phone, whatsapp } = customer;
  return (
    <View style={styles.header}>
      <View style={styles.identity}>
        <AppText variant="small" tone="mute">
          {t.clients.buyer.since(customer.createdAt.slice(0, 4))}
        </AppText>
        <ClientTitle>{name}</ClientTitle>
        {phone ? <AppText variant="bodyStrong">{formatPhoneE164(phone)}</AppText> : null}
        {customer.mark.stop ? (
          <AppText variant="smallStrong" tone="dangerInk">
            {labels.stop}
          </AppText>
        ) : null}
      </View>
      {phone || whatsapp ? (
        <View style={[styles.contacts, { borderTopColor: colors.hairline }]}>
          {phone ? (
            <ContactAction
              icon={icons.Phone}
              label={t.today.call}
              accessibilityLabel={t.today.callLabel(name)}
              url={`tel:${phone}`}
            />
          ) : null}
          {whatsapp ? (
            <ContactAction
              icon={icons.MessageCircle}
              label={t.clients.form.whatsapp}
              accessibilityLabel={t.today.whatsappLabel(name)}
              url={whatsappUrl(whatsapp)}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function ContactAction({
  icon,
  label,
  accessibilityLabel,
  url,
}: {
  icon: typeof icons.Phone;
  label: string;
  accessibilityLabel: string;
  url: string;
}) {
  const { colors } = useTheme();
  const tone = icon === icons.Phone ? "brandSoftInk" : "goodInk";
  return (
    <Pressable
      role="link"
      aria-label={accessibilityLabel}
      onPress={() => void Linking.openURL(url)}
      style={({ pressed }) => [
        styles.contact,
        {
          borderColor: colors.hairline,
          backgroundColor: pressed ? colors.surfacePressed : colors.surface,
        },
      ]}
    >
      <Icon icon={icon} tone={tone} size={20} />
      <AppText variant="smallStrong" tone={tone} style={styles.flexText}>
        {label}
      </AppText>
    </Pressable>
  );
}

function ClientTabs({
  active,
  onChange,
}: {
  active: ClientTab;
  onChange: (tab: ClientTab) => void;
}) {
  const { colors } = useTheme();
  return (
    <View role="tablist" style={[styles.tabs, { borderBottomColor: colors.hairline }]}>
      {tabs.map((tab) => (
        <Pressable
          key={tab}
          role="tab"
          aria-selected={tab === active}
          onPress={() => onChange(tab)}
          style={[styles.tab, { borderBottomColor: tab === active ? colors.ink : "transparent" }]}
        >
          <AppText variant="bodyStrong" tone={tab === active ? "ink" : "mute"}>
            {labels[tab]}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

function ClientSummary({ customer }: { customer: GetClientResponse }) {
  const { colors } = useTheme();
  const { debt } = customer;
  return (
    <ClientSurface style={styles.summary}>
      <LinearGradient
        colors={[colors.surface, colors.brandSoft]}
        start={{ x: 0.5, y: 0.85 }}
        end={{ x: 1, y: 0 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <ClientSection title={labels.installments} />
      <View style={styles.stat}>
        <AppText variant="small" tone="mute">
          {labels.active}
        </AppText>
        <AppText variant="bodyStrong" numeric>
          {debt.activeContracts}
        </AppText>
      </View>
      <View style={[styles.balance, { borderTopColor: colors.hairline }]}>
        <ClientAmount label={labels.balance} amount={debt.remainingKop} />
      </View>
    </ClientSurface>
  );
}

function ClientFacts({ customer }: { customer: GetClientResponse }) {
  const { colors } = useTheme();
  const facts = [
    [t.clients.card.phone, customer.phone ? formatPhoneE164(customer.phone) : null],
    [t.clients.card.passport, customer.passportMasked ?? labels.passportMissing],
    [t.clients.card.birthDate, customer.birthDate ? formatDate(customer.birthDate) : null],
    [t.clients.card.address, customer.address],
    [t.clients.card.note, customer.note],
  ] as const;
  return (
    <ClientSurface>
      {facts
        .filter(([, value]) => value)
        .map(([label, value], index) => (
          <View
            key={label}
            style={[
              styles.fact,
              index > 0 && { borderTopWidth: 1, borderTopColor: colors.hairline },
            ]}
          >
            <AppText variant="small" tone="mute">
              {label}
            </AppText>
            <AppText variant="bodyStrong">{value}</AppText>
          </View>
        ))}
    </ClientSurface>
  );
}

function ClientInstallments({ id }: { id: string }) {
  const me = useMe();
  const [offset, setOffset] = useState(0);
  const query = useQuery(clientInstallmentsQuery(me, id, offset));
  const shop = me.orgs.find((org) => org.id === me.org?.id)?.name;
  return (
    <View style={styles.installments}>
      <ClientSection title={t.clients.card.contracts} />
      <QueryView query={query}>
        {({ items, total, pageSize }) => (
          <>
            {items.length ? (
              items.map((contract) => (
                <ClientPurchase key={contract.id} contract={contract} shop={shop} />
              ))
            ) : (
              <ClientSurface style={styles.fact}>
                <AppText tone="mute">{t.clients.card.contractsEmpty}</AppText>
              </ClientSurface>
            )}
            <ClientPagination
              offset={offset}
              total={total}
              count={items.length}
              pageSize={pageSize}
              onPage={setOffset}
            />
          </>
        )}
      </QueryView>
    </View>
  );
}

function ClientPurchase({ contract, shop }: { contract: Contract; shop: string | undefined }) {
  const router = useRouter();
  const { colors } = useTheme();
  const title = contract.goods?.name ?? contract.number;
  const active = contract.status === "active";
  const amount = active ? contract.remainingKop : contract.totalKop;
  const balance = active ? t.contracts.list.remainingColumn : t.contracts.status[contract.status];
  const overdue = contract.overdueKop > 0;
  const upcoming = active && !overdue ? contract.after : null;
  return (
    <ClientSurface>
      <Pressable
        role="button"
        aria-label={[
          title,
          contract.goods ? contract.number : null,
          `${balance} ${formatRub(BigInt(amount))}`,
          overdue ? t.clients.list.overdue(formatRub(BigInt(contract.overdueKop))) : null,
          upcoming ? `${labels.nextPayment} ${formatDate(upcoming.date)}` : null,
        ]
          .filter(Boolean)
          .join(", ")}
        onPress={() => router.push(businessHref("contract", { id: contract.id }))}
        style={({ pressed }) => [
          styles.purchase,
          pressed && { backgroundColor: colors.surfacePressed },
        ]}
      >
        <View style={styles.product}>
          <View style={[styles.productIcon, { backgroundColor: colors.surface2 }]}>
            <Icon icon={icons.FileText} tone="mute" size={24} />
          </View>
          <View style={styles.productText}>
            {shop ? (
              <AppText variant="smallStrong" tone="brandSoftInk">
                {shop}
              </AppText>
            ) : null}
            <AppText variant="bodyStrong">{title}</AppText>
            {contract.goods ? (
              <AppText variant="small" tone="mute">
                {contract.number}
              </AppText>
            ) : null}
          </View>
          <Icon icon={icons.ChevronRight} tone="mute" size={18} />
        </View>
        <ClientAmount label={balance} amount={amount} />
        {overdue ? (
          <View style={[styles.overdue, { backgroundColor: colors.dangerSoft }]}>
            <ClientAmount
              overdue
              label={t.today.overduePill(contract.overdueDays)}
              amount={contract.overdueKop}
            />
          </View>
        ) : null}
        {upcoming ? (
          <View style={[styles.purchaseSchedule, { borderTopColor: colors.hairline }]}>
            <ClientAmount
              label={t.contracts.list.nextDue(formatDate(upcoming.date))}
              amount={upcoming.kop}
            />
          </View>
        ) : null}
      </Pressable>
    </ClientSurface>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.md },
  identity: { gap: space.sm },
  flexText: { flexShrink: 1 },
  contacts: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    borderTopWidth: 1,
    paddingTop: space.md,
  },
  contact: {
    flexGrow: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: space.lg, borderBottomWidth: 1 },
  tab: { minHeight: 48, justifyContent: "center", paddingVertical: space.sm, borderBottomWidth: 2 },
  summary: { padding: space.lg, gap: space.md },
  stat: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  balance: { borderTopWidth: 1, paddingTop: space.md },
  fact: { padding: space.md, gap: space.xs },
  installments: { gap: space.md },
  purchase: { padding: space.md, gap: space.md },
  product: { flexDirection: "row", alignItems: "center", gap: space.sm },
  productIcon: {
    width: 52,
    height: 56,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  productText: { flex: 1, minWidth: 0, gap: space.xxs },
  overdue: { padding: space.sm, borderRadius: 9 },
  purchaseSchedule: { borderTopWidth: 1, paddingTop: space.md },
});
