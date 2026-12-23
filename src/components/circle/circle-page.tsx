"use client";
import type { CirclePageProps } from "../pages";
import Reference from "../reference/circle";

export default function CirclePage(props: CirclePageProps) {
  return <Reference v={props.legacy} />;
}
