"use client";
import type { PageProps } from "../pages";
import Reference from "../reference/milestones";

export default function MilestonesPage(props: PageProps) {
  return <Reference v={props.legacy} />;
}
