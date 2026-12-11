import { Suspense } from "react";
import Result from "./Result";
import Shell, { Loading } from "@/components/Shell";

export default function ResultPage() {
  return (
    <Suspense
      fallback={
        <Shell>
          <Loading />
        </Shell>
      }
    >
      <Result />
    </Suspense>
  );
}
