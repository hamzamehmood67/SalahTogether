"use client";
import type { PageProps } from "../pages";
import Reference from "../reference/insights";

export default function InsightsPage(props: PageProps) {
  return <Reference v={props.legacy} />;
}
