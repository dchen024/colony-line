import type { Metadata } from "next";
import { Slides } from "./slides";

export const metadata: Metadata = { title: "Pitch · Colony Line" };

export default function PitchPage() {
  return <Slides />;
}
