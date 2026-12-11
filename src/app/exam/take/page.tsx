import { Suspense } from "react";
import Taker from "./Taker";
import Shell, { Loading } from "@/components/Shell";

export default function TakePage() {
  return (
    <Suspense
      fallback={
        <Shell tabs={false}>
          <Loading />
        </Shell>
      }
    >
      <Taker />
    </Suspense>
  );
}
