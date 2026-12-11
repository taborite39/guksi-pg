import { Suspense } from "react";
import Solver from "./Solver";
import Shell, { Loading } from "@/components/Shell";

export default function SolvePage() {
  return (
    <Suspense
      fallback={
        <Shell>
          <Loading />
        </Shell>
      }
    >
      <Solver />
    </Suspense>
  );
}
