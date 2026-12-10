import { Redirect, useRouter } from "expo-router";
import { BusinessGate, useCan } from "@/gate";
import { CashContent } from "./(tabs)/cash";

function Day() {
  const router = useRouter();
  const allowed = useCan("cash.view");
  if (!allowed) return <Redirect href="/" />;
  return <CashContent onBack={() => router.back()} />;
}

export default function CashDay() {
  return (
    <BusinessGate>
      <Day />
    </BusinessGate>
  );
}
